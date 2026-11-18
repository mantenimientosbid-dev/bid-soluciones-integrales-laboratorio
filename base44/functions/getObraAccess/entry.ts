import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    return Response.json(acc);
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});