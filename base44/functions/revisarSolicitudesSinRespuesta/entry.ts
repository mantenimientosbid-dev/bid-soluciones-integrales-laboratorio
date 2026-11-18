import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// Revisa solicitudes de cotización enviadas que llevan >=48h sin respuesta.
// Las marca como "sin_respuesta" y avisa al admin (AdminNotification) para que
// reenvíe o llame al proveedor. Idempotente (alerta_48h evita repetir el aviso).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const sr = base44.asServiceRole;

    const all = await sr.entities.SolicitudCotizacionProveedor.list(500).catch(() => []);
    const now = Date.now();
    const alertadas = [];
    for (const s of (all || [])) {
      if (s.status !== "enviada" || !s.sent_at || s.alerta_48h) continue;
      const sent = new Date(s.sent_at).getTime();
      if (isNaN(sent)) continue;
      const horas = (now - sent) / 3600000;
      if (horas >= 48) {
        await sr.entities.SolicitudCotizacionProveedor.update(s.id, { status: "sin_respuesta", alerta_48h: true }).catch(() => {});
        await sr.entities.AdminNotification.create({
          title: `⏰ Proveedor sin respuesta – ${s.supplier_name}`,
          message: `La solicitud ${s.folio} lleva ${Math.round(horas)}h sin respuesta. Considera reenviar o llamar al proveedor.`,
          type: "alert",
          read: false,
          client_name: s.supplier_name,
        }).catch(() => {});
        alertadas.push(s.folio);
      }
    }
    return Response.json({ ok: true, alertadas, count: alertadas.length });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});