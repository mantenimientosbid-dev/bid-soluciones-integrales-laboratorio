import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { buildChecklistHTML, checklistFileName } from '../../shared/documentoHTML.js';

// Genera el CHECKLIST DE SERVICIO — documento ultra escaneable, una página.
// Fam-operativo. SIN IVA (no lleva montos). SIN costos ni pago del técnico.
// Dos modos: "blank" (para imprimir y llenar a mano) o "filled" (registro de lo hecho).
// Toma los puntos REALES: WorkProofChecklistItem de la orden + OpStage del proyecto.
// Aditivo: no modifica los registros originales. SOLO admin o arquitecto.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { project_id, mode } = body || {};
    if (!project_id) return Response.json({ error: "Falta project_id" }, { status: 400 });
    const checklistMode = mode === "blank" ? "blank" : "filled";

    const project = await sr.entities.OpProject.get(project_id).catch(() => null);
    if (!project) return Response.json({ error: "Proyecto no encontrado" }, { status: 404 });

    // Resolver cliente y datos desde la orden ligada si existe.
    let clientName = project.client_name || "Cliente";
    let clientEmail = "";
    let clientPhone = "";
    let serviceAddress = project.address || "";
    let technicianName = "";
    let orderId = project.order_id || "";

    if (orderId) {
      const order = await sr.entities.ServiceOrder.get(orderId).catch(() => null);
      if (order) {
        clientName = order.client_name || clientName;
        clientEmail = order.client_email || "";
        clientPhone = order.client_phone || order.client_whatsapp || "";
        serviceAddress = order.service_address || serviceAddress;
        technicianName = order.technician_name || "";
      }
    }

    // Resolver técnico desde asignaciones si no hay en la orden.
    if (!technicianName) {
      const assignments = await sr.entities.OpAssignment.filter({ project_id }).catch(() => []);
      technicianName = (assignments || []).find((a: any) => a.technician_name)?.technician_name || "";
    }

    // ── Gather checklist items (ADITIVO: solo lectura) ──────────────────
    const items: any[] = [];

    // 1. Etapas del proyecto (OpStage) → sección "Etapas del proyecto"
    const stages = await sr.entities.OpStage.filter({ project_id }, "order_index", 100).catch(() => []);
    for (const s of stages || []) {
      items.push({
        section: "Etapas del proyecto",
        label: s.name || "Etapa",
        done: (s.status || "") === "finalizado",
        answer: s.status || "",
      });
    }

    // 2. Checklist items del WorkProof (si hay orden) → sección "Verificación de servicio"
    let techNote = "";
    if (orderId) {
      const wps = await sr.entities.WorkProof.filter({ order_id: orderId }).catch(() => []);
      const wp = (wps || [])[0];
      if (wp) {
        const clItems = await sr.entities.WorkProofChecklistItem.filter({ work_proof_id: wp.id }).catch(() => []);
        for (const c of clItems || []) {
          const ans = (c.answer || "").toLowerCase().trim();
          items.push({
            section: "Verificación de servicio",
            label: c.question || "",
            done: !!c.completed_at || ans === "sí" || ans === "si" || ans === "sí.",
            answer: c.answer || "",
          });
        }
        if (wp.close_note) techNote = wp.close_note;
      }
    }

    // Context line — una sola línea diciendo de qué trabajo es este checklist.
    const serviceLabel = project.title || project.service_type || "servicio";
    const contextLine = `Checklist de verificación para: ${serviceLabel}.`;

    // Progress real (items cumplidos / total). En modo blank se guarda 0.
    const totalItems = items.length;
    const doneItems = items.filter((i) => i.done).length;
    const progressPct = totalItems ? Math.round((doneItems / totalItems) * 100) : 0;

    // Folio CHK-YYMM-NN
    const today = new Date().toISOString().slice(0, 10);
    const yy = today.slice(2, 4), mm = today.slice(5, 7);
    const prefix = `CHK-${yy}${mm}-`;
    const existing = await sr.entities.DocumentoProyecto.list(1000).catch(() => []);
    const n = (existing || []).filter((d: any) => String(d.folio || '').startsWith(prefix)).length + 1;
    const folio = `${prefix}${String(n).padStart(2, '0')}`;
    const token = crypto.randomUUID();

    const html = buildChecklistHTML({
      folio,
      fecha: today,
      mode: checklistMode,
      clientName,
      projectTitle: project.title || "",
      serviceAddress,
      technicianName,
      contextLine,
      items,
      progressPct: checklistMode === "blank" ? 0 : progressPct,
      technicianNote: checklistMode === "blank" ? "" : techNote,
      generatedByName: acc.name || "BID",
    });

    const fileName = checklistFileName(folio, clientName);

    const doc = await sr.entities.DocumentoProyecto.create({
      project_id,
      order_id: orderId,
      doc_type: "checklist",
      folio,
      token,
      file_name: fileName,
      client_name: clientName,
      client_email: clientEmail,
      client_phone: clientPhone,
      project_title: project.title || "",
      service_address: serviceAddress,
      technician_name: technicianName,
      generated_by_name: acc.name || "BID",
      client_visible: true,
      checklist_mode: checklistMode,
      checklist_items_snapshot: items,
      checklist_progress_pct: checklistMode === "blank" ? 0 : progressPct,
      checklist_context: contextLine,
      notes: checklistMode === "blank" ? "" : techNote,
    });

    return Response.json({
      document_id: doc.id,
      folio,
      token,
      html,
      file_name: fileName,
      doc_type: "checklist",
      checklist_mode: checklistMode,
      items_count: items.length,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});