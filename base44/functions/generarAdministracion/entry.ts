import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { buildAdministracionHTML, administracionFileName } from '../../shared/documentoHTML.js';

// Genera el documento ADMINISTRACIÓN DE PROYECTO (AP) — vista integral INTERNA.
// A diferencia del reporte de avance (RF-), aquí SÍ se muestran costos, utilidad y margen.
// NUNCA se comparte con el cliente. client_visible = false.
// SOLO admin o arquitecto. Aditivo: reusa etapas, extras, materiales, jornadas, finanzas,
// riesgos (OpAlert), incidencias (WorkLogEntry) y aprendizaje BIDAI (estimado vs real).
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

    // ── Cliente y orden ──
    let clientName = project.client_name || "Cliente";
    let serviceAddress = project.address || "";
    let orderId = project.order_id || "";
    if (orderId) {
      const order = await sr.entities.ServiceOrder.get(orderId).catch(() => null);
      if (order) {
        clientName = order.client_name || clientName;
        serviceAddress = order.service_address || serviceAddress;
      }
    }

    // ── Responsable de obra ──
    let responsable = project.responsible_email || "";
    if (!responsable) {
      const settings = await sr.entities.OpSettings.list(1).catch(() => []);
      responsable = (settings || [])[0]?.notify_arquitecto_email || (settings || [])[0]?.notify_admin_email || "";
    }

    // ── Etapas (OpStage) ──
    const rawStages = await sr.entities.OpStage.filter({ project_id }, "order_index", 200).catch(() => []);
    const stages = (rawStages || []).slice().sort((a, b) => (a.order_index || 0) - (b.order_index || 0)).map((s) => {
      const done = s.status === "finalizado" || !!s.completed_at;
      const active = !done && Number(s.progress) > 0;
      return {
        name: s.name || "Etapa",
        start_date: s.start_date || "",
        end_date: s.end_date || "",
        real_end: s.completed_at ? String(s.completed_at).slice(0, 10) : "",
        status: done ? "done" : active ? "active" : "pending",
        progress: Math.max(0, Math.min(100, Math.round(Number(s.progress) || 0))),
      };
    });
    const totalStages = stages.length;
    const hechas = stages.filter(s => s.status === "done").length;
    const avanceFisicoPct = totalStages ? Math.round((hechas / totalStages) * 100) : Math.round(Number(project.progress || 0));

    // ── Extras autorizados (SolicitudExtra) ──
    const extras = await sr.entities.SolicitudExtra.filter({ project_id }).catch(() => []);
    const extrasAutorizados = (extras || []).filter(e => e.status === "autorizada" && e.applied_to_project);
    const extrasTotal = extrasAutorizados.reduce((sum, e) => sum + Number(e.total || 0), 0);

    // ── Alcance (lo contratado + extras) ──
    const alcance: any[] = [];
    // Concepto principal: el proyecto/orden
    const contratado = Number(project.revenue || 0);
    if (contratado > 0) {
      alcance.push({ concepto: project.title || "Servicio contratado", cantidad: 1, importe: contratado, es_extra: false });
    } else if (orderId) {
      const order = await sr.entities.ServiceOrder.get(orderId).catch(() => null);
      if (order && Number(order.total_price || 0) > 0) {
        alcance.push({ concepto: project.title || "Servicio contratado", cantidad: 1, importe: Number(order.total_price), es_extra: false });
      }
    }
    // Extras como filas aparte
    for (const e of extrasAutorizados) {
      alcance.push({ concepto: e.hallazgo || "Trabajo extra autorizado", cantidad: 1, importe: Number(e.total || 0), es_extra: true });
    }

    // ── Materiales reales (OpMaterial, excluir cancelado) ──
    const materials = await sr.entities.OpMaterial.filter({ project_id }).catch(() => []);
    const costoMateriales = (materials || []).filter(m => m.status !== "cancelado")
      .reduce((sum, m) => sum + Number(m.cost_real || m.cost_estimated || 0), 0);

    // ── Mano de obra (OpAssignment con cost_day) ──
    const assignments = await sr.entities.OpAssignment.filter({ project_id }).catch(() => []);
    const costoManoObra = (assignments || []).reduce((sum, a) => sum + Number(a.cost_day || 0), 0);

    // ── Otros gastos (de project.cost_*_real menos lo ya calculado) ──
    const projectCostLabor = Number(project.cost_labor_real || 0);
    const projectCostMaterials = Number(project.cost_materials_real || 0);
    const otrosGastos = Math.max(0, (projectCostLabor + projectCostMaterials) - costoMateriales - costoManoObra);

    // ── Recibos (pagado) ──
    const recibos = await sr.entities.DocumentoProyecto.filter({ project_id, doc_type: "recibo" }).catch(() => []);
    const pagado = (recibos || []).reduce((sum, r) => sum + Number(r.total || 0), 0);
    const ingresoTotal = contratado + extrasTotal;
    const pagadoPct = ingresoTotal > 0 ? Math.min(100, Math.round((pagado / ingresoTotal) * 100)) : 0;

    // ── Utilidad y margen ──
    const costoTotal = costoMateriales + costoManoObra + otrosGastos;
    const utilidad = ingresoTotal - costoTotal;
    const margenPct = ingresoTotal > 0 ? Math.round((utilidad / ingresoTotal) * 100) : 0;

    // ── BIDAI aprendizaje (estimado vs real) ──
    const bidaiRecords = await sr.entities.BidaiKnowledge.filter({ project_id }).catch(() => []);
    const bidai = (bidaiRecords || [])[0];
    const estimadoTotal = bidai ? Number(bidai.estimated_total_cost || 0) : null;
    const realTotal = bidai ? Number(bidai.real_total_cost || costoTotal) : null;
    const desviacionPct = (estimadoTotal != null && estimadoTotal > 0)
      ? Math.round(((realTotal - estimadoTotal) / estimadoTotal) * 100)
      : null;

    // ── Equipo (OpAssignment + Technician) ──
    const allTechs = await sr.entities.Technician.list(500).catch(() => []);
    const techById: Record<string, any> = {};
    (allTechs || []).forEach(t => { if (t.id) techById[t.id] = t; });
    const teamMap: Record<string, { count: number; jornadas: number }> = {};
    (assignments || []).forEach((a) => {
      const tech = techById[a.technician_id];
      const role = (tech?.specialties?.[0]) || a.technician_name || "Personal";
      if (!teamMap[role]) teamMap[role] = { count: 0, jornadas: 0 };
      teamMap[role].count += 1;
      teamMap[role].jornadas += 1;
    });
    const equipo = Object.keys(teamMap).map(role => ({ role, count: teamMap[role].count, jornadas: teamMap[role].jornadas }));

    // ── Riesgos y decisiones ──
    const riesgos: any[] = [];

    // OpAlert (no resueltas)
    const alerts = await sr.entities.OpAlert.filter({ project_id }).catch(() => []);
    for (const a of (alerts || [])) {
      if (a.resolved) continue;
      riesgos.push({
        tipo: a.title || "Alerta",
        severity: a.severity || "info",
        descripcion: a.message || a.title || "",
        fecha: (a.created_date || "").slice(0, 10),
        actor: "Sistema",
      });
    }

    // WorkLogEntry incidencias
    const logEntries = await sr.entities.WorkLogEntry.filter({ project_id }).catch(() => []);
    for (const e of (logEntries || [])) {
      if ((e.category || "") === "complicacion") {
        riesgos.push({
          tipo: "Incidencia en obra",
          severity: "warning",
          descripcion: e.text || "",
          fecha: (e.created_date || "").slice(0, 10),
          actor: e.technician_name || "Técnico",
        });
      }
    }

    // Extras autorizados como decisiones
    for (const e of extrasAutorizados) {
      riesgos.push({
        tipo: "Extra autorizado",
        severity: "info",
        descripcion: e.hallazgo || "Trabajo extra",
        fecha: (e.authorized_at || "").slice(0, 10),
        actor: e.authorized_by || "Cliente",
      });
    }

    // Retraso de material
    const matRetrasado = (materials || []).filter(m => m.status === "retrasado" || m.status === "espera_material");
    if (matRetrasado.length > 0) {
      riesgos.push({
        tipo: "Material retrasado",
        severity: "warning",
        descripcion: `${matRetrasado.length} material(es) en espera/retraso`,
        fecha: today,
        actor: "Sistema",
      });
    }

    // ── Días ──
    const corte = new Date(today + "T00:00:00");
    let diasTranscurridos = 0;
    const startStr = project.actual_start || project.start_date;
    if (startStr) {
      const start = new Date(startStr + "T00:00:00");
      diasTranscurridos = Math.max(0, Math.round((corte.getTime() - start.getTime()) / 86400000));
    }
    let diasRestantes = 0;
    if (project.end_date) {
      const end = new Date(project.end_date + "T00:00:00");
      diasRestantes = Math.round((end.getTime() - corte.getTime()) / 86400000);
    }

    // ── Salud del proyecto ──
    const st = (project.status || "").toLowerCase();
    let salud = "ok";
    if (st.includes("critico") || st.includes("retraso_critico")) salud = "danger";
    else if (st.includes("retraso") || st.includes("riesgo") || st.includes("espera")) salud = "warn";

    // ── Próximos pasos ──
    const nextPending = stages.find(s => s.status !== "done");
    let proximosPasos = nextPending
      ? `Completar "${nextPending.name}"`
      : "Cierre del proyecto y entrega final.";
    if (project.end_date) proximosPasos += ` — meta: ${project.end_date}.`;
    if (diasRestantes > 0) proximosPasos += ` Faltan ~${diasRestantes} días.`;

    // ── Folio AP-YYMM-NN ──
    const yy = today.slice(2, 4), mm = today.slice(5, 7);
    const prefix = `AP-${yy}${mm}-`;
    const allDocs = await sr.entities.DocumentoProyecto.list(1000).catch(() => []);
    const n = (allDocs || []).filter(d => String(d.folio || '').startsWith(prefix)).length + 1;
    const folio = `${prefix}${String(n).padStart(2, '0')}`;
    const token = crypto.randomUUID();

    // ── Economía snapshot ──
    const economia = {
      ingreso: contratado,
      extras: extrasTotal,
      costo_materiales: costoMateriales,
      costo_mano_obra: costoManoObra,
      otros_gastos: otrosGastos,
      utilidad,
      margen_pct: margenPct,
      estimado_total: estimadoTotal,
      real_total: realTotal,
      desviacion_pct: desviacionPct,
    };

    // ── Build HTML ──
    const html = buildAdministracionHTML({
      folio, corteFecha: today,
      clientName, projectTitle: project.title || "", responsable,
      avanceFisicoPct, pagadoPct, utilidad,
      diasTranscurridos, diasRestantes, salud,
      alcance, economia, stages, riesgos, equipo,
      proximosPasos,
      generatedByName: acc.name || "BID",
    });

    const fileName = administracionFileName(folio, clientName);

    const doc = await sr.entities.DocumentoProyecto.create({
      project_id, order_id: orderId,
      doc_type: "administracion", folio, token, file_name: fileName,
      client_name: clientName, project_title: project.title || "",
      generated_by_name: acc.name || "BID",
      client_visible: false, // INTERNO — nunca visible al cliente
      corte_fecha: today,
      avance_fisico_pct: avanceFisicoPct, pagado_pct: pagadoPct,
      contratado: ingresoTotal, pagado,
      dias_restantes: diasRestantes,
      stages_snapshot: stages,
      admin_alcance_snapshot: alcance,
      admin_economia_snapshot: economia,
      admin_riesgos_snapshot: riesgos,
      admin_equipo_snapshot: equipo,
      admin_proximos_pasos: proximosPasos,
      admin_utilidad: utilidad,
      admin_margen_pct: margenPct,
      admin_dias_transcurridos: diasTranscurridos,
      admin_salud: salud,
    });

    return Response.json({
      document_id: doc.id, folio, token, html, file_name: fileName,
      doc_type: "administracion",
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});