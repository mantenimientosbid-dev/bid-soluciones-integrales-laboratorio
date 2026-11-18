import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { buildSolicitudAprobacionHTML } from '../../shared/documentoHTML.js';

// Lectura PÚBLICA de una SolicitudExtra por TOKEN (no requiere auth).
// El token es inadivinable (UUID); cada link muestra SOLO su solicitud.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { token } = body || {};

    if (!token || typeof token !== "string") {
      return Response.json({ error: "Enlace inválido" }, { status: 400 });
    }

    const found = await base44.asServiceRole.entities.SolicitudExtra.filter({ token });
    const sol = found?.[0] || null;
    if (!sol) {
      return Response.json({ error: "Solicitud no encontrada o enlace inválido" }, { status: 404 });
    }

    // Auto-expirar si pasó la fecha límite
    if (sol.status === "pendiente" && sol.fecha_limite) {
      const limite = new Date(sol.fecha_limite + "T23:59:59");
      if (limite < new Date()) {
        try {
          await base44.asServiceRole.entities.SolicitudExtra.update(sol.id, { status: "vencida" });
          sol.status = "vencida";
        } catch (_) {}
      }
    }

    const html = buildSolicitudAprobacionHTML({
      folio: sol.folio,
      fecha: (sol.created_date || "").slice(0, 10),
      fechaLimite: sol.fecha_limite,
      clientName: sol.client_name,
      projectTitle: sol.project_title,
      serviceAddress: sol.service_address,
      hallazgo: sol.hallazgo,
      stages: sol.stages || [],
      materials: sol.materials || [],
      subtotal: sol.subtotal,
      ivaRate: sol.iva_rate,
      iva: sol.iva,
      total: sol.total,
      diasImpacto: sol.dias_impacto,
      status: sol.status,
      authorizedBy: sol.authorized_by,
      authorizedAt: sol.authorized_at,
    });

    return Response.json({
      folio: sol.folio,
      client_name: sol.client_name || "",
      project_title: sol.project_title || "",
      hallazgo: sol.hallazgo || "",
      stages: sol.stages || [],
      materials: sol.materials || [],
      subtotal: sol.subtotal ?? 0,
      iva_rate: sol.iva_rate ?? 0,
      iva: sol.iva ?? 0,
      total: sol.total ?? 0,
      dias_impacto: sol.dias_impacto ?? 0,
      fecha_limite: sol.fecha_limite || "",
      status: sol.status || "pendiente",
      authorized_by: sol.authorized_by || "",
      authorized_at: sol.authorized_at || "",
      rejected_reason: sol.rejected_reason || "",
      html,
      file_name: sol.file_name || `${sol.folio || "solicitud"}.pdf`,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error al cargar la solicitud" }, { status: 500 });
  }
});