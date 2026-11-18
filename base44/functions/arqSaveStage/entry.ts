import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// Crea o actualiza una etapa (OpStage) del proyecto. SOLO admin o arquitecto.
// Reusa la gestión de etapas existente (mismos campos que TabEtapas). Aditivo.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { project_id, stage, id } = body || {};
    if (!project_id) return Response.json({ error: "Falta project_id" }, { status: 400 });
    if (!stage || !stage.name) return Response.json({ error: "Falta nombre de etapa" }, { status: 400 });

    const sr = base44.asServiceRole;
    const num = (v) => (v === "" || v == null ? undefined : Number(v));
    const payload = {
      name: String(stage.name).trim(),
      status: stage.status || "programado",
      progress: Math.max(0, Math.min(100, Number(stage.progress) || 0)),
      responsible_technician_id: stage.responsible_technician_id || "",
      start_date: stage.start_date || "",
      end_date: stage.end_date || "",
      duration_days: num(stage.duration_days),
      hours_estimated: num(stage.hours_estimated),
      cost_estimated: num(stage.cost_estimated),
      priority: stage.priority || "media",
      notes: stage.notes || "",
    };

    if (id) {
      const updated = await sr.entities.OpStage.update(id, payload);
      return Response.json({ ok: true, stage: updated });
    }
    const existing = await sr.entities.OpStage.filter({ project_id }).catch(() => []);
    const created = await sr.entities.OpStage.create({
      ...payload,
      project_id,
      order_index: existing.length,
    });
    return Response.json({ ok: true, stage: created });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});