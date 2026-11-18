import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { buildConfirmacionServicioHTML } from '../../shared/documentoHTML.js';

// Lectura PÚBLICA de una ConfirmacionServicio por TOKEN (no requiere auth).
// El token es inadivinable (UUID); cada link muestra SOLO su confirmación.
// Regenera el HTML bajo demanda desde los datos guardados (estrategia liviana).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { token } = body || {};

    if (!token || typeof token !== "string") {
      return Response.json({ error: "Enlace inválido" }, { status: 400 });
    }

    const found = await base44.asServiceRole.entities.ConfirmacionServicio.filter({ token });
    const conf = found?.[0] || null;
    if (!conf) {
      return Response.json({ error: "Confirmación no encontrada o enlace inválido" }, { status: 404 });
    }

    const html = buildConfirmacionServicioHTML({
      folio: conf.folio,
      fecha: (conf.created_date || "").slice(0, 10),
      clientName: conf.client_name,
      serviceName: conf.service_name,
      serviceDate: conf.service_date,
      serviceTime: conf.service_time,
      serviceAddress: conf.service_address,
      technicianName: conf.technician_name,
      amount: conf.amount,
      ivaRate: conf.iva_rate,
      ivaAmount: conf.iva_amount,
      total: conf.total,
      currentStage: conf.current_stage ?? 1,
    });

    return Response.json({
      folio: conf.folio,
      client_name: conf.client_name || "",
      service_name: conf.service_name || "",
      service_date: conf.service_date || "",
      service_time: conf.service_time || "",
      service_address: conf.service_address || "",
      technician_name: conf.technician_name || "",
      amount: conf.amount ?? 0,
      iva_rate: conf.iva_rate ?? 0,
      iva_amount: conf.iva_amount ?? 0,
      total: conf.total ?? 0,
      status: conf.status || "activa",
      current_stage: conf.current_stage ?? 1,
      reschedule_count: conf.reschedule_count ?? 0,
      token: conf.token,
      html,
      file_name: `${conf.folio || "confirmacion"}.pdf`,
      doc_type: "confirmacion_servicio",
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error al cargar la confirmación" }, { status: 500 });
  }
});