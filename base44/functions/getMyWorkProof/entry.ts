import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

// Devuelve la evidencia YA GUARDADA de una orden (WorkProof + fotos + checklist + firma) para el
// técnico asignado. Las entidades hijas de WorkProof son solo-lectura-admin, así que el técnico no
// puede leerlas desde el frontend; esta función usa service role y valida asignación.
// Sirve para que la pantalla de cierre CUENTE la foto Antes (y firma/checklist) ya guardados y no
// le exija al técnico volver a capturarlos.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { order_id } = body || {};
    if (!order_id) return Response.json({ error: "Falta order_id" }, { status: 400 });

    // Resolver técnico
    let tech = null;
    try {
      const byEmail = await base44.asServiceRole.entities.Technician.filter({ email: user.email });
      tech = byEmail?.[0] || null;
    } catch (_) { /* ignore */ }
    if (!tech && user.id) {
      try {
        const byUser = await base44.asServiceRole.entities.Technician.filter({ user_id: user.id });
        tech = byUser?.[0] || null;
      } catch (_) { /* ignore */ }
    }
    if (!tech) return Response.json({ error: "No tienes un perfil de técnico registrado" }, { status: 403 });

    // Validar asignación
    let order = null;
    try { order = await base44.asServiceRole.entities.ServiceOrder.get(order_id); } catch (_) { order = null; }
    if (!order) return Response.json({ error: "Orden no encontrada" }, { status: 404 });
    const assigned =
      (!!order.technician_id && order.technician_id === tech.id) ||
      (!order.technician_id && !!order.technician_name && order.technician_name === tech.name);
    if (!assigned) return Response.json({ error: "No eres el técnico asignado a esta orden" }, { status: 403 });

    // Buscar WorkProof de la orden
    const proofs = await base44.asServiceRole.entities.WorkProof.filter({ order_id });
    if (!proofs || proofs.length === 0) {
      return Response.json({ hasProof: false, workProofId: null, photos: [], checklist: [], hasSignature: false, signatureName: null });
    }
    const wp = proofs[0];

    // Fotos (por tipo)
    const photos = await base44.asServiceRole.entities.WorkProofPhoto.filter({ work_proof_id: wp.id });
    const photoSummary = (photos || []).map(p => ({ id: p.id, type: p.type, url: p.url, captured_at: p.captured_at }));

    // Checklist
    const checklistItems = await base44.asServiceRole.entities.WorkProofChecklistItem.filter({ work_proof_id: wp.id });
    const checklistSummary = (checklistItems || []).map(c => ({
      id: c.id, question: c.question, answer: c.answer, comment: c.comment || "",
      required: !!c.required, completed_at: c.completed_at,
    }));

    // Firma
    const signatures = await base44.asServiceRole.entities.WorkProofSignature.filter({ work_proof_id: wp.id });
    const sig = signatures?.[0] || null;

    return Response.json({
      hasProof: true,
      workProofId: wp.id,
      workProofStatus: wp.status,
      photos: photoSummary,
      checklist: checklistSummary,
      hasSignature: !!sig,
      signatureUrl: sig?.signature_image_url || null,
      signatureName: sig?.name || null,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error al obtener evidencia" }, { status: 500 });
  }
});