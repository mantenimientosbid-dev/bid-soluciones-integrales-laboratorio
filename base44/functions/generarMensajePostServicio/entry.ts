import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { generatePostServicio } from '../../shared/postServicio.js';

// Generación MANUAL del Mensaje Post-Servicio (admin/arquitecto).
// Recibe order_id o project_id (con orden ligada) y delega en el módulo compartido.
// La generación AUTOMÁTICA ocurre dentro de syncWorkProofToOrder al completar el servicio.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { order_id, project_id = "" } = body || {};

    // Si no hay order_id pero sí project_id, resolver la orden ligada al proyecto
    let resolvedOrderId = order_id;
    if (!resolvedOrderId && project_id) {
      const proj = await base44.asServiceRole.entities.OpProject.get(project_id).catch(() => null);
      resolvedOrderId = proj?.order_id || "";
    }

    if (!resolvedOrderId) {
      return Response.json({ error: "Falta order_id o project_id con orden ligada" }, { status: 400 });
    }

    const result = await generatePostServicio(base44, {
      order_id: resolvedOrderId,
      project_id,
      generated_by_name: acc.name || "BID",
    });

    if (result?.error) return Response.json({ error: result.error }, { status: 400 });
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});