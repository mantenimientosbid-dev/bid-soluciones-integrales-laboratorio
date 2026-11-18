import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });

    // Trabajos confirmados (cotización aceptada+firmada) sin bider asignado.
    const orders = await base44.asServiceRole.entities.ServiceOrder
      .filter({ status: "confirmado" }, "-created_date", 200).catch(() => []);
    const pending = orders.filter(o => !o.technician_id);

    // Cotizaciones aceptadas para mapear folio por orden ligada.
    const cots = await base44.asServiceRole.entities.Cotizacion
      .filter({ status: "aceptada" }, "-accepted_at", 300).catch(() => []);
    const cotByOrder = {};
    cots.forEach(c => { if (c.linked_order_id) cotByOrder[c.linked_order_id] = c; });

    const orderIds = pending.map(o => o.id);
    let history = [];
    if (orderIds.length) {
      const allHist = await base44.asServiceRole.entities.AsignacionHistorial.list("-date", 500).catch(() => []);
      history = allHist.filter(h => orderIds.includes(h.order_id));
    }
    const historyByOrder = {};
    history.forEach(h => { (historyByOrder[h.order_id] = historyByOrder[h.order_id] || []).push(h); });

    const technicians = await base44.asServiceRole.entities.Technician.filter({ active: true }).catch(() => []);

    const jobs = pending.map(o => {
      const cot = cotByOrder[o.id];
      return {
        order_id: o.id,
        folio: cot?.folio || "",
        client_name: o.client_name || "",
        service: (o.services?.[0]?.service_name) || cot?.service_label || cot?.service_type || "",
        service_address: o.service_address || "",
        service_date: o.service_date || "",
        service_time: o.service_time || "",
        total_price: o.total_price || 0,
        created_date: o.created_date,
      };
    });

    // Asignados SIN confirmar (acuse pendiente) — para que admin/arquitecto vea el estado.
    const assignedOrders = await base44.asServiceRole.entities.ServiceOrder
      .filter({}, "-created_date", 500).catch(() => []);
    const techById = {};
    technicians.forEach(t => { techById[t.id] = t; });

    const pending_ack = assignedOrders
      .filter(o => o.technician_id && !o.assignment_confirmed_at && ["solicitado", "confirmado"].includes(o.status))
      .map(o => {
        const cot = cotByOrder[o.id];
        const tech = techById[o.technician_id] || null;
        return {
          order_id: o.id,
          folio: cot?.folio || "",
          client_name: o.client_name || "",
          service: (o.services?.[0]?.service_name) || cot?.service_label || cot?.service_type || "",
          service_date: o.service_date || "",
          service_time: o.service_time || "",
          technician_name: o.technician_name || tech?.name || "",
          assignment_notified_at: o.assignment_notified_at || "",
          assignment_seen_at: o.assignment_seen_at || "",
          assignment_confirmed_at: o.assignment_confirmed_at || "",
          assignment_escalated_at: o.assignment_escalated_at || "",
          assignment_notify_count: o.assignment_notify_count || 0,
          assignment_channels: Array.isArray(o.assignment_channels) ? o.assignment_channels : [],
        };
      });

    // Etapas sin asignar (con fecha del cronograma pero sin responsible_technician_id)
    const allStages = await base44.asServiceRole.entities.OpStage.list(1000).catch(() => []);
    const allProjects = await base44.asServiceRole.entities.OpProject.list(500).catch(() => []);
    const projById = {};
    for (const p of (allProjects || [])) { projById[p.id] = p; }
    const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Mexico_City' });
    const pending_stages = (allStages || [])
      .filter(s => s.start_date && !s.responsible_technician_id && s.status !== "finalizado")
      .map(s => {
        const proj = projById[s.project_id] || {};
        return {
          stage_id: s.id,
          stage_name: s.name || "Etapa",
          project_id: s.project_id,
          project_title: proj.title || "",
          client_name: proj.client_name || "",
          start_date: s.start_date || "",
          end_date: s.end_date || "",
          is_overdue: s.start_date < todayStr,
          is_today: s.start_date === todayStr,
        };
      })
      .sort((a, b) => (a.start_date || "").localeCompare(b.start_date || ""));

    return Response.json({ access: acc, jobs, pending_ack, technicians, historyByOrder, pending_stages });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});