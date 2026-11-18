import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// IMPORTAR LISTA DE PRECIOS — paso 1: parsea el archivo y detecta el tipo:
//   A) TABULAR (CSV/Excel/PDF tabular): ExtractDataFromUploadedFile con columnas originales.
//   B) CATÁLOGO PDF VISUAL (precios sueltos con fotos): InvokeLLM con el PDF (visión) que
//      devuelve categorías con modelos y presentaciones + precio. El precio suele ser por
//      categoría y presentación, no por modelo.
//   C) SIN PRECIOS (catálogo de producto sin costos): devuelve mode=sin_precios para que el
//      frontend ofrezca guardarlo como ficha técnica del proveedor.
// NO guarda nada. Solo admin y arquitecto (accessInfo). El bider no entra.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { file_url, supplier_id } = body || {};
    if (!file_url) return Response.json({ error: 'Falta file_url' }, { status: 400 });
    if (!supplier_id) return Response.json({ error: 'Falta supplier_id' }, { status: 400 });

    // --- 1) Intento tabular: ExtractDataFromUploadedFile ---
    const schema = {
      type: "object",
      properties: {
        rows: {
          type: "array",
          description: "Lista de productos/materiales tal como aparecen en el archivo, una fila por producto, conservando los nombres de columna originales del archivo (no traduzcas ni renombres las columnas)",
          items: { type: "object", additionalProperties: true }
        }
      }
    };
    const res = await sr.integrations.Core.ExtractDataFromUploadedFile({ file_url, json_schema: schema });

    let rows = [];
    const out = res?.output ?? res;
    if (Array.isArray(out)) rows = out;
    else if (out && Array.isArray(out.rows)) rows = out.rows;
    else if (out && typeof out === 'object' && Object.keys(out).length) rows = [out];
    rows = rows.filter(r => r && typeof r === 'object' && Object.keys(r).length);

    const colSet = new Set();
    rows.forEach(r => Object.keys(r).forEach(k => colSet.add(k)));
    const columns = [...colSet];

    const mappings = await sr.entities.MapeoColumnasProveedor.filter({ supplier_id }).catch(() => []);
    const remembered = (mappings && mappings.length) ? mappings[0] : null;

    // --- 2) Si hay filas -> modo tabular ---
    if (rows.length) {
      return Response.json({ ok: true, mode: "tabular", raw_rows: rows, columns, remembered_mapping: remembered });
    }

    // --- 3) Sin filas: si es PDF, intentar parseo visual con LLM (visión) ---
    const isPdf = /\.pdf(\?|$)/i.test(file_url);
    if (!isPdf) {
      // CSV/Excel sin filas legibles: no se pudo extraer nada.
      return Response.json({ ok: true, mode: "sin_precios", categorias: [], reason: "no_rows" });
    }

    const prompt = `Eres un asistente que extrae información de catálogos de productos de proveedores de materiales de construcción, plomería, electricidad y pintura. Analiza este catálogo en PDF (suele tener fotos de productos con códigos, medidas y precios sueltos junto a las imágenes, NO en una tabla).

Extrae TODOS los productos agrupados por CATEGORÍA. Para cada categoría:
- Lista los modelos/códigos con sus medidas (ej. "ZT-134", "1/2 pulgada", "3/4").
- Captura las presentaciones disponibles (ej. "pieza", "caja") con su precio de costo si aparece en el catálogo.
- El precio suele ser por CATEGORÍA y PRESENTACIÓN, no por modelo: si un precio aplica a toda la categoría, ponlo en presentaciones y déjalo igual para todos los modelos de esa categoría.

IMPORTANTE:
- Si el catálogo NO contiene precios (solo fotos y especificaciones de producto), pon has_prices = false y deja los precios en 0. No inventes precios.
- Si sí tiene precios, pon has_prices = true y captura cada precio exactamente como aparece (número en MXN, sin símbolo).
- Si una presentación trae varias piezas (ej. "caja 10 pza"), pon piezas_por_caja = 10 y el precio de la caja completa en precio.

ADICIONALMENTE (para catálogos con o sin precios):
- En categorias_sugeridas (nivel superior), lista las categorías BID que este proveedor maneja, SOLO de esta lista: plomeria, electricidad, pintura, impermeabilizacion, carpinteria, cerrajeria, ferreteria, construccion. No inventes categorías fuera de esa lista.
- En marcas (nivel superior), lista las marcas/familias que aparezcan.
- Para cada categoría, en productos, lista los productos individuales con nombre, codigo, medidas, unit (pieza/metro/kg/litro/bolsa/etc.), presentacion, marca y especificacion breve.
- En confidence de cada producto pon "baja" si el texto o la imagen no son claros o estás inseguro; "media" si es razonable; "alta" si es inequívoco. Prefiere "baja" antes de inventar.

Devuelve JSON estricto según el esquema.`;

    const llmSchema = {
      type: "object",
      properties: {
        has_prices: { type: "boolean", description: "true si el catálogo contiene precios de costo, false si solo es catálogo de producto" },
        categorias_sugeridas: {
          type: "array",
          description: "Categorías BID que este proveedor maneja, elegidas SOLO de esta lista exacta: plomeria, electricidad, pintura, impermeabilizacion, carpinteria, cerrajeria, ferreteria, construccion",
          items: { type: "string" }
        },
        marcas: {
          type: "array",
          description: "Marcas o familias de producto que aparecen en el catálogo",
          items: { type: "string" }
        },
        categorias: {
          type: "array",
          items: {
            type: "object",
            properties: {
              nombre: { type: "string", description: "Nombre de la categoría de producto" },
              modelos: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    codigo: { type: "string", description: "Código/modelo del producto" },
                    medidas: { type: "string", description: "Medidas o especificación del modelo" }
                  }
                }
              },
              presentaciones: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    tipo: { type: "string", description: "Tipo de presentación: pieza, caja, paquete, etc." },
                    piezas_por_caja: { type: "number", description: "Cuántas piezas trae la caja (1 si es por pieza suelta)" },
                    precio: { type: "number", description: "Precio de costo en MXN (0 si no aparece en el catálogo)" }
                  }
                }
              },
              productos: {
                type: "array",
                description: "Productos individuales detectados en esta categoría (con sus características)",
                items: {
                  type: "object",
                  properties: {
                    nombre: { type: "string", description: "Nombre del producto" },
                    codigo: { type: "string", description: "Código/SKU si aparece" },
                    medidas: { type: "string", description: "Medidas o especificación" },
                    unit: { type: "string", description: "Unidad: pieza, metro, kg, litro, bolsa, etc." },
                    presentacion: { type: "string", description: "Presentación (pieza, caja, par, etc.)" },
                    marca: { type: "string", description: "Marca si aparece" },
                    especificacion: { type: "string", description: "Especificaciones técnicas breves" },
                    confidence: { type: "string", enum: ["alta", "media", "baja"], "description": "Confianza de la extracción. baja = el texto/imagen no es claro, requiere revisión humana." }
                  }
                }
              }
            }
          }
        }
      }
    };

    const llmRes = await sr.integrations.Core.InvokeLLM({
      prompt, file_urls: [file_url], response_json_schema: llmSchema,
    });

    // InvokeLLM con response_json_schema devuelve un dict; defenderse de envoltorios.
    const parsed = (llmRes && typeof llmRes === 'object' && (llmRes.categorias || llmRes.has_prices !== undefined))
      ? llmRes
      : (llmRes && typeof llmRes === 'object' && llmRes.response && typeof llmRes.response === 'object' ? llmRes.response : {});
    const hasPrices = parsed.has_prices === true;
    const categorias = Array.isArray(parsed.categorias) ? parsed.categorias : [];

    const catsSugeridas = Array.isArray(parsed.categorias_sugeridas) ? parsed.categorias_sugeridas : [];
    const marcasDet = Array.isArray(parsed.marcas) ? parsed.marcas : [];
    if (hasPrices && categorias.length) {
      return Response.json({ ok: true, mode: "visual_pdf", categorias, categorias_sugeridas: catsSugeridas, marcas: marcasDet, remembered_mapping: remembered });
    }
    // Catálogo sin precios: igual devolvemos las categorías/modelos para la ficha técnica.
    return Response.json({ ok: true, mode: "sin_precios", categorias, categorias_sugeridas: catsSugeridas, marcas: marcasDet, reason: "no_prices" });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});