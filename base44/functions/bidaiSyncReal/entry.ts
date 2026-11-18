import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { syncRealBidai } from '../../shared/bidaiSyncReal.js';

// SYNC REAL (automático) — disparado por AUTOMATIZACIONES de entidad.
// Recibe el payload estándar de una automatización de entidad:
//   { event: { type, entity_name, entity_id }, data, old_data, changed_fields, payload_too_large }
// Resuelve el project_id según la entidad de origen y sincroniza el BidaiKnowledge.
// Entidades soportadas:
//   - OpMaterial (create/update): data.project_id
//   - PurchaseOrder (create/update): data.project_id
//   - OpProject (update → finalizado): entity_id
//   - ServiceOrder (update → completado): busca OpProject con order_id = entity_id
// También acepta llamadas directas { project_id } o { order_id } para pruebas.
// 100% en segundo plano; sin pasos manuales.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const event = body?.event || {};
    const data = body?.data || body;
    const entityName = event.entity_name || body?.entity_name;
    const entityId = event.entity_id || body?.entity_id;

    let projectId = body?.project_id || "";
    let isFinal = !!body?.finalizado;

    if (!projectId) {
      if (entityName === "OpMaterial" || entityName === "PurchaseOrder") {
        projectId = data?.project_id || "";
      } else if (entityName === "OpProject") {
        projectId = entityId || data?.id || "";
        isFinal = data?.status === "finalizado";
      } else if (entityName === "ServiceOrder") {
        // Buscar el OpProject cuya order_id = esta ServiceOrder.
        const orderId = entityId || data?.id;
        if (orderId) {
          const list = await sr.entities.OpProject.filter({ order_id: orderId }, "-created_date", 5).catch(() => []);
          const op = (list || [])[0];
          if (op) { projectId = op.id; isFinal = data?.status === "completado"; }
        }
      } else if (body?.order_id) {
        const list = await sr.entities.OpProject.filter({ order_id: body.order_id }, "-created_date", 5).catch(() => []);
        const op = (list || [])[0];
        if (op) projectId = op.id;
      }
    }

    if (!projectId) return Response.json({ ok: true, skipped: true, reason: "sin project_id" });

    // Guard: órdenes de prueba (cupón TEST/PRUEBA) NO entran al aprendizaje de BIDAI.
    try {
      const op = await sr.entities.OpProject.get(projectId).catch(() => null);
      const orderId = op?.order_id || (entityName === "ServiceOrder" ? (entityId || data?.id) : body?.order_id);
      if (orderId) {
        const so = await sr.entities.ServiceOrder.get(orderId).catch(() => null);
        if (so?.es_prueba) return Response.json({ ok: true, skipped: true, reason: "orden_de_prueba" });
      }
    } catch (e) { /* no bloqueante: si no se puede verificar, sigue */ }

    const res = await syncRealBidai(sr, projectId, { finalizado: isFinal });
    return Response.json({ ok: true, ...res });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});