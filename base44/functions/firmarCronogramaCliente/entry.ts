import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { buildCronogramaHTML } from '../../shared/documentoHTML.js';
import { sendGmail } from '../../shared/gmailSend.js';
import { APP_BASE_URL } from '../../shared/appUrls.js';

const ADMIN_EMAIL = "mantenimientosbid@gmail.com";

// El CLIENTE firma el cronograma de conformidad (acceso público por token).
// Pasa a estado "vigente" con AMBAS firmas visibles. Aplica las fechas
// firmadas a las etapas del proyecto (OpStage) como fechas planeadas.
// Notifica al admin y al arquitecto. Idempotente: si ya vigente, no duplica.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const sr = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const { token, signature_url, signed_by } = body || {};

    if (!token) return Response.json({ error: "token requerido" }, { status: 400 });
    if (!signature_url) return Response.json({ error: "Firma requerida" }, { status: 400 });
    if (!signed_by || !String(signed_by).trim()) return Response.json({ error: "Nombre requerido" }, { status: 400 });

    const found = await sr.entities.DocumentoProyecto.filter({ token });
    const doc = found?.[0] || null;
    if (!doc) return Response.json({ error: "Cronograma no encontrado" }, { status: 404 });
    if (doc.doc_type !== "cronograma") return Response.json({ error: "No es un cronograma" }, { status: 400 });

    // Idempotente
    if (doc.cronograma_status === "vigente") {
      return Response.json({ ok: true, already_signed: true, folio: doc.folio });
    }
    if (doc.cronograma_status === "borrador") {
      return Response.json({ error: "El cronograma aún no ha sido firmado por BID" }, { status: 400 });
    }
    if (doc.cronograma_status === "reemplazado") {
      return Response.json({ error: "Este cronograma fue reemplazado por una versión más reciente" }, { status: 400 });
    }

    // Sesión opcional
    let loggedUser = null;
    try { loggedUser = await base44.auth.me(); } catch (_) { loggedUser = null; }

    const now = new Date().toISOString();
    const stages = doc.stages_snapshot || [];

    // Actualizar documento
    await sr.entities.DocumentoProyecto.update(doc.id, {
      cronograma_status: "vigente",
      client_signed_at: now,
      client_signed_by: String(signed_by).trim(),
      client_signature_url: signature_url,
      client_signed_by_user_id: loggedUser?.id || null,
    });

    // Aplicar fechas firmadas a las etapas del proyecto (OpStage)
    if (doc.project_id) {
      try {
        const opStages = await sr.entities.OpStage.filter({ project_id: doc.project_id }, "order_index", 200).catch(() => []);
        if (opStages && opStages.length) {
          // Emparezar por orden: las etapas del cronograma con las OpStage
          const updates = [];
          const minLen = Math.min(opStages.length, stages.length);
          for (let i = 0; i < minLen; i++) {
            const s = stages[i];
            if (s.start_date && s.end_date) {
              updates.push(sr.entities.OpStage.update(opStages[i].id, {
                start_date: s.start_date,
                end_date: s.end_date,
              }));
            }
          }
          await Promise.all(updates);
        }
      } catch (e) { console.log("[firmarCronogramaCliente] apply stages error:", e?.message || e); }

      // Actualizar fechas del proyecto
      try {
        const endDate = stages.length ? stages[stages.length - 1].end_date : "";
        const startDate = stages.length ? stages[0].start_date : "";
        if (startDate && endDate) {
          await sr.entities.OpProject.update(doc.project_id, { start_date: startDate, end_date: endDate });
        }
      } catch (_) {}
    }

    // Notificar admin + arquitecto
    await notifyTeamVigente(base44, { folio: doc.folio, clientName: doc.client_name, signedBy: String(signed_by).trim(), now });

    return Response.json({
      ok: true, folio: doc.folio, cronograma_status: "vigente", client_signed_at: now,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});

async function notifyTeamVigente(base44, { folio, clientName, signedBy, now }) {
  const sr = base44.asServiceRole;
  let settings = null;
  try { settings = (await sr.entities.OpSettings.list().catch(() => []))[0] || null; } catch (_) {}
  const cfgAdmin = settings?.notify_admin_email && String(settings.notify_admin_email).trim();
  const cfgArq = settings?.notify_arquitecto_email && String(settings.notify_arquitecto_email).trim();
  const adminEmail = cfgAdmin || ADMIN_EMAIL;
  const arqEmail = cfgArq && cfgArq !== adminEmail ? cfgArq : "";

  const subject = `✅ Cronograma firmado por el cliente — ${clientName}`;
  const emailHTML = `
    <h2 style="color:#013144">Cronograma firmado por el cliente</h2>
    <p><strong>Folio:</strong> ${folio}</p>
    <p><strong>Cliente:</strong> ${clientName}</p>
    <p><strong>Firmado por:</strong> ${signedBy} · ${new Date(now).toLocaleString("es-MX")}</p>
    <p>El cronograma quedó vigente con ambas firmas. Las fechas se aplicaron a las etapas del proyecto.</p>
  `;
  const plainText = [
    `Cronograma firmado por el cliente`,
    `Folio: ${folio}`,
    `Cliente: ${clientName}`,
    `Firmado por: ${signedBy}`,
    ``,
    `-- BID Soluciones Integrales`,
  ].join("\r\n");

  try {
    await sendGmail(base44, { to: adminEmail, subject, html: emailHTML, plainText });
    if (arqEmail) await sendGmail(base44, { to: arqEmail, subject, html: emailHTML, plainText });
  } catch (e) { console.log("[firmarCronogramaCliente] notify error:", e?.message || e); }

  try {
    await sr.entities.AdminNotification.create({
      title: `✅ Cronograma vigente — ${clientName}`,
      message: `${clientName} firmó el cronograma ${folio}. Fechas aplicadas a las etapas del proyecto.`,
      type: "new_order",
      client_name: clientName,
      read: false,
    });
  } catch (_) {}
}