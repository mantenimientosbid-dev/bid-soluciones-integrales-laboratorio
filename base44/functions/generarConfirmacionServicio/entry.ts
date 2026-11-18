import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { generateConfirmation } from '../../shared/confirmacionServicio.js';

// Generación MANUAL de la Confirmación de Servicio (admin/arquitecto).
// Recibe order_id o project_id y delega en el módulo compartido.
// La generación AUTOMÁTICA ocurre dentro de agendarInicioServicio.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { order_id, project_id = "", lead_id = "" } = body || {};

    if (!order_id && !project_id) {
      return Response.json({ error: "Falta order_id o project_id" }, { status: 400 });
    }

    const result = await generateConfirmation(base44, {
      order_id, project_id, lead_id,
      generated_by_name: acc.name || "BID",
    });

    if (result?.error) return Response.json({ error: result.error }, { status: 400 });
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});