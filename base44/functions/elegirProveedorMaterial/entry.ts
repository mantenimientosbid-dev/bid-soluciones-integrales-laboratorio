import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { norm } from '../../shared/precioProveedor.js';

// ELEGIR PROVEEDOR PARA UN MATERIAL del proyecto.
// Marca la línea de esa solicitud como elegida=true (y false en las demás solicitudes del
// mismo material). El precio elegido se vuelve el costo del material en el proyecto
// (OpMaterial.cost_estimated = lista_proveedor) y el PrecioProveedor pasa a is_vigente=true
// (lista de proveedor vigente, respeta jerarquía: compra real > lista proveedor > inventario > IA).
// Si el precio cotizado difiere del estimado BIDAI, avisa al admin (riesgo de margen).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { project_id, material_name, solicitud_id } = body || {};
    if (!project_id || !material_name || !solicitud_id) {
      return Response.json({ error: 'Falta project_id, material_name o solicitud_id' }, { status: 400 });
    }

    const all = await sr.entities.SolicitudCotizacionProveedor.filter({ project_id }).catch(() => []);
    const target = (all || []).find(s => s.id === solicitud_id);
    if (!target) return Response.json({ error: 'Solicitud no encontrada' }, { status: 404 });

    const n = norm(material_name);
    let chosenLine = null;
    for (const s of (all || [])) {
      const materials = (s.materials || []).map(m => {
        if (norm(m.material_name) !== n) return m;
        const isChosen = (s.id === solicitud_id);
        if (isChosen) chosenLine = m;
        return { ...m, elegido: isChosen };
      });
      let newStatus = s.status;
      if (s.id === solicitud_id) newStatus = "elegida";
      else if (s.status === "elegida") newStatus = "respondida";
      await sr.entities.SolicitudCotizacionProveedor.update(s.id, { materials, status: newStatus }).catch(() => {});
    }

    if (!chosenLine || !chosenLine.quoted_price) {
      return Response.json({ ok: false, reason: "no_price", message: "El proveedor no cotizó este material" }, { status: 400 });
    }

    // PrecioProveedor elegido -> is_vigente=true (lista de proveedor activa)
    if (chosenLine.precio_proveedor_id) {
      const others = await sr.entities.PrecioProveedor.filter({
        supplier_id: target.supplier_id, material_name: chosenLine.material_name, is_vigente: true,
      }).catch(() => []);
      for (const p of (others || [])) {
        if (p.id !== chosenLine.precio_proveedor_id) {
          await sr.entities.PrecioProveedor.update(p.id, { is_vigente: false }).catch(() => {});
        }
      }
      await sr.entities.PrecioProveedor.update(chosenLine.precio_proveedor_id, { is_vigente: true }).catch(() => {});
    }

    // El precio elegido se vuelve el costo del material en el proyecto
    if (chosenLine.op_material_id) {
      await sr.entities.OpMaterial.update(chosenLine.op_material_id, { cost_estimated: chosenLine.quoted_price }).catch(() => {});
    }

    // Aviso si el precio cotizado difiere del estimado por BIDAI (riesgo de margen)
    const est = Number(chosenLine.estimated_cost) || 0;
    const diff = est > 0 ? Math.round(((chosenLine.quoted_price - est) / est) * 100) : null;
    if (diff != null && Math.abs(diff) > 15) {
      await sr.entities.AdminNotification.create({
        title: `⚠️ Cotización difiere del estimado – ${chosenLine.material_name}`,
        message: `El proveedor ${target.supplier_name} cotizó $${chosenLine.quoted_price} (${diff > 0 ? "+" : ""}${diff}% vs estimado BIDAI $${est}). Revisa el margen del proyecto.`,
        type: "alert",
        read: false,
        client_name: target.supplier_name,
      }).catch(() => {});
    }

    return Response.json({ ok: true, diff, chosen: chosenLine });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});