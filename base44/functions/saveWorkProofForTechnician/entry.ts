import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';
import { ensureRealOrderForSynthetic } from '../../shared/techOrderAccess.js';

// Guarda la evidencia del técnico (WorkProof + fotos + checklist + firma) con permisos del servidor.
// El técnico (rol bider) NO tiene RLS para crear WorkProof ni sus hijas desde el frontend; esta función
// valida que el usuario sea el técnico ASIGNADO a la orden y crea todo con service role.
// Las fotos/firma se suben desde el cliente (UploadFile es integración, no entidad) y aquí solo se
// registran las entidades apuntando a las URLs ya subidas.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "No autenticado" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const {
      order_id, work_proof_id, close_note, voice_note_url,
      before_only, finalize, captured_at,
      photos = [], checklist = [], signature = null,
    } = body || {};

    if (!order_id) return Response.json({ error: "Falta order_id" }, { status: 400 });

    // 1. Resolver técnico por email o user_id
    let tech = null;
    try {
      const byEmail = await base44.asServiceRole.entities.Technician.filter({ email: user.email });
      tech = byEmail?.[0] || null;
    } catch (_) { /* ignore */ }
    if (!tech && user.id) {
      try {
        const byUser = await base44.asServiceRole.entities.Technician.filter({ user_id: user.id });
        tech = byUser?.[0] || null;
      } catch (_) { /* ignore */ }
    }
    if (!tech) return Response.json({ error: "No tienes un perfil de técnico registrado" }, { status: 403 });

    // Soporte para ids sintéticos proj:<project_id>: crear la orden perezosamente.
    let realOrderId = order_id;
    if (String(order_id).startsWith("proj:")) {
      try {
        const r = await ensureRealOrderForSynthetic(base44.asServiceRole, order_id, tech);
        realOrderId = r.order_id;
      } catch (e) {
        return Response.json({ error: e.message || "No se pudo preparar el trabajo" }, { status: 500 });
      }
    }

    // 2. Cargar orden y validar asignación (solo el técnico asignado puede escribir evidencia)
    let order = null;
    try { order = await base44.asServiceRole.entities.ServiceOrder.get(realOrderId); } catch (_) { order = null; }
    if (!order) return Response.json({ error: "Orden no encontrada" }, { status: 404 });

    const assigned =
      (!!order.technician_id && order.technician_id === tech.id) ||
      (!order.technician_id && !!order.technician_name && order.technician_name === tech.name);
    if (!assigned) return Response.json({ error: "No eres el técnico asignado a esta orden" }, { status: 403 });

    const failed = [];
    const now = new Date().toISOString();

    // 3. Crear o actualizar WorkProof
    let wpId = work_proof_id || null;
    let wp = null;
    if (wpId) {
      try { wp = await base44.asServiceRole.entities.WorkProof.get(wpId); } catch (_) { wp = null; }
    }
    if (!wp) {
      try {
        wp = await base44.asServiceRole.entities.WorkProof.create({
          order_id: realOrderId,
          technician_id: tech.id,
          service_type: (order.services?.[0]?.service_name) || "",
          status: "Syncing",
          close_note: close_note || "",
          captured_at: captured_at || now,
        });
        wpId = wp.id;
      } catch (e) {
        return Response.json({ error: `No se pudo crear el registro de evidencia: ${e.message || e}` }, { status: 500 });
      }
    } else {
      const upd = { status: "Syncing", close_note: close_note || "" };
      if (voice_note_url) upd.voice_note_url = voice_note_url;
      await base44.asServiceRole.entities.WorkProof.update(wpId, upd);
    }

    // 4. Fotos (URLs ya subidas por el cliente)
    const photoIds = [];
    for (const ph of photos) {
      if (!ph || !ph.url) { failed.push(`Foto ${ph?.type || ""}: sin URL`); continue; }
      try {
        const created = await base44.asServiceRole.entities.WorkProofPhoto.create({
          work_proof_id: wpId,
          type: ph.type,
          url: ph.url,
          geo_lat: ph.geo_lat ?? null,
          geo_lng: ph.geo_lng ?? null,
          captured_at: ph.captured_at || now,
          upload_state: "Uploaded",
        });
        photoIds.push({ localId: ph.localId, id: created.id });
      } catch (e) {
        failed.push(`Foto ${ph.type || ""}: ${e.message || e}`);
      }
    }

    // 5. Checklist
    const checklistIds = [];
    for (const item of checklist) {
      if (!item || !item.answer) continue;
      try {
        const created = await base44.asServiceRole.entities.WorkProofChecklistItem.create({
          work_proof_id: wpId,
          question: item.question,
          answer: item.answer,
          comment: item.comment || "",
          photo_url: item.photo_url || null,
          required: item.required || false,
          completed_at: item.completed_at || now,
        });
        checklistIds.push({ index: item.index, id: created.id });
      } catch (e) {
        failed.push(`Checklist: ${e.message || e}`);
      }
    }

    // 6. Firma
    let signatureSaved = false;
    if (signature && signature.url) {
      try {
        await base44.asServiceRole.entities.WorkProofSignature.create({
          work_proof_id: wpId,
          signature_image_url: signature.url,
          name: signature.name || "Cliente",
          timestamp: signature.timestamp || now,
          timezone: signature.timezone || "America/Mexico_City",
          device: signature.device || "unknown",
          geo_lat: signature.geo_lat ?? null,
          geo_lng: signature.geo_lng ?? null,
          hash: signature.hash || "",
          consent_version: signature.consent_version || "v1.0",
        });
        signatureSaved = true;
      } catch (e) {
        failed.push(`Firma: ${e.message || e}`);
      }
    }

    // 7. Estado final del WorkProof
    let status;
    if (before_only) {
      status = failed.length ? "Ready_to_Sync" : "Capturing";
    } else if (finalize && failed.length === 0) {
      status = "Completed";
    } else {
      status = "Ready_to_Sync";
    }

    const finalUpdate = { status };
    if (status === "Completed") finalUpdate.synced_at = now;
    if (voice_note_url) finalUpdate.voice_note_url = voice_note_url;
    try {
      await base44.asServiceRole.entities.WorkProof.update(wpId, finalUpdate);
    } catch (e) {
      failed.push(`WorkProof status: ${e.message || e}`);
    }

    // 8. Si el trabajo quedó Completado, finalizar el OpProject vinculado para que deje
    //    de aparecer "en riesgo" y refleje el cierre. El WorkProof.order_id = ServiceOrder.id;
    //    el OpProject.order_id = PipelineLead.id; el PipelineLead.linked_order_id = ServiceOrder.id.
    let projectFinalized = false;
    if (status === "Completed") {
      try {
        const todayLocal = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Mexico_City' });
        // Resolver PipelineLead por linked_order_id = ServiceOrder.id
        let lead = null;
        try {
          const leads = await base44.asServiceRole.entities.PipelineLead.filter({ linked_order_id: realOrderId });
          lead = leads?.[0] || null;
        } catch (_) { /* ignore */ }

        // Resolver OpProject por order_id = PipelineLead.id
        let project = null;
        if (lead?.id) {
          try {
            const projs = await base44.asServiceRole.entities.OpProject.filter({ order_id: lead.id });
            project = projs?.[0] || null;
          } catch (_) { /* ignore */ }
        }
        // Fallback directo: proyectos reconectados/sintéticos donde
        // OpProject.order_id apunta directamente a la ServiceOrder.
        if (!project) {
          try {
            const projs2 = await base44.asServiceRole.entities.OpProject.filter({ order_id: realOrderId });
            project = projs2?.[0] || null;
          } catch (_) { /* ignore */ }
        }

        if (project) {
          // Marcar etapas activas como finalizado (respeta las bloqueadas por material)
          try {
            const stages = await base44.asServiceRole.entities.OpStage.filter({ project_id: project.id });
            for (const s of (stages || [])) {
              if (s.status === 'espera_material') continue;
              if (s.status === 'finalizado' && (s.progress || 0) >= 100) continue;
              await base44.asServiceRole.entities.OpStage.update(s.id, {
                status: 'finalizado',
                progress: 100,
                completed_at: now,
              });
            }
          } catch (e) {
            failed.push(`OpStage finalize: ${e.message || e}`);
          }

          // Marcar el proyecto como finalizado (actual_end asegura que recalcularEstado
          // lo mantenga en "finalizado" y no regrese a "riesgo")
          try {
            await base44.asServiceRole.entities.OpProject.update(project.id, {
              status: 'finalizado',
              status_reason: 'Servicio completado por técnico',
              actual_end: todayLocal,
              progress: 100,
            });
            projectFinalized = true;
          } catch (e) {
            failed.push(`OpProject finalize: ${e.message || e}`);
          }
        }
      } catch (e) {
        failed.push(`Finalizar proyecto: ${e.message || e}`);
      }
    }

    return Response.json({
      success: true,
      workProofId: wpId,
      photoIds,
      checklistIds,
      signatureSaved,
      voiceNoteUrl: voice_note_url || null,
      status,
      projectFinalized,
      failed,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error al guardar evidencia" }, { status: 500 });
  }
});