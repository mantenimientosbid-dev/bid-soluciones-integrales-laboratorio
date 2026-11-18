// ============================================================================
// PLANTILLAS DE CORREO BID — Diseño unificado con el Design System
// ----------------------------------------------------------------------------
// CSS INLINE; layout con TABLAS; ancho máximo 600px; UNA sola columna.
// Logo BID como PNG (no SVG: Outlook no lo renderiza).
// Colores: navy #013144 estructura, amarillo #FFCC16 solo como botón principal.
// Reusa APP_BASE_URL para que TODOS los links apunten al dominio de producción.
// ============================================================================

import { APP_BASE_URL } from './appUrls.js';
import { BID_CONTACT } from './bidDesignSystem.js';

const LOGO_BLANCO = "https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png";
const NAVY = "#013144";
const GOLD = "#FFCC16";

const fmtMXN = (n) => "$" + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 });

function formatDateMX(dateStr) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-");
  const months = ["enero","febrero","marzo","abril","mayo","junio",
    "julio","agosto","septiembre","octubre","noviembre","diciembre"];
  return `${parseInt(d)} de ${months[parseInt(m) - 1]} de ${y}`;
}

// Shell común: header navy + logo, body, footer navy con datos de BID.
function emailShell({ headerLabel, bodyHtml, ctaLink, ctaLabel, secondaryText }) {
  const ctaBlock = ctaLink && ctaLabel
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:20px 0 8px 0;">
        <tr><td align="center">
          <a href="${ctaLink}" style="display:inline-block;background:${GOLD};color:${NAVY};font-size:16px;font-weight:bold;text-decoration:none;padding:14px 36px;border-radius:10px;font-family:Arial,Helvetica,sans-serif;">${ctaLabel}</a>
        </td></tr>
      </table>`
    : "";

  const secondaryBlock = secondaryText
    ? `<p style="font-size:13px;color:#666;text-align:center;margin:8px 0 0 0;font-family:Arial,Helvetica,sans-serif;">${secondaryText}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#EAF1F6;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EAF1F6;">
<tr><td align="center" style="padding:16px 10px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;">

  <tr><td style="background:${GOLD};line-height:0;font-size:0;height:4px;">&nbsp;</td></tr>

  <tr><td style="background:${NAVY};padding:18px 20px;">
    <img src="${LOGO_BLANCO}" alt="BID Soluciones Integrales" style="display:block;height:40px;margin-bottom:8px;max-width:100%;" />
    <span style="color:#ffffff;font-size:18px;font-weight:bold;letter-spacing:1px;">${headerLabel}</span>
  </td></tr>

  <tr><td style="padding:24px 20px;">
    ${bodyHtml}
    ${ctaBlock}
    ${secondaryBlock}
  </td></tr>

  <tr><td style="background:${NAVY};padding:14px 20px;">
    <p style="font-size:13px;letter-spacing:2px;font-weight:bold;color:${GOLD};margin:0;">${BID_CONTACT.slogan}</p>
    <p style="font-size:12px;color:#ffffff;margin:6px 0 0 0;">${BID_CONTACT.phone} · ${BID_CONTACT.email}</p>
    <p style="font-size:12px;color:#ffffff;margin:2px 0 0 0;">${BID_CONTACT.web} · ${BID_CONTACT.city}</p>
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;
}

// ── 1) CORREO COMERCIAL — SEGUIMIENTO DE COTIZACIÓN ──────────────────────────
export function buildSeguimientoCotizacionEmail({ clientName, folio, serviceLabel, total, link }) {
  const bodyHtml = `
    <p style="font-size:18px;font-weight:bold;color:${NAVY};margin:0 0 4px 0;">Hola ${clientName || "cliente"},</p>
    <p style="font-size:14px;color:#444;line-height:1.6;margin:0 0 16px 0;">
      ¿Tienes dudas sobre tu cotización? Estamos para ayudarte a tomar la mejor decisión para tu hogar.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin:0 0 16px 0;">
      <tr><td style="background:#f6f8f9;padding:12px 14px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="font-size:13px;color:#6A7B83;padding:3px 0;">Folio</td><td align="right" style="font-size:14px;font-weight:bold;color:${NAVY};padding:3px 0;">${folio || ""}</td></tr>
          <tr><td style="font-size:13px;color:#6A7B83;padding:3px 0;">Servicio</td><td align="right" style="font-size:14px;color:#333;padding:3px 0;">${serviceLabel || ""}</td></tr>
          <tr><td style="font-size:13px;color:#6A7B83;padding:3px 0;">Total</td><td align="right" style="font-size:16px;font-weight:bold;color:${NAVY};padding:3px 0;">${fmtMXN(total)} MXN</td></tr>
        </table>
      </td></tr>
    </table>
    <p style="font-size:14px;color:#444;line-height:1.6;margin:0 0 8px 0;">
      En BID trabajamos con <strong style="color:${NAVY};">evidencia digital del servicio</strong> — fotos antes y después, firma de conformidad y seguimiento en tiempo real. Tu inversión está protegida.
    </p>`;

  return {
    html: emailShell({
      headerLabel: "Tu cotización está lista",
      bodyHtml,
      ctaLink: link,
      ctaLabel: "Ver mi cotización",
      secondaryText: '¿Dudas? Escríbenos a ' + BID_CONTACT.email,
    }),
    subject: `¿Vimos tu cotización? — ${folio || "BID"}`,
    plainText: [
      `Hola ${clientName || "cliente"},`,
      ``,
      `¿Tienes dudas sobre tu cotización? Estamos para ayudarte.`,
      ``,
      `Folio: ${folio || ""}`,
      `Servicio: ${serviceLabel || ""}`,
      `Total: ${fmtMXN(total)} MXN`,
      ``,
      `En BID trabajamos con evidencia digital del servicio — fotos antes y después, firma de conformidad y seguimiento en tiempo real.`,
      ``,
      `Revisa tu cotización aquí:`,
      link || "(enlace no disponible)",
      ``,
      `--`,
      `BID Soluciones Integrales`,
      `${BID_CONTACT.phone} · ${BID_CONTACT.email}`,
      `${BID_CONTACT.web} · ${BID_CONTACT.city}`,
    ].join("\r\n"),
  };
}

// ── 2) CORREO OPERATIVO — AVISO DE VISITA (en camino / ya llegó) ────────────
export function buildAvisoVisitaEmail({ clientName, technicianName, eventType, serviceNames, serviceAddress, serviceDate, serviceTime, trackingLink }) {
  const isEnCamino = eventType === "en_camino";
  const headline = isEnCamino ? "va en camino" : "ya llegó";
  const icon = isEnCamino ? "🚐" : "✅";

  const bodyHtml = `
    <p style="font-size:18px;font-weight:bold;color:${NAVY};margin:0 0 12px 0;">${icon} Tu técnico ${technicianName || "de BID"} ${headline}</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFF6D6;border:1px solid ${GOLD};border-radius:8px;padding:12px 14px;margin:0 0 16px 0;">
      <tr><td style="font-size:13px;color:#333;padding:2px 0;"><strong style="color:${NAVY};">Servicio:</strong> ${serviceNames || ""}</td></tr>
      <tr><td style="font-size:13px;color:#333;padding:2px 0;"><strong style="color:${NAVY};">Dirección:</strong> ${serviceAddress || ""}</td></tr>
      ${serviceDate ? `<tr><td style="font-size:13px;color:#333;padding:2px 0;"><strong style="color:${NAVY};">Fecha:</strong> ${formatDateMX(serviceDate)}${serviceTime ? " " + serviceTime : ""}</td></tr>` : ""}
    </table>
    <p style="font-size:13px;color:#666;line-height:1.5;margin:0;">
      Sigue el estatus de tu servicio en tiempo real desde tu portal de cliente.
    </p>`;

  return {
    html: emailShell({
      headerLabel: `Tu técnico ${headline}`,
      bodyHtml,
      ctaLink: trackingLink,
      ctaLabel: "Ver mi servicio",
    }),
    subject: `${icon} ${technicianName || "Tu técnico"} de BID ${headline}`,
    plainText: [
      `${icon} Tu técnico ${technicianName || "de BID"} ${headline}.`,
      ``,
      `Servicio: ${serviceNames || ""}`,
      `Dirección: ${serviceAddress || ""}`,
      `Fecha: ${serviceDate ? formatDateMX(serviceDate) : ""} ${serviceTime || ""}`,
      ``,
      `Sigue tu servicio aquí:`,
      trackingLink || "(enlace no disponible)",
      ``,
      `--`,
      `BID Soluciones Integrales`,
      `${BID_CONTACT.phone} · ${BID_CONTACT.email}`,
      `${BID_CONTACT.web} · ${BID_CONTACT.city}`,
    ].join("\r\n"),
  };
}

// ── 3) RECORDATORIO — VIGENCIA POR VENCER ───────────────────────────────────
export function buildVigenciaVencerEmail({ clientName, folio, serviceLabel, total, venceFecha, link }) {
  const bodyHtml = `
    <p style="font-size:18px;font-weight:bold;color:${NAVY};margin:0 0 12px 0;">Hola ${clientName || "cliente"},</p>
    <p style="font-size:14px;color:#444;line-height:1.6;margin:0 0 16px 0;">
      Tu cotización está por vencer. Si quieres aprovechar estos precios, este es un buen momento para aceptarla.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#013144;border-radius:8px;padding:14px 16px;margin:0 0 16px 0;">
      <tr><td align="center" style="font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#9DB3BC;font-weight:600;padding-bottom:4px;">Vence el</td></tr>
      <tr><td align="center" style="font-size:22px;font-weight:800;color:${GOLD};">${formatDateMX(venceFecha)}</td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin:0 0 16px 0;">
      <tr><td style="background:#f6f8f9;padding:12px 14px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="font-size:13px;color:#6A7B83;padding:3px 0;">Folio</td><td align="right" style="font-size:14px;font-weight:bold;color:${NAVY};padding:3px 0;">${folio || ""}</td></tr>
          <tr><td style="font-size:13px;color:#6A7B83;padding:3px 0;">Servicio</td><td align="right" style="font-size:14px;color:#333;padding:3px 0;">${serviceLabel || ""}</td></tr>
          <tr><td style="font-size:13px;color:#6A7B83;padding:3px 0;">Total</td><td align="right" style="font-size:16px;font-weight:bold;color:${NAVY};padding:3px 0;">${fmtMXN(total)} MXN</td></tr>
        </table>
      </td></tr>
    </table>
    <p style="font-size:13px;color:#666;line-height:1.5;margin:0;">
      Si ya venció o necesitas más tiempo, escríbenos y con gusto la revigenciamos sin costo.
    </p>`;

  return {
    html: emailShell({
      headerLabel: "Tu cotización vence pronto",
      bodyHtml,
      ctaLink: link,
      ctaLabel: "Ver y aceptar mi cotización",
      secondaryText: '¿Necesitas más tiempo? Escríbenos a ' + BID_CONTACT.email,
    }),
    subject: `Tu cotización ${folio || ""} vence pronto`,
    plainText: [
      `Hola ${clientName || "cliente"},`,
      ``,
      `Tu cotización vence el ${formatDateMX(venceFecha)}. Si quieres aprovechar estos precios, este es el momento.`,
      ``,
      `Folio: ${folio || ""}`,
      `Servicio: ${serviceLabel || ""}`,
      `Total: ${fmtMXN(total)} MXN`,
      ``,
      `Ver y aceptar:`,
      link || "(enlace no disponible)",
      ``,
      `Si ya venció, escríbenos y la revigenciamos sin costo.`,
      ``,
      `--`,
      `BID Soluciones Integrales`,
      `${BID_CONTACT.phone} · ${BID_CONTACT.email}`,
      `${BID_CONTACT.web} · ${BID_CONTACT.city}`,
    ].join("\r\n"),
  };
}

// ── 4) RECORDATORIO — PAGO PENDIENTE ────────────────────────────────────────
export function buildPagoPendienteEmail({ clientName, folio, concepto, monto, fechaLimite, paymentLink, orderLink }) {
  const bodyHtml = `
    <p style="font-size:18px;font-weight:bold;color:${NAVY};margin:0 0 12px 0;">Hola ${clientName || "cliente"},</p>
    <p style="font-size:14px;color:#444;line-height:1.6;margin:0 0 16px 0;">
      Te recordamos que tienes un pago pendiente correspondiente a tu servicio con BID.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;margin:0 0 16px 0;">
      <tr><td style="background:#f6f8f9;padding:12px 14px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="font-size:13px;color:#6A7B83;padding:3px 0;">Concepto</td><td align="right" style="font-size:14px;font-weight:bold;color:${NAVY};padding:3px 0;">${concepto || "Pago"}</td></tr>
          ${folio ? `<tr><td style="font-size:13px;color:#6A7B83;padding:3px 0;">Folio</td><td align="right" style="font-size:14px;color:#333;padding:3px 0;">${folio}</td></tr>` : ""}
          ${fechaLimite ? `<tr><td style="font-size:13px;color:#6A7B83;padding:3px 0;">Fecha límite</td><td align="right" style="font-size:14px;color:#333;padding:3px 0;">${formatDateMX(fechaLimite)}</td></tr>` : ""}
          <tr><td colspan="2" style="padding:10px 0 0 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#013144;border-radius:8px;">
              <tr><td style="padding:10px 14px;font-size:15px;font-weight:bold;color:#ffffff;">MONTO</td><td align="right" style="padding:10px 14px;font-size:18px;font-weight:bold;color:${GOLD};">${fmtMXN(monto)} MXN</td></tr>
            </table>
          </td></tr>
        </table>
      </td></tr>
    </table>
    <p style="font-size:13px;color:#666;line-height:1.5;margin:0 0 6px 0;"><strong style="color:${NAVY};">Formas de pago:</strong> tarjeta, Apple Pay o Google Pay desde tu portal.</p>
    <p style="font-size:13px;color:#666;line-height:1.5;margin:0;">Si ya realizaste el pago, ignora este mensaje — se actualizará automáticamente.</p>`;

  const ctaLink = paymentLink || orderLink;
  const ctaLabel = paymentLink ? "Pagar ahora" : "Ver mi estado de cuenta";

  return {
    html: emailShell({
      headerLabel: "Recordatorio de pago",
      bodyHtml,
      ctaLink,
      ctaLabel,
      secondaryText: '¿Dudas sobre tu pago? Escríbenos a ' + BID_CONTACT.email,
    }),
    subject: `Recordatorio: pago pendiente ${folio ? "· " + folio : ""}`,
    plainText: [
      `Hola ${clientName || "cliente"},`,
      ``,
      `Te recordamos que tienes un pago pendiente.`,
      ``,
      `Concepto: ${concepto || "Pago"}`,
      `Monto: ${fmtMXN(monto)} MXN`,
      `Folio: ${folio || ""}`,
      `Fecha límite: ${fechaLimite ? formatDateMX(fechaLimite) : ""}`,
      ``,
      `Formas de pago: tarjeta, Apple Pay o Google Pay desde tu portal.`,
      `Paga aquí: ${ctaLink || "(enlace no disponible)"}`,
      ``,
      `Si ya pagaste, ignora este mensaje.`,
      ``,
      `--`,
      `BID Soluciones Integrales`,
      `${BID_CONTACT.phone} · ${BID_CONTACT.email}`,
      `${BID_CONTACT.web} · ${BID_CONTACT.city}`,
    ].join("\r\n"),
  };
}