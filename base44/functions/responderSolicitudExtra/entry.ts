import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { sendGmail } from '../../shared/gmailSend.js';
import { APP_BASE_URL } from '../../shared/appUrls.js';

const ADMIN_EMAIL = "mantenimientosbid@gmail.com";

// Respuesta PÚBLICA del cliente a una SolicitudExtra por TOKEN.
// action: "authorize" | "reject"
// authorize: requiere accepted_by (nombre) + signature_url (firma).
// reject: motivo opcional.
//
// Al AUTORIZAR:
//  - Crea etapas (OpStage) y materiales (OpMaterial) del extra en el proyecto.
//  - Suma el total del extra al revenue del proyecto (OpProject.revenue).
//  - Notifica al admin y arquitecto.
//
// Al RECHAZAR:
//  - Marca como rechazada y notifica. No toca el proyecto.
//
// Idempotente: si ya respondida, devuelve sin duplicar.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { token, action, accepted_by, signature_url, rejected_reason } = body || {};

    if (!token || typeof token !== "string") {
      return Response.json({ error: "token requerido" }, { status: 400 });
    }

    const found = await base44.asServiceRole.entities.SolicitudExtra.filter({ token });
    const sol = found?.[0] || null;
    if (!sol) {
      return Response.json({ error: "Solicitud no encontrada" }, { status: 404 });
    }

    // Idempotente: ya respondida
    if (sol.status === "autorizada") {
      return Response.json({ ok: true, already_responded: true, status: "autorizada", folio: sol.folio });
    }
    if (sol.status === "rechazada") {
      return Response.json({ ok: true, already_responded: true, status: "rechazada", folio: sol.folio });
    }
    if (sol.status === "vencida") {
      return Response.json({ error: "Esta solicitud ha vencido" }, { status: 400 });
    }

    // Verificar fecha límite
    if (sol.fecha_limite) {
      const limite = new Date(sol.fecha_limite + "T23:59:59");
      if (limite < new Date()) {
        try { await base44.asServiceRole.entities.SolicitudExtra.update(sol.id, { status: "vencida" }); } catch (_) {}
        return Response.json({ error: "Esta solicitud ha vencido" }, { status: 400 });
      }
    }

    const sr = base44.asServiceRole;
    const now = new Date().toISOString();

    // Sesión opcional (ligar a cuenta si está logueado)
    let loggedUser = null;
    try { loggedUser = await base44.auth.me(); } catch (_) { loggedUser = null; }

    if (action === "authorize") {
      if (!accepted_by || !String(accepted_by).trim()) {
        return Response.json({ error: "Nombre del cliente requerido" }, { status: 400 });
      }
      if (!signature_url || typeof signature_url !== "string") {
        return Response.json({ error: "Firma requerida" }, { status: 400 });
      }

      // ── Actualizar solicitud ──
      await sr.entities.SolicitudExtra.update(sol.id, {
        status: "autorizada",
        authorized_at: now,
        authorized_by: String(accepted_by).trim(),
        authorized_signature_url: signature_url,
        authorized_by_user_id: loggedUser?.id || null,
      });

      // ── Sumar al proyecto: etapas + materiales + revenue ──
      if (!sol.applied_to_project && sol.project_id) {
        try {
          // Crear etapas
          const stages = sol.stages || [];
          if (stages.length) {
            // Obtener el order_index máximo actual
            const existingStages = await sr.entities.OpStage.filter({ project_id: sol.project_id }, "order_index", 200).catch(() => []);
            const maxIdx = Math.max(-1, ...(existingStages || []).map(s => Number(s.order_index) || 0));
            const newStages = stages.map((s, i) => ({
              project_id: sol.project_id,
              name: s.title || s.name || "Etapa extra",
              order_index: maxIdx + 1 + i,
              duration_days: Number(s.duration_days) || undefined,
              status: "programado",
              priority: "media",
              notes: `Origen: solicitud extra ${sol.folio}`,
            }));
            if (newStages.length) await sr.entities.OpStage.bulkCreate(newStages);
          }

          // Crear materiales
          const materials = sol.materials || [];
          if (materials.length) {
            const newMats = materials.map(m => ({
              project_id: sol.project_id,
              material: m.name || "Material extra",
              quantity: Number(m.quantity) || 0,
              unit: m.unit || "",
              cost_estimated: Number(m.cost) || 0,
              status: "por_pedir",
              notes: `Origen: solicitud extra ${sol.folio}`,
            }));
            if (newMats.length) await sr.entities.OpMaterial.bulkCreate(newMats);
          }

          // Sumar al revenue del proyecto
          const project = await sr.entities.OpProject.get(sol.project_id).catch(() => null);
          if (project) {
            const newRevenue = Number(project.revenue || 0) + Number(sol.total || 0);
            await sr.entities.OpProject.update(sol.project_id, { revenue: newRevenue });
          }

          await sr.entities.SolicitudExtra.update(sol.id, { applied_to_project: true });
        } catch (e) {
          console.log("[responderSolicitudExtra] apply to project error:", e?.message || e);
        }
      }

      // ── Notificar admin + arquitecto ──
      await notifyTeam(base44, sol, "autorizada", String(accepted_by).trim(), now);

      return Response.json({
        ok: true, status: "autorizada", folio: sol.folio, authorized_at: now,
      });

    } else if (action === "reject") {
      await sr.entities.SolicitudExtra.update(sol.id, {
        status: "rechazada",
        rejected_at: now,
        rejected_reason: rejected_reason || "",
        rejected_by: loggedUser?.id || "",
      });

      // ── Notificar admin + arquitecto ──
      await notifyTeam(base44, sol, "rechazada", "", now, rejected_reason || "");

      return Response.json({
        ok: true, status: "rechazada", folio: sol.folio,
      });

    } else {
      return Response.json({ error: "Acción inválida. Use 'authorize' o 'reject'." }, { status: 400 });
    }
  } catch (error) {
    return Response.json({ error: error.message || "Error al procesar respuesta" }, { status: 500 });
  }
});

async function notifyTeam(base44, sol, action, who, when, reason = "") {
  const sr = base44.asServiceRole;
  let settings = null;
  try { settings = (await sr.entities.OpSettings.list().catch(() => []))[0] || null; } catch (_) {}
  const cfgAdmin = settings?.notify_admin_email && String(settings.notify_admin_email).trim();
  const cfgArq = settings?.notify_arquitecto_email && String(settings.notify_arquitecto_email).trim();
  const adminEmail = cfgAdmin || ADMIN_EMAIL;
  const arqEmail = cfgArq && cfgArq !== adminEmail ? cfgArq : "";

  const isAuth = action === "autorizada";
  const subject = `Extra ${sol.folio} ${isAuth ? "AUTORIZADO" : "RECHAZADO"} — ${sol.client_name || "cliente"}`;
  const link = `${APP_BASE_URL}/solicitud-extra?token=${encodeURIComponent(sol.token || "")}`;
  const emailHTML = `
    <h2 style="color:#013144">Solicitud de trabajo extra ${isAuth ? "AUTORIZADA" : "RECHAZADA"}</h2>
    <p><strong>Folio:</strong> ${sol.folio}</p>
    <p><strong>Cliente:</strong> ${sol.client_name || ""}</p>
    <p><strong>Proyecto:</strong> ${sol.project_title || ""}</p>
    <p><strong>Total del extra:</strong> $${Number(sol.total || 0).toLocaleString("es-MX")} MXN</p>
    ${isAuth ? `<p><strong>Autorizado por:</strong> ${who} · ${new Date(when).toLocaleString("es-MX")}</p>` : `<p><strong>Motivo del rechazo:</strong> ${reason || "No especificado"}</p>`}
    ${isAuth ? `<p>Las etapas y materiales del extra se crearon automáticamente en el proyecto.</p>` : `<p>No se realizaron cambios en el proyecto.</p>`}
    <p><a href="${link}">Ver solicitud completa</a></p>
  `;
  const plainText = [
    `Solicitud de trabajo extra ${isAuth ? "AUTORIZADA" : "RECHAZADA"}`,
    ``,
    `Folio: ${sol.folio}`,
    `Cliente: ${sol.client_name || ""}`,
    `Proyecto: ${sol.project_title || ""}`,
    `Total del extra: $${Number(sol.total || 0).toLocaleString("es-MX")} MXN`,
    isAuth ? `Autorizado por: ${who}` : `Motivo: ${reason || "No especificado"}`,
    ``,
    `Ver: ${link}`,
    `-- BID Soluciones Integrales`,
  ].join("\r\n");

  try {
    await sendGmail(base44, { to: adminEmail, subject, html: emailHTML, plainText });
    if (arqEmail) await sendGmail(base44, { to: arqEmail, subject, html: emailHTML, plainText });
  } catch (e) { console.log("[responderSolicitudExtra] notify error:", e?.message || e); }

  try {
    await sr.entities.AdminNotification.create({
      title: `${isAuth ? "✅" : "❌"} Extra ${sol.folio} ${isAuth ? "autorizado" : "rechazado"}`,
      message: `${sol.client_name || ""} ${isAuth ? "autorizó" : "rechazó"} el trabajo extra ${sol.folio}. ${isAuth ? "Etapas y materiales creados en el proyecto." : (reason || "Sin motivo.")}`,
      type: isAuth ? "new_order" : "alert",
      client_name: sol.client_name || "",
      folio: sol.folio || "",
      read: false,
    });
  } catch (_) {}
}