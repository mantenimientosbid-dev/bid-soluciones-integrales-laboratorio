import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const { order_id } = await req.json();
    if (!order_id) return Response.json({ error: 'order_id required' }, { status: 400 });

    const proofs = await base44.asServiceRole.entities.WorkProof.filter({ order_id });
    const hasProof = proofs.some(p => p.status === 'Completed');

    return Response.json({ allowed: hasProof, has_proof: hasProof });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});