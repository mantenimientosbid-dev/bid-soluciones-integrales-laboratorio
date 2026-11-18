import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const todayStr = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Mexico_City' });

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const techs = await base44.asServiceRole.entities.Technician.filter({ email: user.email });
    if (!techs.length) return Response.json({ technician: null, orders: [] });

    const technician = techs[0];
    const today = todayStr();

    // 1) Órdenes donde el técnico es el asignado directo de la orden
    const directOrders = await base44.asServiceRole.entities.ServiceOrder.filter(
      { technician_id: technician.id },
      '-service_date',
      100
    );

    // Helper: resuelve la orden REAL de un proyecto. La cadena canónica es:
    //   OpProject.order_id = PipelineLead.id  →  lead.linked_order_id  →  ServiceOrder
    // (NO ServiceOrder.get(order_id) directo: order_id es un LEAD id, no un order id).
    // Fallback: si order_id no es un lead (proyecto reconectado/manual), probar
    // como ServiceOrder directo. Si no resuelve nada, devuelve null (el llamador
    // construye una orden sintética proj:<project_id> para el bider).
    async function resolveOrder(projectId, proj) {
      if (proj?.order_id) {
        const lead = await base44.asServiceRole.entities.PipelineLead.get(proj.order_id).catch(() => null);
        if (lead?.linked_order_id) {
          const o = await base44.asServiceRole.entities.ServiceOrder.get(lead.linked_order_id).catch(() => null);
          if (o) return { order: o, synthetic: false };
        }
        // Fallback: orden directa (proyecto reconectado a una ServiceOrder)
        const o2 = await base44.asServiceRole.entities.ServiceOrder.get(proj.order_id).catch(() => null);
        if (o2) return { order: o2, synthetic: false };
      }
      return { order: null, synthetic: false };
    }

    // Recolecta (project_id, date) desde asignaciones Y etapas-responsables,
    // para resolver cada proyecto una sola vez y construir órdenes sintéticas
    // cuando la orden real no exista (orden eliminada / proyecto manual sin orden).
    const projectDates: Record<string, string[]> = {};

    // 2) Asignaciones de Operaciones (pestaña "Personal" del proyecto):
    //    OpAssignment(technician_id) -> OpProject(project_id) -> order_id -> ServiceOrder
    const assignments = await base44.asServiceRole.entities.OpAssignment.filter(
      { technician_id: technician.id },
      '-date',
      200
    );
    for (const a of (assignments || [])) {
      if (!a.project_id) continue;
      if (!projectDates[a.project_id]) projectDates[a.project_id] = [];
      if (a.date) projectDates[a.project_id].push(a.date);
    }

    // 3) Asignaciones POR ETAPA: OpStage.responsible_technician_id -> OpProject ->
    //    order_id -> ServiceOrder. Antes no se consultaba → el bider no veía
    //    trabajos asignados solo por etapa (arqSaveStage). Ahora sí.
    const stageAssigns = await base44.asServiceRole.entities.OpStage.filter(
      { responsible_technician_id: technician.id },
      '-created_date',
      200
    );
    for (const s of (stageAssigns || [])) {
      if (!s.project_id) continue;
      if (!projectDates[s.project_id]) projectDates[s.project_id] = [];
      if (s.start_date) projectDates[s.project_id].push(s.start_date);
    }

    // Resolver cada proyecto una sola vez
    const projIds = Object.keys(projectDates);
    const projMap: Record<string, any> = {};
    for (const pid of projIds) {
      try {
        const p = await base44.asServiceRole.entities.OpProject.get(pid);
        if (p) projMap[pid] = p;
      } catch (_) { /* proyecto inaccesible */ }
    }

    // Resolver órdenes reales (dedup por order_id) y construir sintéticas si falta
    const orderAssign: Record<string, { dates: Set<string>; today: any }> = {};
    const orderProject: Record<string, string> = {};
    const syntheticOrders: any[] = [];

    for (const [pid, dates] of Object.entries(projectDates)) {
      const proj = projMap[pid];
      if (!proj) continue;
      const { order } = await resolveOrder(pid, proj);
      if (order) {
        orderProject[order.id] = pid;
        if (!orderAssign[order.id]) orderAssign[order.id] = { dates: new Set(), today: null };
        for (const d of dates) {
          if (d) {
            orderAssign[order.id].dates.add(d);
            if (d === today && !orderAssign[order.id].today) {
              // shift/hours desconocidos aquí; el bider los ve desde la asignación real
            }
          }
        }
      } else {
        // Orden inexistente/eliminada: construir orden SINTÉTICA desde el proyecto
        // para que el bider SIGA viendo el trabajo (no se pierde la asignación).
        const svcName = proj.service_type || proj.title || 'Servicio';
        syntheticOrders.push({
          id: `proj:${pid}`,
          _from_project: true,
          project_id: pid,
          client_name: proj.client_name || '',
          client_email: '',
          client_phone: '',
          service_address: proj.address || '',
          service_date: dates[0] || proj.start_date || '',
          service_time: '',
          services: [{ service_id: '', service_name: svcName }],
          status: 'solicitado',
          total_price: 0,
          total_tokens: 0,
          technician_id: technician.id,
          technician_name: technician.name || '',
          bider_assign_dates: [...new Set(dates.filter(Boolean))].sort(),
        });
      }
    }

    // Enriquecer órdenes reales con fechas de asignación
    const assignOrders = [];
    for (const oid of Object.keys(orderAssign)) {
      try {
        const o = await base44.asServiceRole.entities.ServiceOrder.get(oid);
        if (o) assignOrders.push(o);
      } catch (_) { /* orden inaccesible: ignorar */ }
    }

    // Unir y deduplicar por id (reales + sintéticas)
    const map = new Map();
    for (const o of [...(directOrders || []), ...assignOrders, ...syntheticOrders]) {
      if (o && o.id) map.set(o.id, o);
    }

    const orders = [...map.values()].map(o => {
      const info = orderAssign[o.id];
      if (info) {
        o.bider_assign_dates = [...info.dates].sort();
      }
      return o;
    }).sort((a, b) => (b.service_date || '').localeCompare(a.service_date || ''));

    // Doble ciego: el bider no debe ver el precio al cliente ni el margen.
    const sanitized = orders.map(o => {
      if (o._from_project) return { ...o, _project_id: o.project_id }; // sintética
      const { total_price, total_tokens, services, ...rest } = o;
      rest._project_id = orderProject[o.id] || null;
      const cleanServices = Array.isArray(services)
        ? services.map(s => ({ service_id: s.service_id, service_name: s.service_name }))
        : undefined;
      return cleanServices ? { ...rest, services: cleanServices } : rest;
    });

    return Response.json({ technician, orders: sanitized });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});