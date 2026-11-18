// Resuelve si una ServiceOrder pertenece a un técnico (asignación directa o vía
// OpAssignment/OpProject) y devuelve el project_id ligado. Fail-closed: si no se
// confirma la pertenencia, se rechaza. Reusa ServiceOrder, OpProject, OpAssignment
// y PipelineLead existentes. Soporta ambas convenciones de OpProject.order_id:
// ServiceOrder.id (flujos manuales/backfill) y PipelineLead.id (flujo pipeline).

export async function resolveTechOrder(base44, tech, orderId) {
  const sr = base44.asServiceRole;
  let order = null;
  try { order = await sr.entities.ServiceOrder.get(orderId); } catch (_) { order = null; }
  if (!order) return { allowed: false, reason: "Orden no encontrada", order: null, projectId: null };

  // 1) Asignación directa en la orden
  if (order.technician_id && order.technician_id === tech.id) {
    const projectId = await resolveProjectIdForOrder(sr, orderId);
    return { allowed: true, order, projectId };
  }

  // 2) Vía OpAssignment: proyectos ligados a esta orden donde el técnico tiene asignación
  const projectIds = await candidateProjectIdsForOrder(sr, orderId);
  if (!projectIds.length) return { allowed: false, reason: "No tienes asignado este trabajo", order, projectId: null };
  for (const pid of projectIds) {
    const assigns = await sr.entities.OpAssignment.filter({ project_id: pid, technician_id: tech.id }).catch(() => []);
    if (assigns && assigns.length) return { allowed: true, order, projectId: pid };
  }
  return { allowed: false, reason: "No tienes asignado este trabajo", order, projectId: null };
}

// Devuelve el OpProject.id ligado a una ServiceOrder (directo o vía lead).
export async function resolveProjectIdForOrder(sr, orderId) {
  const direct = await sr.entities.OpProject.filter({ order_id: orderId }).catch(() => []);
  if (direct && direct[0]) return direct[0].id;
  const leads = await sr.entities.PipelineLead.filter({ linked_order_id: orderId }).catch(() => []);
  const lead = leads && leads[0];
  if (lead) {
    const byLead = await sr.entities.OpProject.filter({ order_id: lead.id }).catch(() => []);
    if (byLead && byLead[0]) return byLead[0].id;
  }
  return null;
}

async function candidateProjectIdsForOrder(sr, orderId) {
  const ids = new Set();
  const direct = await sr.entities.OpProject.filter({ order_id: orderId }).catch(() => []);
  for (const p of (direct || [])) if (p.id) ids.add(p.id);
  const leads = await sr.entities.PipelineLead.filter({ linked_order_id: orderId }).catch(() => []);
  const lead = leads && leads[0];
  if (lead) {
    const byLead = await sr.entities.OpProject.filter({ order_id: lead.id }).catch(() => []);
    for (const p of (byLead || [])) if (p.id) ids.add(p.id);
  }
  return [...ids];
}

// Si orderId es sintético (proj:<project_id>), crea una ServiceOrder real desde el
// OpProject y reconecta el proyecto (order_id = nueva orden). Así el bider puede
// trabajar el flujo completo (viaje/inicio/evidencia/cierre) incluso si el lead
// original fue eliminado. Devuelve { order_id, created }. Si ya es real, no toca nada.
export async function ensureRealOrderForSynthetic(sr, orderId, tech) {
  if (!String(orderId).startsWith("proj:")) return { order_id: orderId, created: false };
  const projectId = String(orderId).slice(5);
  const proj = await sr.entities.OpProject.get(projectId).catch(() => null);
  if (!proj) throw new Error("Proyecto no encontrado");

  // IDEMPOTENTE: si el proyecto ya tiene un order_id que resuelve a una
  // ServiceOrder real, reusarla. Evita órdenes duplicadas cuando el bider
  // dispara varias acciones (Voy en camino, Llegué, evidencia) sobre el
  // mismo proj:<id> antes de que la lista se refresque.
  if (proj.order_id) {
    const direct = await sr.entities.ServiceOrder.get(proj.order_id).catch(() => null);
    if (direct) return { order_id: proj.order_id, created: false };
    const lead = await sr.entities.PipelineLead.get(proj.order_id).catch(() => null);
    if (lead?.linked_order_id) {
      const viaLead = await sr.entities.ServiceOrder.get(lead.linked_order_id).catch(() => null);
      if (viaLead) return { order_id: lead.linked_order_id, created: false };
    }
  }

  // client_email: buscar en cotizaciones del cliente; si no, placeholder local.
  let clientEmail = "";
  if (proj.client_name) {
    const cots = await sr.entities.Cotizacion.filter({ client_name: proj.client_name }).catch(() => []);
    const withEmail = (cots || []).find(c => c.client_email);
    if (withEmail) clientEmail = withEmail.client_email;
  }
  if (!clientEmail) clientEmail = `proyecto-${projectId.slice(-6)}@bid.local`;

  // Fecha del servicio: primera asignación del técnico, o start_date del proyecto.
  let serviceDate = proj.start_date || new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Mexico_City' });
  const assigns = await sr.entities.OpAssignment.filter({ project_id: projectId, technician_id: tech.id }).catch(() => []);
  if (assigns?.[0]?.date) serviceDate = assigns[0].date;

  const newOrder = await sr.entities.ServiceOrder.create({
    client_email: clientEmail,
    client_name: proj.client_name || "",
    service_address: proj.address || "",
    service_date: serviceDate,
    technician_id: tech.id,
    technician_name: tech.name || "",
    services: [{ service_name: proj.service_type || proj.title || "Servicio" }],
    status: "solicitado",
    city: proj.city || "",
  });

  // Reconectar: order_id = nueva orden (el resolver la encuentra vía fallback directo).
  await sr.entities.OpProject.update(projectId, { order_id: newOrder.id }).catch(() => {});
  return { order_id: newOrder.id, created: true };
}

// Resuelve el ServiceOrder.id a partir del order_id guardado en OpProject (que puede
// ser ServiceOrder.id o PipelineLead.id). Útil para la vista de Ops (admin/arquitecto).
export async function resolveServiceOrderIdForProject(sr, opProjectOrderId) {
  if (!opProjectOrderId) return null;
  // ¿Es directamente una ServiceOrder?
  const so = await sr.entities.ServiceOrder.get(opProjectOrderId).catch(() => null);
  if (so) return opProjectOrderId;
  // ¿Es un PipelineLead? -> linked_order_id
  const lead = await sr.entities.PipelineLead.get(opProjectOrderId).catch(() => null);
  if (lead && lead.linked_order_id) return lead.linked_order_id;
  // fallback: buscar lead por id y luego orden
  return null;
}