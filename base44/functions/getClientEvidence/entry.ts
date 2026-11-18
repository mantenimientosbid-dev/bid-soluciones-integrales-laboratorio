import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const orderId = body.order_id;
    if (!orderId) return Response.json({ error: 'order_id requerido' }, { status: 400 });

    // Verificar que la orden pertenece al usuario
    const order = await base44.asServiceRole.entities.ServiceOrder.get(orderId);
    if (!order) return Response.json({ error: 'Orden no encontrada' }, { status: 404 });
    if (order.client_email !== user.email) {
      const techs = await base44.asServiceRole.entities.Technician.filter({ email: user.email });
      if (!techs.length || techs[0].id !== order.technician_id) {
        return Response.json({ error: 'No autorizado' }, { status: 403 });
      }
    }

    // Cargar evidencia del WorkProof
    const sr = base44.asServiceRole;
    const workProofs = await sr.entities.WorkProof.filter({ order_id: orderId });
    const workProof = workProofs[0] || null;

    if (!workProof) {
      return Response.json({ order, workProof: null, photos: [], checklist: [], signature: null });
    }

    const wpId = workProof.id;
    const [photos, checklist, signatures] = await Promise.all([
      sr.entities.WorkProofPhoto.filter({ work_proof_id: wpId }),
      sr.entities.WorkProofChecklistItem.filter({ work_proof_id: wpId }),
      sr.entities.WorkProofSignature.filter({ work_proof_id: wpId }),
    ]);

    return Response.json({
      order,
      workProof,
      photos,
      checklist,
      signature: signatures[0] || null,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});