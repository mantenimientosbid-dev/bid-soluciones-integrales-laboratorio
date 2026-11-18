import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { historialMaterial } from '../../shared/materialInteligencia.js';

// INTELIGENCIA DE MATERIALES — visible para admin y arquitecto (accessInfo).
// Reusa PurchaseOrder (Compras), OpMaterial, MaterialItem (Inventario) y
// Supplier (Proveedores). NO crea ni duplica datos.
//
// Sin material_name: devuelve sugerencias de nombres de material (catálogo +
// compras + op_material) para autocompletar la búsqueda.
// Con material_name: devuelve la ficha completa del material — historial de
// compras (proveedor, precio, fecha, proyecto), stats (último/avg/min/max),
// comparativa de proveedores, tendencia y el costo en inventario.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { material_name, query } = body || {};

    const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    if (!material_name) {
      // Sugerencias para autocompletar.
      const [catalog, orders, opMats] = await Promise.all([
        sr.entities.MaterialItem.list(500).catch(() => []),
        sr.entities.PurchaseOrder.list(1000).catch(() => []),
        sr.entities.OpMaterial.list(1000).catch(() => []),
      ]);
      const names = new Set();
      (catalog || []).forEach((c) => { if (c.name) names.add(c.name); });
      (orders || []).forEach((o) => (o.items || []).forEach((it) => { if (it.material_name) names.add(it.material_name); }));
      (opMats || []).forEach((m) => { if (m.material) names.add(m.material); });
      let list = [...names].sort((a, b) => a.localeCompare(b, 'es'));
      if (query && String(query).trim()) {
        const q = norm(query);
        list = list.filter((n) => norm(n).includes(q));
      }
      return Response.json({ ok: true, suggestions: list.slice(0, 50).map((n) => ({ name: n })) });
    }

    const data = await historialMaterial(sr, material_name);

    // Info del catálogo (inventario) si existe coincidencia.
    const catalog = await sr.entities.MaterialItem.list(500).catch(() => []);
    const cat = (catalog || []).find((c) => {
      const cn = norm(c.name), tn = norm(material_name);
      return cn && tn && (cn.includes(tn) || tn.includes(cn));
    });

    // Precios de proveedor (listas importadas) para este material.
    const tn = norm(material_name);
    const preciosProv = await sr.entities.PrecioProveedor.list(1000).catch(() => []);
    const preciosMaterial = (preciosProv || [])
      .filter(p => norm(p.material_name) === tn)
      .sort((a, b) => String(b.fecha_vigencia || '').localeCompare(String(a.fecha_vigencia || '')));
    const vigentesProv = preciosMaterial.filter(p => p.is_vigente && p.price > 0);
    const proveedorMasBarato = vigentesProv.length
      ? vigentesProv.reduce((min, p) => (p.price < min.price ? p : min), vigentesProv[0])
      : null;

    return Response.json({
      ok: true,
      material_name,
      entries: data.entries,
      stats: data.stats,
      suppliers: data.suppliers,
      mostFrequent: data.mostFrequent,
      cheapest: data.cheapest,
      trend: data.trend,
      inventory: cat
        ? { cost_unit: cat.cost_unit, supplier_name: cat.supplier_name, unit: cat.unit, sku: cat.sku, category: cat.category }
        : null,
      precios_proveedor: preciosMaterial.map(p => ({
        supplier_id: p.supplier_id, supplier_name: p.supplier_name, price: p.price,
        fecha_vigencia: p.fecha_vigencia, is_vigente: p.is_vigente, sku: p.sku, unit: p.unit,
      })),
      proveedor_mas_barato: proveedorMasBarato
        ? { supplier_id: proveedorMasBarato.supplier_id, supplier_name: proveedorMasBarato.supplier_name, price: proveedorMasBarato.price, fecha_vigencia: proveedorMasBarato.fecha_vigencia }
        : null,
    });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});