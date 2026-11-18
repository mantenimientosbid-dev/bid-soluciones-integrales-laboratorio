import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { generarSolicitudesLogic } from '../../shared/solicitudCotizacion.js';

// GENERAR SOLICITUDES DE COTIZACIÓN A PROVEEDORES.
// Una solicitud por proveedor, SOLO con los materiales que ese proveedor vende.
// Disparo manual (force=true) o automático al confirmar un trabajo (respeta monto mínimo).
// Solo admin y arquitecto. El bider no entra.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { project_id, order_id, force } = body || {};
    if (!project_id && !order_id) return Response.json({ error: 'Falta project_id u order_id' }, { status: 400 });

    const result = await generarSolicitudesLogic(base44, {
      project_id, order_id, force: !!force, actor_name: acc.userName || "",
    });
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});