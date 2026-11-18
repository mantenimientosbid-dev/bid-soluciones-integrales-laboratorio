// Envío de correo vía la integración Gmail conectada (cuenta compartida).
// MIME multipart/alternative (texto + HTML) para mejor entregabilidad.
// Reutilizada por avisos internos (cotización aceptada, etc.) y por enviarCotizacionEmail.

// RFC 2047: los headers MIME deben ser ASCII. Si el asunto o el nombre del
// remitente tienen acentos/ñ/em-dash, se codifican como =?UTF-8?B?<base64>?=
// para que Gmail/Outlook los decodifiquen correctamente (sin caracteres raros).
function encodeHeader(str) {
  if (!str) return str;
  if (/^[\x00-\x7F]*$/.test(str)) return str;
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return `=?UTF-8?B?${btoa(bin)}?=`;
}

export async function sendGmail(base44, { to, subject, html, plainText, fromName = "BID Soluciones Integrales", replyTo = "mantenimientosbid@gmail.com" }) {
  if (!to) throw new Error("Destinatario requerido");

  const boundary = `=-=BID_${Date.now()}_=-=`;
  const mimeHeaders = [
    `From: ${encodeHeader(fromName)} <me>`,
    `To: ${to}`,
    `Reply-To: ${replyTo}`,
    `Subject: ${encodeHeader(subject)}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    `List-Unsubscribe: <mailto:${replyTo}?subject=Desuscribir>`,
    `List-Unsubscribe-Post: List-Unsubscribe=One-Click`,
  ].join("\r\n");

  const textPart = plainText || stripHTML(html);

  const mime = mimeHeaders + "\r\n\r\n" +
    `--${boundary}\r\n` +
    `Content-Type: text/plain; charset=UTF-8\r\n` +
    `Content-Transfer-Encoding: 8bit\r\n\r\n` +
    textPart + "\r\n\r\n" +
    `--${boundary}\r\n` +
    `Content-Type: text/html; charset=UTF-8\r\n` +
    `Content-Transfer-Encoding: 8bit\r\n\r\n` +
    (html || "") + "\r\n" +
    `--${boundary}--`;

  const bytes = new TextEncoder().encode(mime);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  const raw = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const { accessToken } = await base44.asServiceRole.connectors.getConnection('gmail');

  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ raw }),
  });

  const rawBody = await res.text();
  if (!res.ok) {
    throw new Error(`Gmail ${res.status}: ${rawBody}`);
  }
  try { return JSON.parse(rawBody); } catch (_) { return {}; }
}

function stripHTML(html) {
  return (html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}