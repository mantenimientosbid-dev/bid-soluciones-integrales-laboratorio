import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// IMPORTAR FICHA TÉCNICA — extrae la estructura de un catálogo PDF (con o sin precios).
// Diseñado para catálogos GRANDES (distribuidor de ferretería, cientos de páginas):
//   - Enfoque CATEGORÍAS-PRIMERO: extrae categorías + familias + conteo de productos,
//     NO cada SKU (evita inundar el sistema con miles de materiales).
//   - Procesa POR BLOQUES de páginas cuando el catálogo es grande, con avance.
//   - Errores HONESTOS: distingue "archivo muy grande", "demasiadas páginas",
//     "no se pudo leer el PDF" y "catálogo sin precios".
// No guarda nada (eso lo hace confirmarFichaTecnica). Solo admin/arquitecto.

const PAGES_PER_BLOCK = 25;   // páginas por bloque para una pasada de visión
const SMALL_PAGES = 25;       // ≤ esto -> una sola pasada completa (con productos)

async function loadPdf(fileUrl: string) {
  const mod: any = await import('npm:pdf-lib@1.17.1').catch(() => null);
  if (!mod || !mod.PDFDocument) return null;
  const resp = await fetch(fileUrl);
  if (!resp.ok) return null;
  const buf = await resp.arrayBuffer();
  const doc = await mod.PDFDocument.load(new Uint8Array(buf), { ignoreEncryption: true }).catch(() => null);
  if (!doc) return null;
  return { doc, mod, buf };
}

async function splitBlock(fileUrl: string, start: number, end: number) {
  const loaded = await loadPdf(fileUrl);
  if (!loaded) return null;
  const { doc, mod } = loaded;
  const out = await mod.PDFDocument.create();
  const idx: number[] = [];
  for (let i = start; i <= end; i++) idx.push(i - 1); // 1-based -> 0-based
  const pages = await out.copyPages(doc, idx).catch(() => []);
  pages.forEach((p: any) => out.addPage(p));
  return new Uint8Array(await out.save());
}

async function uploadChunk(sr: any, bytes: Uint8Array, name: string) {
  const file = new File([bytes], name, { type: 'application/pdf' });
  const up = await sr.integrations.Core.UploadFile({ file }).catch(() => null);
  return up?.file_url || up?.url || null;
}

function buildSchema(extractProducts: boolean) {
  const catProps: any = {
    nombre: { type: 'string', description: 'Nombre de la categoría' },
    familias: { type: 'array', items: { type: 'string' }, description: 'Familias/líneas de producto dentro de la categoría' },
    product_count: { type: 'number', description: 'Número APROXIMADO de productos individuales en esta categoría (conteo, no lista)' },
  };
  if (extractProducts) {
    catProps.productos = {
      type: 'array',
      description: 'Productos individuales (solo cuando se pide extracción detallada)',
      items: {
        type: 'object',
        properties: {
          nombre: { type: 'string' }, codigo: { type: 'string' }, medidas: { type: 'string' },
          unit: { type: 'string' }, presentacion: { type: 'string' }, marca: { type: 'string' },
          especificacion: { type: 'string' }, confidence: { type: 'string', enum: ['alta', 'media', 'baja'] },
        },
      },
    };
  }
  return {
    type: 'object',
    properties: {
      has_prices: { type: 'boolean', description: 'true si el catálogo contiene precios de costo' },
      categorias_sugeridas: { type: 'array', description: 'SOLO de: plomeria, electricidad, pintura, impermeabilizacion, carpinteria, cerrajeria, ferreteria, construccion', items: { type: 'string' } },
      marcas: { type: 'array', items: { type: 'string' } },
      categorias: { type: 'array', items: { type: 'object', properties: catProps } },
    },
  };
}

function catFirstPrompt(extractProducts: boolean) {
  return `Eres un asistente que extrae la ESTRUCTURA de un catálogo de un distribuidor de materiales de construcción (ferretería, plomería, electricidad, pintura, etc.).

OBJETIVO PRINCIPAL: extraer las CATEGORÍAS y FAMILIAS de producto que maneja este proveedor. Con eso basta para saber a quién pedirle cotizaciones. NO me inundes con cada SKU.

Para cada categoría detectada devuelve:
- nombre de la categoría
- familias/líneas dentro de ella (ej. "Tubería PVC", "Conexiones de cobre")
- product_count: número APROXIMADO de productos individuales que viste en esa categoría (el CONTEO, no la lista)
${extractProducts
    ? '- productos: lista los productos individuales con nombre, codigo, medidas, unit, presentacion, marca, especificacion y confidence (alta/media/baja; baja si no estás seguro).'
    : '- NO listes los productos individuales (esa extracción va aparte, bajo pedido).'}

Además:
- categorias_sugeridas: de la lista EXACTA plomeria, electricidad, pintura, impermeabilizacion, carpinteria, cerrajeria, ferreteria, construccion, cuáles maneja este proveedor. No inventes fuera de esa lista.
- marcas: marcas/familias que aparezcan.
- has_prices: true si el catálogo contiene precios de costo.

Si el texto o la imagen no son claros, pon confidence "baja". Prefiere "baja" antes de inventar. Devuelve JSON estricto según el esquema.`;
}

function parseLlm(llmRes: any) {
  if (llmRes && typeof llmRes === 'object' && Array.isArray(llmRes.categorias)) return llmRes;
  if (llmRes?.response && Array.isArray(llmRes.response.categorias)) return llmRes.response;
  return {};
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { file_url, supplier_id, block_start, block_end, extract_products } = body || {};
    if (!file_url) return Response.json({ error: 'Falta file_url' }, { status: 400 });

    // --- Fase 2: procesar un bloque específico de páginas ---
    if (block_start != null && block_end != null) {
      const chunkBytes = await splitBlock(file_url, block_start, block_end);
      if (!chunkBytes) return Response.json({ status: 'block_failed', block_start, block_end, reason: 'pdf_split_failed' });
      const chunkUrl = await uploadChunk(sr, chunkBytes, `bloque_${block_start}_${block_end}.pdf`);
      if (!chunkUrl) return Response.json({ status: 'block_failed', block_start, block_end, reason: 'chunk_upload_failed' });
      const llmRes = await sr.integrations.Core.InvokeLLM({
        prompt: catFirstPrompt(!!extract_products), file_urls: [chunkUrl], response_json_schema: buildSchema(!!extract_products),
      }).catch(() => null);
      const parsed = parseLlm(llmRes);
      const cats = Array.isArray(parsed.categorias) ? parsed.categorias : [];
      const productCount = cats.reduce((a: number, c: any) => a + (Number(c.product_count) || 0), 0);
      return Response.json({
        status: 'block_done', block_start, block_end,
        categorias: cats, familias: cats.flatMap((c: any) => c.familias || []),
        product_count: productCount,
        productos: extract_products ? cats.flatMap((c: any) => (c.productos || []).map((p: any) => ({ ...p, categoria: c.nombre }))) : [],
        categorias_sugeridas: parsed.categorias_sugeridas || [], marcas: parsed.marcas || [],
      });
    }

    // --- Fase 1: analizar el archivo completo ---
    const loaded = await loadPdf(file_url);
    if (!loaded) return Response.json({ status: 'pdf_load_failed' });
    const page_count = loaded.doc.getPageCount();
    const file_size_mb = Math.round((loaded.buf.byteLength / 1e6) * 10) / 10;

    // Catálogo chico: una sola pasada completa (con productos)
    if (page_count <= SMALL_PAGES) {
      const llmRes = await sr.integrations.Core.InvokeLLM({
        prompt: catFirstPrompt(true), file_urls: [file_url], response_json_schema: buildSchema(true),
      }).catch(() => null);
      const parsed = parseLlm(llmRes);
      const cats = Array.isArray(parsed.categorias) ? parsed.categorias : [];
      const productCount = cats.reduce((a: number, c: any) => a + (Number(c.product_count) || (c.productos?.length || 0)), 0);
      return Response.json({
        status: 'ok', page_count, file_size_mb,
        categorias: cats, familias: cats.flatMap((c: any) => c.familias || []),
        product_count: productCount,
        productos: cats.flatMap((c: any) => (c.productos || []).map((p: any) => ({ ...p, categoria: c.nombre }))),
        categorias_sugeridas: parsed.categorias_sugeridas || [], marcas: parsed.marcas || [],
      });
    }

    // Catálogo grande: devolver plan de bloques (sin dividir todavía)
    const blocks: any[] = [];
    for (let s = 1; s <= page_count; s += PAGES_PER_BLOCK) {
      blocks.push({ index: blocks.length, start: s, end: Math.min(s + PAGES_PER_BLOCK - 1, page_count) });
    }
    return Response.json({
      status: 'too_large', page_count, file_size_mb, block_pages: PAGES_PER_BLOCK,
      max_upload_mb: 50, blocks,
    });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});