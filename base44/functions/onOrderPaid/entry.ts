import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';
import { sendGmail } from '../../shared/gmailSend.js';
import { APP_BASE_URL } from '../../shared/appUrls.js';

const SHEET_NAME = "Libro Contable BID";
const HEADERS = [
  "ID Orden", "Fecha", "Cliente", "Email", "Servicios",
  "Subtotal", "Descuento", "Total", "Recibido", "Método de Pago",
  "Técnico", "Ciudad", "Tipo", "Categoría", "Notas"
];

async function getOrCreateSheet(accessToken, existingSheetId) {
  if (existingSheetId) {
    const check = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${existingSheetId}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (check.ok) return existingSheetId;
  }
  const res = await fetch("https://sheets.googleapis.com/v4/spreadsheets", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      properties: { title: SHEET_NAME },
      sheets: [{
        properties: { title: "Ingresos" },
        data: [{
          startRow: 0, startColumn: 0,
          rowData: [{ values: HEADERS.map(h => ({
            userEnteredValue: { stringValue: h },
            userEnteredFormat: {
              backgroundColor: { red: 0.118, green: 0.227, blue: 0.541 },
              textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true, fontSize: 11 },
              horizontalAlignment: "CENTER"
            }
          })) }]
        }]
      }]
    }),
  });
  const data = await res.json();
  return data.spreadsheetId;
}

async function appendRow(accessToken, sheetId, row) {
  const values = [[
    row.order_id || "",
    row.order_date || new Date().toISOString().split("T")[0],
    row.client_name || "",
    row.client_email || "",
    row.services || "",
    row.subtotal || 0,
    row.discount || 0,
    row.total || 0,
    row.monto_recibido || 0,
    row.payment_method || "tarjeta",
    row.technician_name || "",
    row.city || "",
    row.type || "Ingreso",
    row.category || "Servicio",
    row.notes || ""
  ]];
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/Ingresos!A:O:append?valueInputOption=USER_ENTERED`,
    { method: "POST", headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ values }) }
  );
  const data = await res.json();
  const range = data.updates?.updatedRange || "";
  const rowMatch = range.match(/:(\d+)$/);
  return rowMatch ? parseInt(rowMatch[1]) : null;
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const payload = await req.json();
    const { event, data: order } = payload;

    if (!order || !order.id) {
      return Response.json({ error: "No order data" }, { status: 400 });
    }

    const sr = base44.asServiceRole;

    // ── Consultar los Pagos confirmados de la orden ──
    // El ledger SOLO registra monto_recibido (dinero real). Un cupón/cortesía
    // (monto_recibido=0) NO suma a ingresos. Una orden de prueba (es_prueba)
    // NO entra al ledger ni genera notificación al admin.
    const pagos = await sr.entities.Pago.filter({ order_id: order.id, estado: "confirmado" }).catch(() => []);
    const esPrueba = !!order.es_prueba || (pagos || []).some(p => p.es_prueba);
    const totalRecibido = (pagos || []).reduce((s, p) => {
      const r = p.monto_recibido != null ? Number(p.monto_recibido) : Number(p.monto) || 0;
      return s + r;
    }, 0);
    const totalCubierto = (pagos || []).reduce((s, p) => s + (Number(p.monto_cubierto) || 0), 0);
    const esCupon = totalCubierto > 0;

    // ── PRUEBA: no ledger, no notificación al admin ──
    if (!esPrueba) {
      // 1. Google Sheets — solo si hubo dinero real recibido
      if (totalRecibido > 0) {
        const { accessToken } = await sr.connectors.getConnection("googlesheets");
        const existingEntries = await sr.entities.LedgerEntry.filter({ sheet_id: { $exists: true } }, "-created_date", 1);
        const existingSheetId = existingEntries?.[0]?.sheet_id || null;
        const sheetId = await getOrCreateSheet(accessToken, existingSheetId);
        const rowNumber = await appendRow(accessToken, sheetId, {
          order_id: order.id,
          order_date: order.service_date || new Date().toISOString().split("T")[0],
          client_name: order.client_name || "",
          client_email: order.client_email || "",
          services: (order.services || []).map(s => s.service_name).join(", "),
          subtotal: order.total_price || 0,
          discount: totalCubierto,
          total: totalRecibido,
          monto_recibido: totalRecibido,
          payment_method: order.payment_method || "tarjeta",
          technician_name: order.technician_name || "",
          city: order.city || "",
          type: "Ingreso",
          category: "Servicio",
          notes: esCupon ? `Cupón cubrió $${totalCubierto}` : ""
        });

        // 2. LedgerEntry — total = monto_recibido (NO el precio de la orden)
        await sr.entities.LedgerEntry.create({
          order_id: order.id,
          order_date: order.service_date || new Date().toISOString().split("T")[0],
          client_name: order.client_name || "",
          client_email: order.client_email || "",
          services: (order.services || []).map(s => s.service_name).join(", "),
          subtotal: order.total_price || 0,
          discount: totalCubierto,
          total: totalRecibido,
          monto_recibido: totalRecibido,
          es_prueba: false,
          payment_method: order.payment_method || "tarjeta",
          technician_name: order.technician_name || "",
          city: order.city || "",
          type: "ingreso",
          category: "Servicio",
          sheet_id: sheetId,
          sheet_row: rowNumber,
        });
      }
      // Si totalRecibido = 0 (cupón/cortesía al 100%): NO se escribe ledger.
      // El Pago queda como registro del cupón, pero no contamina ingresos.

      // 3. Notificación al admin — no para prueba. Mensaje distinto si fue cupón.
      const montoMsg = esCupon && totalRecibido === 0
        ? `cupón cubrió $${totalCubierto?.toLocaleString("es-MX")} (sin cobro real)`
        : `$${totalRecibido?.toLocaleString("es-MX")}${esCupon ? ` + cupón $${totalCubierto?.toLocaleString("es-MX")}` : ""}`;
      await sr.entities.AdminNotification.create({
        title: esCupon ? `🎟️ Servicio con cupón` : `💳 Nuevo pago recibido`,
        message: `${order.client_name || "Cliente"} — ${montoMsg} por ${(order.services || []).map(s => s.service_name).join(", ") || "servicios"}.`,
        type: "payment",
        order_id: order.id,
        amount: totalRecibido,
        client_name: order.client_name || "",
        read: false,
      });
    }

    // 4. Correo de confirmación al CLIENTE (siempre — el cliente sí "contrató").
    try {
      if (order.client_email) {
        const trackingLink = `${APP_BASE_URL}/OrderTracking?id=${order.id}`;
        const serviceNames = (order.services || []).map(s => s.service_name).filter(Boolean).join(", ") || "servicios";
        const pagoTxt = esCupon && totalRecibido === 0
          ? `Tu cupón cubrió el 100% del servicio.`
          : `Recibimos tu pago de <strong>$${totalRecibido?.toLocaleString("es-MX") || "0"} MXN</strong> por <strong>${serviceNames}</strong>.`;
        const subject = `¡Gracias! Tu servicio quedó contratado — ${serviceNames}`;
        const html = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#EAF1F6;font-family:Arial,Helvetica,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EAF1F6;padding:16px 0;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #E5E7EB;">
        <tr><td style="background:#FFCC16;height:4px;line-height:4px;font-size:4px;">&nbsp;</td></tr>
        <tr><td style="background:#013144;padding:24px 20px;">
          <img src="https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png" alt="BID Soluciones Integrales" style="display:block;height:40px;margin-bottom:14px;"/>
          <h1 style="color:#FFCC16;font-size:24px;margin:0;font-weight:800;">¡Gracias, ${order.client_name || "cliente"}!</h1>
        </td></tr>
        <tr><td style="padding:28px 24px;background:#ffffff;">
          <p style="font-size:16px;color:#013144;margin:0 0 14px;font-weight:700;">${pagoTxt}</p>
          <p style="font-size:15px;color:#374151;line-height:1.6;margin:0 0 22px;">Tu servicio quedó contratado. Puedes agendar o ajustar la fecha y hora de tu visita desde el portal.</p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:8px 0 4px;">
            <a href="${trackingLink}" target="_blank" style="display:inline-block;background:#FFCC16;color:#013144;font-size:17px;font-weight:800;text-decoration:none;padding:16px 38px;border-radius:10px;">Agendar mi servicio</a>
          </td></tr></table>
        </td></tr>
        <tr><td style="background:#013144;padding:20px 24px;">
          <p style="font-size:13px;color:#ffffff;margin:0 0 6px;font-weight:700;">BID Soluciones Integrales</p>
          <p style="font-size:12px;color:#CBD5E1;margin:0;line-height:1.7;">Tel/WhatsApp: +52 446 106 7045<br/>Correo: mantenimientosbid@gmail.com</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
        const plainText = [
          `¡Gracias, ${order.client_name || "cliente"}!`,
          esCupon && totalRecibido === 0 ? `Tu cupón cubrió el 100% del servicio.` : `Recibimos tu pago de $${totalRecibido?.toLocaleString("es-MX") || "0"} MXN por ${serviceNames}.`,
          `Tu servicio quedó contratado. Agéndalo o ajusta la fecha desde:`,
          trackingLink,
          ``,
          `-- BID Soluciones Integrales`,
        ].join("\r\n");
        await sendGmail(base44, { to: order.client_email, subject, html, plainText });
      }
    } catch (e) { console.log("[onOrderPaid] client email error:", e?.message || e); /* no bloqueante */ }

    return Response.json({
      success: true,
      es_prueba: esPrueba,
      monto_recibido: totalRecibido,
      monto_cubierto: totalCubierto,
      ledger_written: !esPrueba && totalRecibido > 0,
      admin_notified: !esPrueba,
    });

  } catch (error) {
    console.error("onOrderPaid error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});