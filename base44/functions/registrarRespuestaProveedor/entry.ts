import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { norm } from '../../shared/precioProveedor.js';

// REGISTRAR RESPUESTA DE UN PROVEEDOR a su solicitud de cotización.
// Captura precio unitario, disponibilidad y tiempo de entrega por material.
// Guarda cada precio en el historial de PrecioProveedor (is_vigente=false: es cotización,
// no precio activo hasta que se elija). Respeta jerarquía: al elegir pasa a lista_proveedor vigente.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { solicitud_id, respuestas } = body || {};
    if (!solicitud_id) return Response.json({ error: 'Falta solicitud_id' }, { status: 400 });
    // respuestas: [{ material_name, quoted_price, disponibilidad, tiempo_entrega }]

    const sol = await sr.entities.SolicitudCotizacionProveedor.get(solicitud_id).catch(() => null);
    if (!sol) return Response.json({ error: 'Solicitud no encontrada' }, { status: 404 });

    const materials = (sol.materials || []).map(m => {
      const r = (respuestas || []).find(x => norm(x.material_name) === norm(m.material_name));
      if (!r) return m;
      return {
        ...m,
        quoted_price: Number(r.quoted_price) || 0,
        disponibilidad: String(r.disponibilidad || ""),
        tiempo_entrega: String(r.tiempo_entrega || ""),
      };
    });

    const today = new Date().toISOString().slice(0, 10);
    // Guardar cada precio en historial PrecioProveedor (is_vigente=false: cotización recibida)
    for (let i = 0; i < materials.length; i++) {
      const m = materials[i];
      if (m.quoted_price > 0) {
        try {
          const pp = await sr.entities.PrecioProveedor.create({
            material_name: m.material_name,
            supplier_id: sol.supplier_id,
            supplier_name: sol.supplier_name,
            price: m.quoted_price,
            unit: m.unit || "",
            fecha_vigencia: today,
            is_vigente: false,
            import_batch_id: sol.folio,
            file_name: `Cotización ${sol.folio}`,
            imported_by_name: acc.userName || "",
            notes: `Cotización respondida por proveedor · ${sol.folio}`,
          });
          materials[i] = { ...m, precio_proveedor_id: pp.id };
        } catch (e) { console.log("[registrarRespuesta] PrecioProveedor fail:", e?.message || e); }
      }
    }

    const anyPrice = materials.some(m => m.quoted_price > 0);
    const totalCot = materials.reduce((a, m) => a + (m.quoted_price * m.quantity), 0);
    await sr.entities.SolicitudCotizacionProveedor.update(solicitud_id, {
      materials,
      status: anyPrice ? "respondida" : sol.status,
      response_received_at: anyPrice ? new Date().toISOString() : sol.response_received_at,
      total_cotizado: totalCot,
    });

    return Response.json({ ok: true, status: anyPrice ? "respondida" : sol.status, materials });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});