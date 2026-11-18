import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';

// Devuelve las ETAPAS (OpStage) del proyecto (OpProject) ligado a la orden del cliente,
// para que vea su cronograma/avance en vivo en el portal del cliente.
// DOBLE CIEGO: NO expone costos, pago del técnico ni margen — solo nombre, fechas,
// estado y progreso de cada etapa. Solo el cliente DUEÑO de la orden
// (client_email === user.email) recibe SUS etapas. Reusa OpStage/OpProject existentes.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { order_id } = body || {};
    if (!order_id) return Response.json({ error: "Falta order_id" }, { status: 400 });

    let user = null;
    try { user = await base44.auth.me(); } catch (_) { user = null; }
    if (!user || !user.email) {
      return Response.json({ error: "Autenticación requerida" }, { status: 401 });
    }

    const sr = base44.asServiceRole;
    const norm = (s) => (s || "").trim().toLowerCase();

    // 1) Orden: validar propiedad (solo el cliente dueño). Service-role + check manual.
    const order = await sr.entities.ServiceOrder.get(order_id).catch(() => null);
    if (!order) return Response.json({ error: "Orden no encontrada" }, { status: 404 });
    if (!order.client_email || norm(order.client_email) !== norm(user.email)) {
      return Response.json({ error: "Esta orden no pertenece a tu cuenta" }, { status: 403 });
    }

    // 2) Resolver el OpProject ligado a la orden. order_id puede apuntar directo a la
    //    ServiceOrder o al PipelineLead (flujo pipeline -> agendado). Probamos ambas rutas.
    let project = null;
    const direct = await sr.entities.OpProject.filter({ order_id }).catch(() => []);
    project = (direct && direct[0]) || null;
    if (!project) {
      const leads = await sr.entities.PipelineLead.filter({ linked_order_id: order_id }).catch(() => []);
      const lead = leads && leads[0];
      if (lead) {
        const byLead = await sr.entities.OpProject.filter({ order_id: lead.id }).catch(() => []);
        project = (byLead && byLead[0]) || null;
      }
    }

    if (!project) {
      return Response.json({
        has_project: false,
        project_title: "",
        progress_pct: 0,
        total: 0,
        hechas: 0,
        current_stage_name: "",
        next_stage_name: "",
        stages: [],
        summary: "Aún no se ha creado el cronograma de tu proyecto. Cuando tu asesor defina las etapas, las verás aquí.",
      });
    }

    // 3) Etapas del proyecto (OpStage), ordenadas por order_index. Sanitizadas (doble ciego).
    const rawStages = await sr.entities.OpStage.filter({ project_id: project.id }, "order_index", 200).catch(() => []);
    const stages = (rawStages || [])
      .slice()
      .sort((a, b) => (a.order_index || 0) - (b.order_index || 0))
      .map((s) => {
        const done = s.status === "finalizado" || !!s.completed_at;
        const inProgress = !done && (Number(s.progress) > 0);
        const client_status = done ? "hecha" : inProgress ? "en_progreso" : "pendiente";
        return {
          name: s.name || "Etapa",
          order_index: s.order_index || 0,
          start_date: s.start_date || "",
          end_date: s.end_date || "",
          progress: Math.max(0, Math.min(100, Math.round(Number(s.progress) || 0))),
          completed_at: s.completed_at || "",
          adelantada: !!s.adelantada,
          client_status,
        };
      });

    const total = stages.length;
    const hechas = stages.filter((s) => s.client_status === "hecha").length;
    const progress_pct = total ? Math.round((hechas / total) * 100) : 0;
    const currentIdx = stages.findIndex((s) => s.client_status !== "hecha");
    const current_stage_name = currentIdx >= 0 ? stages[currentIdx].name : "";
    const next_stage_name = currentIdx >= 0 && currentIdx + 1 < total ? stages[currentIdx + 1].name : "";

    let summary;
    if (total === 0) {
      summary = "Aún no se han definido las etapas de tu proyecto. Tu asesor las agregará pronto.";
    } else if (hechas === total) {
      summary = `¡Tu proyecto está completo! Las ${total} etapas terminaron.`;
    } else if (current_stage_name) {
      summary = `${hechas} de ${total} etapas completadas. Etapa actual: ${current_stage_name}${next_stage_name ? `. Siguiente: ${next_stage_name}` : ""}.`;
    } else {
      summary = `${hechas} de ${total} etapas completadas.`;
    }

    return Response.json({
      has_project: true,
      project_title: project.title || "",
      progress_pct,
      total,
      hechas,
      current_stage_name,
      next_stage_name,
      stages,
      summary,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error al cargar el cronograma" }, { status: 500 });
  }
});