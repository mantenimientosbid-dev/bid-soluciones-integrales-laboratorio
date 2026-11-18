import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { resolveTechOrder } from '../../shared/techOrderAccess.js';
import { accessInfo } from '../../shared/obraAccess.js';

// Devuelve las entradas de la BITÁCORA de un trabajo (orden cronológico).
// - TÉCNICO: solo SUS entradas de la orden, y solo si la orden es suya (fail-closed).
// - ADMIN/ARQUITECTO (obraAccess): TODAS las entradas de la orden, modo solo lectura.
// No expone datos sensibles (la bitácora no contiene precios). Es de AVANCE, no de cierre.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || !user.email) return Response.json({ error: "Autenticación requerida" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { order_id } = body || {};
    if (!order_id) return Response.json({ error: "Falta order_id" }, { status: 400 });

    const sr = base44.asServiceRole;

    // 1) Admin/Arquitecto (obraAccess) ven TODAS las entradas de la orden (solo lectura).
    //    Se revisa primero: un admin con perfil de técnico no debe caer en la ruta de técnico.
    const ai = await accessInfo(base44);
    if (ai.canAccess) {
      const all = await sr.entities.WorkLogEntry.filter({ order_id }, "created_date", 500).catch(() => []);
      return Response.json({ entries: all || [], readOnly: true, viewer: ai.role, viewerName: ai.name });
    }

    // 2) Técnico: solo SUS entradas de la orden, y solo si la orden es suya (fail-closed).
    const techs = await sr.entities.Technician.filter({ email: user.email }).catch(() => []);
    const tech = techs && techs[0];
    if (tech) {
      const access = await resolveTechOrder(base44, tech, order_id);
      if (!access.allowed) return Response.json({ error: access.reason || "No tienes asignado este trabajo" }, { status: 403 });
      const all = await sr.entities.WorkLogEntry.filter({ order_id }, "created_date", 200).catch(() => []);
      const mine = (all || []).filter((e) => e.technician_id === tech.id);
      return Response.json({ entries: mine, readOnly: false });
    }

    return Response.json({ error: "Sin acceso a esta bitácora" }, { status: 403 });
  } catch (error) {
    return Response.json({ error: error.message || "Error al cargar la bitácora" }, { status: 500 });
  }
});