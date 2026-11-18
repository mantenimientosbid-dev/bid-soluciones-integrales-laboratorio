import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { norm, matchMaterial } from '../../shared/precioProveedor.js';

// CONFIRMAR IMPORTACION DE PRECIOS — paso final: guarda los precios confirmados
// por el admin/arquitecto. NO sobrescribe el historial: marca los precios
// anteriores (mismo material+proveedor) como no vigentes y crea registros nuevos
// con is_vigente=true. Crea MaterialItem nuevos para los materiales que no
// existian (aditivo, nunca borra). Guarda el mapeo recordado del proveedor.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const user = await base44.auth.me().catch(() => null);
    const userName = user?.full_name || user?.email || '';
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { rows, supplier_id, supplier_name, fecha_vigencia, mapping, file_name } = body || {};
    if (!rows || !Array.isArray(rows) || !rows.length) return Response.json({ error: 'Sin filas' }, { status: 400 });
    if (!supplier_id || !fecha_vigencia) return Response.json({ error: 'Falta proveedor o fecha de vigencia' }, { status: 400 });

    const batch_id = 'imp-' + Date.now();
    const materials = await sr.entities.MaterialItem.list(500).catch(() => []);

    // 1) Marcar precios anteriores NO vigentes para los materiales+proveedor de esta carga
    // (conserva el historial: no se borra, solo deja de ser el vigente).
    const namesNorm = rows.map(r => norm(r.descripcion || r.material_name || '')).filter(Boolean);
    const existingVigentes = await sr.entities.PrecioProveedor.list(1000).catch(() => []);
    const toUnvigente = (existingVigentes || [])
      .filter(p => p.is_vigente && p.supplier_id === supplier_id && namesNorm.includes(norm(p.material_name)))
      .map(p => ({ id: p.id, is_vigente: false }));
    if (toUnvigente.length) await sr.entities.PrecioProveedor.bulkUpdate(toUnvigente).catch(() => {});

    // 2) Crear MaterialItem nuevos (los que no existen) + construir registros de precio
    let created = 0, skipped = 0;
    const precioRecords = [];
    for (const r of rows) {
      const name = String(r.descripcion || r.material_name || '').trim();
      const price = Number(r.price);
      if (!name || !price || price <= 0) { skipped++; continue; }
      const mat = matchMaterial({ sku: r.sku || '', descripcion: name }, materials);
      let material_id = mat?.id || '';
      if (!mat) {
        const newMat = await sr.entities.MaterialItem.create({
          name, sku: r.sku || '', unit: r.unit || 'pieza', cost_unit: price,
          supplier_id, supplier_name, active: true,
        }).catch(() => null);
        if (newMat) { materials.push(newMat); material_id = newMat.id; created++; }
      }
      precioRecords.push({
        material_id, material_name: name, supplier_id, supplier_name,
        sku: r.sku || '', descripcion: r.descripcion || name, unit: r.unit || '',
        price, marca: r.marca || '', presentacion: r.presentacion || '',
        fecha_vigencia, is_vigente: true, import_batch_id: batch_id,
        file_name: file_name || '', imported_by_name: userName,
      });
    }

    let saved = 0;
    if (precioRecords.length) {
      const res = await sr.entities.PrecioProveedor.bulkCreate(precioRecords).catch(() => null);
      saved = (res && res.length) || precioRecords.length;
    }

    // 3) Guardar/actualizar mapeo recordado del proveedor (para la proxima carga)
    if (mapping) {
      const existing = await sr.entities.MapeoColumnasProveedor.filter({ supplier_id }).catch(() => []);
      const payload = {
        supplier_id, supplier_name, mapping,
        detected_columns: Object.values(mapping).filter(Boolean),
        updated_at: new Date().toISOString(), updated_by_name: userName,
      };
      if (existing && existing.length) await sr.entities.MapeoColumnasProveedor.update(existing[0].id, payload).catch(() => {});
      else await sr.entities.MapeoColumnasProveedor.create(payload).catch(() => {});
    }

    return Response.json({ ok: true, saved, created_new_materials: created, skipped, batch_id });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});