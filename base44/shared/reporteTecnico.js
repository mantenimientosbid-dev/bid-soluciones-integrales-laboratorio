// Lógica compartida para generar el REPORTE TÉCNICO.
// Se llama desde:
//   - generarReporteTecnico (generación manual admin/arquitecto desde Trabajo Actual o Documentos)
//
// ADITIVO: reusa ReporteVisita (conceptos, fotos, hora de llegada, RO),
// BidaiReporte (propuesta de etapas/recomendaciones) y datos del proyecto.
// No dupliques ni inventes datos.
// ANTI-DUPLICADO: un solo RT- por visita. Si ya existe para el visita_id,
// se actualiza (reimpresión) en lugar de crear uno nuevo.
// DOBLE CIEGO: si se comparte con el cliente, no muestra costo interno,
// pago del técnico ni margen. Solo datos técnicos: hallazgos, evidencia,
// recomendaciones y conclusión.
import { buildReporteTecnicoHTML, reporteTecnicoFileName } from './documentoHTML.js';

// Punto de entrada único. Recibe project_id y opcionalmente visita_id.
//  1. Resuelve la visita (ReporteVisita) — la última finalizada o en curso.
//  2. Extrae conceptos (hallazgos), fotos, transcripción y hora de llegada.
//  3. Carga el BidaiReporte si está vinculado (para recomendaciones).
//  4. Genera el diagnóstico con IA a partir de la transcripción.
//  5. Si ya existe un RT- para esta visita → lo ACTUALIZA (reimpresión).
//     Si no existe → lo CREA (folio RT-YYMM-NN nuevo).
//  6. Construye el HTML del documento con el Design System.
//  No lanza: errores se loguean y se devuelven en el resultado.
export async function generateReporteTecnico(base44, opts) {
  const { project_id, visita_id = "", generated_by_name = "BID" } = opts;
  const sr = base44.asServiceRole;

  // ── 1. Resolver proyecto ──
  const project = await sr.entities.OpProject.get(project_id).catch(() => null);
  if (!project) return { error: "Proyecto no encontrado" };

  // ── 2. Resolver visita (ReporteVisita) ──
  let visita = null;
  if (visita_id) {
    visita = await sr.entities.ReporteVisita.get(visita_id).catch(() => null);
  }
  if (!visita) {
    // Buscar la última visita del proyecto (finalizada o en curso)
    const visitas = await sr.entities.ReporteVisita.filter(
      { project_id }, "-created_date", 10
    ).catch(() => []);
    visita = (visitas || []).find(v => (v.concepts || []).length > 0) || (visitas || [])[0] || null;
  }
  if (!visita) return { error: "No hay visita registrada para este proyecto" };

  // ── 3. Anti-duplicado: ¿ya existe un RT- para esta visita? ──
  let prev = null;
  if (visita.id) {
    const existing = await sr.entities.DocumentoProyecto.filter(
      { project_id, doc_type: "reporte_tecnico", visita_id: visita.id }
    ).catch(() => []);
    prev = (existing || []).sort((a, b) =>
      new Date(b.created_date || 0) - new Date(a.created_date || 0)
    )[0] || null;
  }
  const isReprint = !!prev;

  // ── 4. Datos del cliente y obra ──
  let clientName = project.client_name || "Cliente";
  let clientEmail = "";
  let clientPhone = "";
  let serviceAddress = project.address || "";

  if (project.order_id) {
    const order = await sr.entities.ServiceOrder.get(project.order_id).catch(() => null);
    if (order) {
      clientName = order.client_name || clientName;
      clientEmail = order.client_email || "";
      clientPhone = order.client_phone || order.client_whatsapp || "";
      serviceAddress = order.service_address || serviceAddress;
    }
  }

  // ── 5. Conceptos / hallazgos (del ReporteVisita) ──
  const concepts = visita.concepts || [];

  // Transcripción combinada (para el diagnóstico IA)
  const transcription = concepts
    .map((c) => c.description || "(sin descripción)")
    .join("\n—\n");

  // Hallazgos snapshot con severidad inferida
  const hallazgosSnapshot = concepts.map((c) => {
    const desc = (c.description || "").toLowerCase();
    let severity = "info";
    if (/(urgente|cr[ií]tic|fuga|riesgo|inmediato|colapso|drenaje|cortocircuito)/.test(desc)) {
      severity = "danger";
    } else if (/(atenci[oó]n|revisar|pr[oó]ximamente|desgaste|humedad|grieta|oxido|fisura)/.test(desc)) {
      severity = "warn";
    }
    return {
      description: c.description || "Hallazgo",
      severity,
      photos: c.photos || [],
    };
  });

  // ── 6. BidaiReporte: recomendaciones (etapas propuestas) ──
  let recomendaciones = [];
  if (visita.bidai_reporte_id) {
    const reporte = await sr.entities.BidaiReporte.get(visita.bidai_reporte_id).catch(() => null);
    if (reporte && reporte.stages) {
      recomendaciones = reporte.stages.map((s) => ({
        title: s.name || "Recomendación",
        description: s.description || "",
      }));
    }
  }

  // ── 7. Evidencia: todas las fotos de los conceptos ──
  const evidenceSnapshot = [];
  concepts.forEach((c, ci) => {
    (c.photos || []).forEach((url) => {
      evidenceSnapshot.push({
        url,
        photo_type: "PROBLEM",
        caption: `Hallazgo ${ci + 1}`,
      });
    });
  });

  // ── 8. Diagnóstico con IA (a partir de la transcripción) ──
  let diagnostico = "";
  if (transcription) {
    try {
      const llmRes = await sr.integrations.Core.InvokeLLM({
        prompt: `Eres un responsable de obra de BID Soluciones Integrales escribiendo el diagnóstico técnico de una visita de inspección.

Proyecto: ${project.title || project.client_name || ""}
Cliente: ${clientName}

Hallazgos reportados por el inspector en sitio:
${transcription}

Escribe un resumen de diagnóstico de 2-4 líneas en lenguaje claro y profesional: qué se revisó y cuál es la conclusión general. No uses saludos ni despedidas, solo el texto del diagnóstico. Sé preciso y técnico, sin adornos.`,
        response_json_schema: { type: "object", properties: { diagnostico: { type: "string" } } },
      });
      diagnostico = llmRes?.diagnostico || "";
    } catch (_) { diagnostico = ""; }
  }
  if (!diagnostico) {
    const n = hallazgosSnapshot.length;
    const criticos = hallazgosSnapshot.filter(h => h.severity === "danger").length;
    const aten = hallazgosSnapshot.filter(h => h.severity === "warn").length;
    diagnostico = `Inspección del sitio con ${n} hallazgo(s) registrado(s)` +
      (criticos > 0 ? `, ${criticos} crítico(s)` : "") +
      (aten > 0 ? `, ${aten} que requiere(n) atención` : "") +
      `. Se recomienda cotizar los puntos críticos de forma inmediata.`;
  }

  // ── 9. Conclusión ──
  const criticos = hallazgosSnapshot.filter(h => h.severity === "danger").length;
  let conclusion = "";
  if (criticos > 0) {
    const nums = hallazgosSnapshot
      .map((h, i) => h.severity === "danger" ? i + 1 : null)
      .filter(Boolean)
      .join(" y ");
    conclusion = `Se recomienda cotizar los puntos ${nums} de forma inmediata.`;
  } else if (recomendaciones.length > 0) {
    conclusion = `Se recomienda cotizar los trabajos sugeridos en orden de prioridad.`;
  } else {
    conclusion = `No se requieren acciones inmediatas. Se sugiere monitoreo preventivo.`;
  }

  // ── 10. Fechas ──
  const today = new Date().toISOString().slice(0, 10);
  const arrivalAt = visita.arrival_at || visita.created_date || "";
  const visitaFecha = (arrivalAt || "").slice(0, 10) || today;

  // ── 11. Folio + token ──
  let folio, token;
  if (isReprint) {
    folio = prev.folio;
    token = prev.token;
  } else {
    const yy = today.slice(2, 4), mm = today.slice(5, 7);
    const prefix = `RT-${yy}${mm}-`;
    const allDocs = await sr.entities.DocumentoProyecto.list(1000).catch(() => []);
    const n = (allDocs || []).filter(d => String(d.folio || '').startsWith(prefix)).length + 1;
    folio = `${prefix}${String(n).padStart(2, '0')}`;
    token = crypto.randomUUID();
  }

  // ── 12. HTML del documento ──
  const html = buildReporteTecnicoHTML({
    folio,
    fecha: visitaFecha,
    arrivalAt,
    inspectorName: visita.ro_name || generated_by_name,
    clientName,
    serviceAddress,
    projectTitle: project.title || "",
    diagnostico,
    hallazgos: hallazgosSnapshot,
    recomendaciones,
    evidence: evidenceSnapshot,
    conclusion,
  });
  const fileName = reporteTecnicoFileName(folio, clientName);

  // ── 13. Crear o actualizar registro ──
  const recordData = {
    doc_type: "reporte_tecnico",
    file_name: fileName,
    client_name: clientName,
    client_email: clientEmail,
    client_phone: clientPhone,
    project_title: project.title || "",
    service_address: serviceAddress,
    generated_by_name,
    client_visible: true,
    visita_id: visita.id || "",
    arrival_at: arrivalAt,
    inspector_name: visita.ro_name || generated_by_name,
    diagnostico,
    hallazgos_snapshot: hallazgosSnapshot,
    recomendaciones_snapshot: recomendaciones,
    conclusion,
    evidence_snapshot: evidenceSnapshot,
  };

  let doc;
  if (isReprint) {
    doc = await sr.entities.DocumentoProyecto.update(prev.id, recordData);
  } else {
    doc = await sr.entities.DocumentoProyecto.create({
      project_id,
      order_id: project.order_id || "",
      folio, token,
      ...recordData,
    });
  }

  return {
    document_id: doc?.id || "",
    folio, token, html, file_name: fileName,
    doc_type: "reporte_tecnico",
    status: isReprint ? "reimpreso" : "generado",
  };
}