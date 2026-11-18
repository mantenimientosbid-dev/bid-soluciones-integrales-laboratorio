import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { generatePostServicio } from '../../shared/postServicio.js';

// FORZAR CIERRE DESDE EL PANEL DE ADMIN.
// El admin puede forzar el cierre en cualquier momento (sin firma del cliente).
// Registra quién lo forzó y cuándo. Genera el documento de cierre con la firma
// del técnico on-site (sin firma remota del cliente).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });
    if (user.role !== "admin") return Response.json({ error: "Solo el admin puede forzar el cierre" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { order_id, reason = "" } = body || {};
    if (!order_id) return Response.json({ error: "Falta order_id" }, { status: 400 });

    const order = await base44.asServiceRole.entities.ServiceOrder.get(order_id).catch(() => null);
    if (!order) return Response.json({ error: "Orden no encontrada" }, { status: 404 });

    // Solo forzar si está en esperando_confirmacion o con_observaciones
    if (order.status !== "esperando_confirmacion" && order.status !== "con_observaciones") {
      return Response.json({ error: "Esta orden no está esperando confirmación" }, { status: 400 });
    }

    const sr = base44.asServiceRole;
    const now = new Date().toISOString();
    const adminName = user.full_name || user.email || "Admin";

    await sr.entities.ServiceOrder.update(order_id, {
      status: "completado",
      force_closed_at: now,
      force_closed_by: adminName,
      force_close_reason: reason || "Cierre forzado por admin",
    });

    // Actualizar WorkProof
    try {
      const wps = await sr.entities.WorkProof.filter({ order_id });
      if (wps?.[0]) await sr.entities.WorkProof.update(wps[0].id, { client_confirmation_status: "forzada" });
    } catch (_) {}

    // Generar documento de cierre (sin firma remota del cliente)
    try {
      await generatePostServicio(base44, {
        order_id,
        generated_by_name: `${adminName} (cierre forzado)`,
      });
    } catch (e) {
      console.log("[forzarCierreAdmin] post-servicio error:", e?.message || e);
    }

    return Response.json({ ok: true, status: "completado", message: "Cierre forzado. El trabajo quedó completado." });
  } catch (error) {
    return Response.json({ error: error.message || "Error al forzar el cierre" }, { status: 500 });
  }
});