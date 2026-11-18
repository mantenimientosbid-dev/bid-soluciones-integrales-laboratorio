// Lógica compartida para generar el cronograma automático en BORRADOR.
// Usada por generarCronogramaAuto (función invocable) y por agendarInicioServicio
// (trigger automático al agendar). Reusa etapas del proyecto (OpStage > BidaiKnowledge
// > Cotizacion), calcula fechas en secuencia saltando domingos si está configurado,
// y notifica al arquitecto + admin. Anti-duplicado: no crea si ya hay uno activo.
import { buildCronogramaHTML, cronogramaFileName } from './documentoHTML.js';
import { calcCronogramaStages, addDays } from './cronogramaFechas.js';
import { sendGmail } from './gmailSend.js';
import { APP_BASE_URL } from './appUrls.js';
import { materializarPropuestaObra } from './materializarPropuestaObra.js';

const ADMIN_EMAIL = "mantenimientosbid@gmail.com";

export async function generarCronogramaAutoLogic(base44, { order_id, project_id, service_date }) {
  const sr = base44.asServiceRole;
  if (!service_date) return { error: "Falta service_date", status: 400 };

  // Resolver proyecto: directo, por order_id, o crear uno mínimo
  let projectId = project_id || "";
  let project = null;
  if (projectId) {
    project = await sr.entities.OpProject.get(projectId).catch(() => null);
  }
  if (!project && order_id) {
    const projects = await sr.entities.OpProject.filter({ order_id }).catch(() => []);
    project = projects?.[0] || null;
    if (project) projectId = project.id;
  }
  // No encontrado por order_id (ServiceOrder.id): buscar por lead_id. El lead con
  // linked_order_id = order_id puede tener un OpProject creado por pipelineToOpProject
  // con order_id = lead.id (race condition). Reconectar su order_id al ServiceOrder.id
  // y reutilizarlo → así NO se duplica el proyecto.
  if (!project && order_id) {
    try {
      const leads = await sr.entities.PipelineLead.filter({ linked_order_id: order_id }).catch(() => []);
      const lead = leads?.[0];
      if (lead) {
        const byLead = await sr.entities.OpProject.filter({ order_id: lead.id }).catch(() => []);
        const leadProj = byLead?.[0];
        if (leadProj) {
          await sr.entities.OpProject.update(leadProj.id, { order_id }).catch(() => {});
          leadProj.order_id = order_id;
          project = leadProj;
          projectId = project.id;
        }
      }
    } catch (_) {}
  }
  if (!project && order_id) {
    const order = await sr.entities.ServiceOrder.get(order_id).catch(() => null);
    if (order) {
      project = await sr.entities.OpProject.create({
        order_id,
        is_manual: false,
        title: order.client_name ? `Proyecto — ${order.client_name}` : "Proyecto",
        client_name: order.client_name || "",
        address: order.service_address || "",
        service_type: (order.services?.[0]?.service_name) || "",
        start_date: service_date,
        status: "programado",
        created_from: "pipeline",
      });
      projectId = project.id;
    }
  }
  if (!project) return { error: "No se pudo resolver el proyecto", status: 400 };

  // MATERIALIZAR la propuesta de BIDAI/cotización en OpStage + OpMaterial ligados
  // al proyecto (idempotente). Así la vista de operación NO sale vacía al agendar.
  try { await materializarPropuestaObra(base44, { project_id: projectId }); }
  catch (e) { console.log("[cronogramaAuto] materializar error:", e?.message || e); }

  // Anti-duplicado: no crear si ya hay cronograma en borrador/firmado_bid
  const existingDocs = await sr.entities.DocumentoProyecto.filter({ project_id: projectId, doc_type: "cronograma" }).catch(() => []);
  const hasActive = (existingDocs || []).some(d => d.cronograma_status === "borrador" || d.cronograma_status === "firmado_bid");
  if (hasActive) return { ok: true, already_exists: true, message: "Ya hay un cronograma en proceso" };

  // Configuración
  const settings = (await sr.entities.OpSettings.list().catch(() => []))[0] || null;
  const skipSundays = settings?.cronograma_skip_sundays !== false;
  const clientSignDays = Number(settings?.cronograma_client_sign_days) || 7;

  // Obtener etapas: OpStage > BidaiKnowledge > Cotizacion
  let stages = [];
  const rawStages = await sr.entities.OpStage.filter({ project_id: projectId }, "order_index", 200).catch(() => []);
  if (rawStages && rawStages.length) {
    stages = rawStages.slice().sort((a, b) => (a.order_index || 0) - (b.order_index || 0)).map(s => ({
      name: s.name || "Etapa",
      duration_days: Number(s.duration_days) || 1,
      notes: s.notes || "",
    }));
  }
  if (!stages.length && project.order_id) {
    const kn = await sr.entities.BidaiKnowledge.filter({ order_id: project.order_id }).catch(() => []);
    const k = kn?.[0];
    if (k?.stages?.length) {
      stages = k.stages.map(s => ({
        name: s.name || "Etapa",
        duration_days: Number(s.duration_days) || 1,
        notes: s.description || "",
      }));
    }
  }
  if (!stages.length && project.order_id) {
    const cots = await sr.entities.Cotizacion.filter({ linked_order_id: project.order_id }).catch(() => []);
    const cot = cots?.[0];
    if (cot?.stages?.length) {
      stages = cot.stages.map(s => ({
        name: s.title || "Etapa",
        duration_days: 1,
        notes: s.description || "",
      }));
    }
  }
  if (!stages.length) {
    stages = [{ name: "Ejecución del servicio", duration_days: 1, notes: "" }];
  }

  // Calcular fechas en secuencia
  const stagesWithDates = calcCronogramaStages(stages, service_date, skipSundays);
  const endDate = stagesWithDates.length ? stagesWithDates[stagesWithDates.length - 1].end_date : service_date;

  // Cliente
  let clientName = project.client_name || "Cliente";
  let clientEmail = "";
  let clientPhone = "";
  if (project.order_id) {
    const order = await sr.entities.ServiceOrder.get(project.order_id).catch(() => null);
    if (order) {
      clientName = order.client_name || clientName;
      clientEmail = order.client_email || "";
      clientPhone = order.client_phone || order.client_whatsapp || "";
    }
  }

  // Folio CRG-YYMM-NN
  const today = new Date().toISOString().slice(0, 10);
  const yy = today.slice(2, 4), mm = today.slice(5, 7);
  const prefix = `CRG-${yy}${mm}-`;
  const allDocs = await sr.entities.DocumentoProyecto.list(1000).catch(() => []);
  const n = (allDocs || []).filter(d => String(d.folio || '').startsWith(prefix)).length + 1;
  const folio = `${prefix}${String(n).padStart(2, '0')}`;
  const token = crypto.randomUUID();

  const version = (existingDocs || []).length + 1;
  const clientSignDue = addDays(today, clientSignDays);

  const html = buildCronogramaHTML({
    folio, fecha: today, clientName,
    projectTitle: project.title || "",
    stages: stagesWithDates, progressPct: 0, hechas: 0, total: stagesWithDates.length,
    endDate, team: [], nextMilestone: null,
    cronogramaStatus: "borrador",
  });

  const fileName = cronogramaFileName(folio, clientName);

  const doc = await sr.entities.DocumentoProyecto.create({
    project_id: projectId,
    order_id: project.order_id || "",
    doc_type: "cronograma",
    folio, token, file_name: fileName,
    client_name: clientName,
    client_email: clientEmail,
    client_phone: clientPhone,
    project_title: project.title || "",
    generated_by_name: "Sistema (cotización firmada)",
    client_visible: true,
    stages_snapshot: stagesWithDates,
    cronograma_status: "borrador",
    cronograma_version: version,
    skip_sundays: skipSundays,
    client_sign_due_date: clientSignDue,
  });

  // Actualizar fechas del proyecto
  try {
    await sr.entities.OpProject.update(projectId, { start_date: service_date, end_date: endDate });
  } catch (_) {}

  // Notificar arquitecto + admin
  await notifyTeamBorrador(base44, { folio, clientName, service_date, endDate, projectId });

  return {
    ok: true, document_id: doc.id, folio, token,
    cronograma_status: "borrador", stages: stagesWithDates, end_date: endDate,
  };
}

async function notifyTeamBorrador(base44, { folio, clientName, service_date, endDate, projectId }) {
  const sr = base44.asServiceRole;
  let settings = null;
  try { settings = (await sr.entities.OpSettings.list().catch(() => []))[0] || null; } catch (_) {}
  const cfgAdmin = settings?.notify_admin_email && String(settings.notify_admin_email).trim();
  const cfgArq = settings?.notify_arquitecto_email && String(settings.notify_arquitecto_email).trim();
  const adminEmail = cfgAdmin || ADMIN_EMAIL;
  const arqEmail = cfgArq && cfgArq !== adminEmail ? cfgArq : "";

  const subject = `📋 Cronograma por revisar y firmar — ${clientName} — inicia ${service_date}`;
  const projectLink = `${APP_BASE_URL}/OpsProjectDetail?id=${projectId}`;
  const emailHTML = `
    <h2 style="color:#013144">Cronograma por revisar y firmar</h2>
    <p><strong>Folio:</strong> ${folio}</p>
    <p><strong>Cliente:</strong> ${clientName}</p>
    <p><strong>Inicio:</strong> ${service_date}</p>
    <p><strong>Término estimado:</strong> ${endDate}</p>
    <p>El cliente firmó su cotización y agendó su día de inicio. Revisa el cronograma, ajusta las fechas si es necesario y fírmalo para enviarlo al cliente.</p>
    <p><a href="${projectLink}">Abrir proyecto</a></p>
  `;
  const plainText = [
    `Cronograma por revisar y firmar`,
    `Folio: ${folio}`,
    `Cliente: ${clientName}`,
    `Inicio: ${service_date}`,
    `Término estimado: ${endDate}`,
    ``,
    `Abrir proyecto: ${projectLink}`,
    `-- BID Soluciones Integrales`,
  ].join("\r\n");

  try {
    await sendGmail(base44, { to: arqEmail || adminEmail, subject, html: emailHTML, plainText });
    if (arqEmail) await sendGmail(base44, { to: adminEmail, subject, html: emailHTML, plainText });
  } catch (e) { console.log("[cronogramaAuto] notify error:", e?.message || e); }

  try {
    await sr.entities.AdminNotification.create({
      title: `📋 Cronograma por revisar — ${clientName}`,
      message: `Cronograma ${folio} en borrador. Inicia ${service_date}. Revísalo y fírmalo para enviarlo al cliente.`,
      type: "alert",
      client_name: clientName,
      read: false,
    });
  } catch (_) {}
}