import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// Guarda una NOTA DE AUDIO del arquitecto ligada a una acción (etapa/bider/material).
// SOLO admin o arquitecto (accessInfo). El audio se sube y transcribe desde el cliente
// (Core.UploadFile + Core.TranscribeAudio); aquí solo se persiste la nota. Aditivo.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { project_id, action_type, ref_id, ref_label, audio_url, text } = body || {};
    if (!project_id) return Response.json({ error: "Falta project_id" }, { status: 400 });
    const validTypes = ["etapa", "bider", "material"];
    if (!validTypes.includes(action_type)) return Response.json({ error: "action_type inválido" }, { status: 400 });
    if (!audio_url && !text) return Response.json({ error: "Se requiere audio o texto" }, { status: 400 });

    const nota = await base44.asServiceRole.entities.ArquitectoNota.create({
      project_id,
      action_type,
      ref_id: ref_id || "",
      ref_label: ref_label || "",
      audio_url: audio_url || "",
      text: text || "",
      created_by_name: acc.name || "",
    });

    return Response.json({ ok: true, nota });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});