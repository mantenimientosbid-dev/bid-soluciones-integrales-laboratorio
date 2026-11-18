import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { norm, matchMaterial } from '../../shared/precioProveedor.js';

// CONFIRMAR FICHA TÉCNICA — modos (aditivo, TODO O NADA):
//   solo_pdf   -> guarda SOLO el PDF como ficha.
//   categorias -> guarda ficha + sugerencias (sin materiales).
//   materiales -> guarda ficha + MaterialItem (sin precio) + vínculos. Tope 200.
// Devuelve SIEMPRE 200 con { ok: true/false, message } para que el frontend
// muestre el mensaje en español (nunca un 400 pelón que el SDK convierte en
// excepción genérica). Si algo falla a mitad, deshace todo lo creado (rollback)
// -> no quedan datos a medias.
const MAX_MATERIALES = 200;

Deno.serve(async (req) => {
  const base44 = createClientFromRequest(req);
  const created = { fichaId: null as string | null, materialIds: [] as string[], vinculoIds: [] as string[] };
  try {
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ ok: false, message: 'Sin permisos para guardar la ficha.' });
    const user = await base44.auth.me().catch(() => null);
    const userName = user?.full_name || user?.email || '';
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { supplier_id, supplier_name, file_url, file_name, modo, productos, categorias_sugeridas, specs_text, categorias } = body || {};
    if (!supplier_id) return Response.json({ ok: false, message: 'Falta el proveedor.' });
    if (!file_url) return Response.json({ ok: false, message: 'Falta el archivo PDF.' });
    const modoEff = modo || 'solo_pdf';

    if (modoEff === 'materiales' && Array.isArray(productos) && productos.length > MAX_MATERIALES) {
      return Response.json({
        ok: false, error: 'too_many_materials', count: productos.length, max: MAX_MATERIALES,
        message: `Son ${productos.length} materiales. El máximo por importación es ${MAX_MATERIALES}. Usa "solo categorías" o reduce el rango de páginas.`,
      });
    }

    const sup = await sr.entities.Supplier.get(supplier_id).catch(() => null);
    const supName = supplier_name || sup?.name || '';

    // 1) FichaTecnicaProveedor (siempre — incluso si la extracción falló)
    const fichaCats = (Array.isArray(categorias) && categorias.length) ? categorias : [];
    const ficha = await sr.entities.FichaTecnicaProveedor.create({
      supplier_id, supplier_name: supName, file_url, file_name,
      categorias: fichaCats, specs_text: specs_text || '', saved_by_name: userName,
    });
    created.fichaId = ficha?.id || null;

    if (modoEff !== 'materiales') {
      return Response.json({ ok: true, ficha_id: created.fichaId, modo: modoEff,
        materiales_creados: 0, vinculos: 0, categorias_sugeridas: categorias_sugeridas || [] });
    }

    // 2) + 3) MaterialItem (sin precio) + ProveedorMaterial — todo o nada
    const materials = await sr.entities.MaterialItem.list(500).catch(() => []);
    let creados = 0, existentes = 0, vinculos = 0;
    const seenMat = new Set();
    for (const p of (Array.isArray(productos) ? productos : [])) {
      const name = String(p.name || p.nombre || '').trim();
      if (!name) continue;
      let mat = matchMaterial({ sku: p.sku || p.codigo || '', descripcion: name }, materials);
      if (!mat) {
        mat = await sr.entities.MaterialItem.create({
          name, sku: p.sku || p.codigo || '', unit: p.unit || 'pieza',
          category: p.categoria_sugerida || p.categoria || '',
          supplier_id, supplier_name: supName, active: true,
          notes: 'Costo desconocido — cotizar con proveedor',
        });
        if (mat) { materials.push(mat); creados++; created.materialIds.push(mat.id); }
      } else if (!seenMat.has(mat.id)) {
        existentes++;
      }
      if (!mat) continue;
      seenMat.add(mat.id);
      const existingVinc = await sr.entities.ProveedorMaterial.filter({ supplier_id, material_id: mat.id }).catch(() => []);
      if (existingVinc && existingVinc.length) continue;
      const vinc = await sr.entities.ProveedorMaterial.create({
        supplier_id, supplier_name: supName, material_id: mat.id, material_name: name,
        source: 'catalogo', ficha_id: created.fichaId || '',
        confidence: p.confidence || 'media', categoria_sugerida: p.categoria_sugerida || p.categoria || '',
        notas: p.especificacion || '',
      });
      if (vinc) created.vinculoIds.push(vinc.id);
      vinculos++;
    }

    return Response.json({ ok: true, ficha_id: created.fichaId, modo: modoEff,
      materiales_creados: creados, materiales_existentes: existentes, vinculos,
      categorias_sugeridas: categorias_sugeridas || [] });
  } catch (error) {
    // ROLLBACK: deshacer todo lo creado para no dejar datos a medias.
    const sr = base44?.asServiceRole;
    if (sr) {
      for (const id of created.vinculoIds) await sr.entities.ProveedorMaterial.delete(id).catch(() => {});
      for (const id of created.materialIds) await sr.entities.MaterialItem.delete(id).catch(() => {});
      if (created.fichaId) await sr.entities.FichaTecnicaProveedor.delete(created.fichaId).catch(() => {});
    }
    return Response.json({ ok: false, message: 'No se pudo completar el guardado y se deshizo todo. Causa: ' + (error?.message || 'error desconocido') });
  }
});