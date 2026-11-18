import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { buildReporteAvanceHTML, reporteAvanceFileName } from '../../shared/documentoHTML.js';

// Genera un REPORTE DE AVANCE DE OBRA ligado al proyecto. Es el documento más
// importante de BID: la prueba de que hay proceso.
// SOLO admin o arquitecto (accessInfo). DOBLE CIEGO: muestra el dinero del
// CLIENTE (contratado, pagado, saldo, IVA) pero NUNCA el costo interno, pago
// del técnico ni margen.
// Aditivo: reusa OpStage (etapas), WorkProof+WorkProofPhoto (fotos), WorkLogEntry
// (bitácora para la nota IA), OpAssignment+Technician (equipo) y finanzas del proyecto.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { project_id, corte_fecha } = body || {};
    if (!project_id) return Response.json({ error: "Falta project_id" }, { status: 400 });

    const project = await sr.entities.OpProject.get(project_id).catch(() => null);
    if (!project) return Response.json({ error: "Proyecto no encontrado" }, { status: 404 });

    const today = corte_fecha || new Date().toISOString().slice(0, 10);

    // ── Etapas (OpStage) ──
    const rawStages = await sr.entities.OpStage.filter({ project_id }, "order_index", 200).catch(() => []);
    const stages = (rawStages || []).slice().sort((a, b) => (a.order_index || 0) - (b.order_index || 0)).map((s) => {
      const done = s.status === "finalizado" || !!s.completed_at;
      const active = !done && Number(s.progress) > 0;
      return {
        name: s.name || "Etapa",
        start_date: s.start_date || "",
        end_date: s.end_date || "",
        status: done ? "done" : active ? "active" : "pending",
        progress: Math.max(0, Math.min(100, Math.round(Number(s.progress) || 0))),
        real_vs_planned_days: s.real_vs_planned_days ?? null,
      };
    });

    const totalStages = stages.length;
    const hechas = stages.filter(s => s.status === "done").length;
    const avanceFisicoPct = totalStages ? Math.round((hechas / totalStages) * 100) : 0;

    // ── Próximo hito ──
    const nextIdx = stages.findIndex(s => s.status !== "done");
    const nextMilestoneLabel = nextIdx >= 0 ? stages[nextIdx].name : "";
    const nextMilestoneDate = nextIdx >= 0 ? (stages[nextIdx].start_date || stages[nextIdx].end_date || "") : "";

    // ── Equipo (OpAssignment + Technician) ──
    const rawAsg = await sr.entities.OpAssignment.filter({ project_id }).catch(() => []);
    const allTechs = await sr.entities.Technician.list(500).catch(() => []);
    const techById: Record<string, any> = {};
    (allTechs || []).forEach(t => { if (t.id) techById[t.id] = t; });
    const teamMap: Record<string, number> = {};
    (rawAsg || []).forEach((a) => {
      const tech = techById[a.technician_id];
      const role = (tech?.specialties?.[0]) || a.technician_name || "Personal";
      teamMap[role] = (teamMap[role] || 0) + 1;
    });
    const team = Object.keys(teamMap).map(role => ({ role, count: teamMap[role] }));

    // ── Finanzas del cliente (doble ciego: sin costos internos) ──
    let clientName = project.client_name || "Cliente";
    let clientPhone = "";
    let serviceAddress = project.address || "";
    let contratado = Number(project.revenue || 0);

    if (project.order_id) {
      const order = await sr.entities.ServiceOrder.get(project.order_id).catch(() => null);
      if (order) {
        clientName = order.client_name || clientName;
        clientPhone = order.client_phone || order.client_whatsapp || "";
        serviceAddress = order.service_address || serviceAddress;
        if (!contratado) contratado = Number(order.total_price || 0);
      }
    }

    const ivaRate = 16;
    const ivaAmount = Math.round(contratado * (ivaRate / (100 + ivaRate)) * 100) / 100;

    // Pagado: suma de recibos del proyecto
    const recibos = await sr.entities.DocumentoProyecto.filter({ project_id, doc_type: "recibo" }).catch(() => []);
    const pagado = (recibos || []).reduce((sum, r) => sum + Number(r.total || 0), 0);
    const saldoPendiente = Math.max(0, contratado - pagado);
    const pagadoPct = contratado > 0 ? Math.min(100, Math.round((pagado / contratado) * 100)) : 0;

    // ── Días restantes ──
    let diasRestantes = 0;
    if (project.end_date) {
      const msPerDay = 24 * 60 * 60 * 1000;
      const corte = new Date(today + "T00:00:00");
      const endDate = new Date(project.end_date + "T00:00:00");
      diasRestantes = Math.max(0, Math.round((endDate.getTime() - corte.getTime()) / msPerDay));
    }

    // ── Fotos (WorkProof → WorkProofPhoto; fallback: ServiceOrder) ──
    let photos: any[] = [];
    if (project.order_id) {
      const wps = await sr.entities.WorkProof.filter({ order_id: project.order_id }).catch(() => []);
      for (const wp of (wps || [])) {
        const wpPhotos = await sr.entities.WorkProofPhoto.filter({ work_proof_id: wp.id }).catch(() => []);
        photos.push(...(wpPhotos || []).filter(p => p.url));
      }
    }
    if (photos.length === 0 && project.order_id) {
      const order = await sr.entities.ServiceOrder.get(project.order_id).catch(() => null);
      if (order) {
        (order.photos_before || []).forEach((url: string) => photos.push({ url, type: "BEFORE" }));
        (order.photos_after || []).forEach((url: string) => photos.push({ url, type: "AFTER" }));
      }
    }
    photos = photos.slice(0, 9);
    const evidenceSnapshot = photos.map(p => ({
      url: p.url,
      photo_type: p.type || "DETAIL",
      caption: p.type === "BEFORE" ? "Antes" : p.type === "AFTER" ? "Después" : "",
    }));

    // ── Bitácora (para nota ejecutiva IA) ──
    let bitacoraEntries: any[] = await sr.entities.WorkLogEntry.filter({ project_id }).catch(() => []) || [];
    if (bitacoraEntries.length === 0 && project.order_id) {
      bitacoraEntries = await sr.entities.WorkLogEntry.filter({ order_id: project.order_id }).catch(() => []) || [];
    }

    // ── Semana label ──
    function getWeekNumber(d: string): number {
      const date = new Date(d + "T00:00:00");
      date.setDate(date.getDate() + 3 - ((date.getDay() + 6) % 7));
      const week1 = new Date(date.getFullYear(), 0, 4);
      return 1 + Math.round(((date.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7);
    }
    const semanaLabel = `Semana ${getWeekNumber(today)} · ${today.slice(0, 4)}`;

    // ── Report number ──
    const existingReports = await sr.entities.DocumentoProyecto.filter({ project_id, doc_type: "reporte_avance" }).catch(() => []);
    const reportNumber = (existingReports || []).length + 1;

    // ── Folio RA-YYMM-NN ──
    const yy = today.slice(2, 4), mm = today.slice(5, 7);
    const prefix = `RA-${yy}${mm}-`;
    const allDocs = await sr.entities.DocumentoProyecto.list(1000).catch(() => []);
    const n = (allDocs || []).filter(d => String(d.folio || '').startsWith(prefix)).length + 1;
    const folio = `${prefix}${String(n).padStart(2, '0')}`;
    const token = crypto.randomUUID();

    // ── Nota ejecutiva con IA ──
    let notaEjecutiva = "";
    try {
      const stagesSummary = stages.map(s => {
        let line = `- ${s.name}: ${s.status === "done" ? "Completado" : s.status === "active" ? "En curso" : "Pendiente"}${s.progress ? ` (${s.progress}%)` : ""}`;
        if (s.status === "done" && s.real_vs_planned_days != null) {
          line += s.real_vs_planned_days > 0 ? ` (${s.real_vs_planned_days}d de retraso)` : s.real_vs_planned_days < 0 ? ` (${Math.abs(s.real_vs_planned_days)}d de adelanto)` : " (a tiempo)";
        }
        return line;
      }).join("\n");
      const bitacoraSummary = bitacoraEntries.slice(0, 10).map(e =>
        `- ${e.technician_name || "Técnico"}: ${e.text || ""}`
      ).join("\n") || "Sin entradas de bitácora";

      const llmRes = await sr.integrations.Core.InvokeLLM({
        prompt: `Eres un responsable de obra de BID Soluciones Integrales escribiendo una nota ejecutiva para el cliente sobre el avance de su proyecto.

Proyecto: ${project.title}
Cliente: ${clientName}
Avance físico: ${avanceFisicoPct}% (${hechas} de ${totalStages} etapas completadas)
Días restantes: ${diasRestantes}

Etapas:
${stagesSummary}

Bitácora reciente:
${bitacoraSummary}

Próximo hito: ${nextMilestoneLabel || "Por definir"}

Escribe una nota ejecutiva de 2-4 líneas en lenguaje claro y profesional para el cliente. Menciona qué se logró, el avance general y qué sigue. No uses saludos ni despedidas, solo el texto de la nota.`,
        response_json_schema: { type: "object", properties: { nota: { type: "string" } } },
      });
      notaEjecutiva = (llmRes as any)?.nota || "";
    } catch (_) { notaEjecutiva = ""; }

    if (!notaEjecutiva) {
      const fmtCorte = new Date(today + "T00:00:00").toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" });
      notaEjecutiva = `Al corte del ${fmtCorte}, el proyecto presenta un avance físico del ${avanceFisicoPct}% (${hechas} de ${totalStages} etapas completadas).` +
        (nextMilestoneLabel ? ` El siguiente hito es ${nextMilestoneLabel}` : "") +
        (diasRestantes > 0 ? `, programado para los próximos ${diasRestantes} días.` : ".");
    }

    // ── Build HTML ──
    const html = buildReporteAvanceHTML({
      folio, corteFecha: today, semanaLabel,
      clientName, clientPhone,
      projectTitle: project.title || "",
      serviceAddress,
      avanceFisicoPct, pagadoPct, nextMilestoneLabel, diasRestantes,
      stages, contratado, pagado, saldoPendiente, ivaRate, ivaAmount,
      evidence: evidenceSnapshot, team, notaEjecutiva,
      endDate: project.end_date || "",
    });

    const fileName = reporteAvanceFileName(folio, clientName);

    const doc = await sr.entities.DocumentoProyecto.create({
      project_id, order_id: project.order_id || "",
      doc_type: "reporte_avance", folio, token, file_name: fileName,
      client_name: clientName, project_title: project.title || "",
      generated_by_name: acc.name || "BID",
      client_visible: true,
      corte_fecha: today, semana_label: semanaLabel,
      report_number: reportNumber,
      avance_fisico_pct: avanceFisicoPct, pagado_pct: pagadoPct,
      contratado, pagado, saldo_pendiente: saldoPendiente,
      iva_rate: ivaRate, iva_amount: ivaAmount,
      dias_restantes: diasRestantes,
      stages_snapshot: stages,
      evidence_snapshot: evidenceSnapshot,
      team_snapshot: team,
      next_milestone_label: nextMilestoneLabel,
      next_milestone_date: nextMilestoneDate,
      nota_ejecutiva: notaEjecutiva,
      service_address: serviceAddress,
    });

    return Response.json({
      document_id: doc.id, folio, token, html, file_name: fileName, doc_type: "reporte_avance",
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});