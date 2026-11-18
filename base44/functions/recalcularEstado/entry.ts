import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const todayStr = new Date().toISOString().slice(0, 10);
    const log = (msg) => console.log(`[recalcularEstado] ${msg}`);

    // Determinar projectId: explícito, desde payload de automatización de entidad, o todos
    const projectId =
      body.projectId ||
      body.data?.project_id ||
      body.old_data?.project_id ||
      null;

    const recalcAll = !projectId;

    const daysBetween = (d1, d2) => {
      if (!d1 || !d2) return 0;
      const a = new Date(d1 + "T00:00:00");
      const b = new Date(d2 + "T00:00:00");
      return Math.round((b - a) / (1000 * 60 * 60 * 24));
    };

    const writeAudit = async (entity, entityId, oldValue, newValue, city) => {
      await base44.asServiceRole.entities.OpAuditLog.create({
        entity,
        entity_id: entityId,
        action: "status_change",
        field: "status",
        old_value: oldValue != null ? String(oldValue) : "",
        new_value: newValue != null ? String(newValue) : "",
        actor: "sistema",
        city: city || "",
        timestamp: new Date().toISOString(),
      });
    };

    // Cargar proyectos
    let projects;
    if (recalcAll) {
      projects = await base44.asServiceRole.entities.OpProject.list();
    } else {
      try {
        const p = await base44.asServiceRole.entities.OpProject.get(projectId);
        projects = p ? [p] : [];
      } catch {
        projects = [];
      }
    }

    const projectIds = projects.map(p => p.id);
    if (!projectIds.length) {
      log("sin proyectos");
      return Response.json({ ok: true, projects_updated: 0, stages_updated: 0, audits: 0 });
    }

    // Cargar etapas y materiales de los proyectos objetivo
    const allStages = await base44.asServiceRole.entities.OpStage.list();
    const allMaterials = await base44.asServiceRole.entities.OpMaterial.list();

    const stages = allStages.filter(s => projectIds.includes(s.project_id));
    const materials = allMaterials.filter(m => projectIds.includes(m.project_id));

    log(`proyectos=${projects.length} etapas=${stages.length} materiales=${materials.length} recalcAll=${recalcAll}`);

    // --- Recalcular status de OpStage (lógica existente) ---
    const blockingMaterialByStage = {};
    for (const m of materials) {
      if (m.blocks_next_stage && m.status !== "entregado" && m.status !== "cancelado") {
        if (m.stage_id) blockingMaterialByStage[m.stage_id] = true;
      }
    }

    const computeStageStatus = (s) => {
      const progress = s.progress || 0;
      if (progress === 100) return "finalizado";
      if (blockingMaterialByStage[s.id]) return "espera_material";
      const atraso = s.end_date ? daysBetween(s.end_date, todayStr) : 0;
      if (s.end_date && todayStr > s.end_date && (atraso > 3 || s.is_critical)) return "retraso_critico";
      if (s.end_date && todayStr > s.end_date && atraso <= 3) return "retraso_menor";
      if (s.end_date && s.start_date) {
        const faltan = daysBetween(todayStr, s.end_date);
        if (faltan >= 0 && faltan <= 2 && progress < 100) return "riesgo";
      }
      if (s.start_date && todayStr >= s.start_date && (!s.end_date || todayStr <= s.end_date)) return "en_tiempo";
      if (s.start_date && todayStr < s.start_date) return "programado";
      return "programado";
    };

    const summary = { projects_updated: 0, stages_updated: 0, audits: 0 };
    const stagesByProject = {};

    for (const s of stages) {
      if (s.project_id) {
        if (!stagesByProject[s.project_id]) stagesByProject[s.project_id] = [];
        stagesByProject[s.project_id].push(s);
      }
      const newStatus = computeStageStatus(s);
      if (s.status !== newStatus) {
        const oldStatus = s.status;
        await base44.asServiceRole.entities.OpStage.update(s.id, { status: newStatus });
        await writeAudit("OpStage", s.id, oldStatus, newStatus, "");
        summary.stages_updated++;
        summary.audits++;
        s.status = newStatus;
      }
    }

    // --- Recalcular status + status_reason de OpProject (nuevas reglas) ---
    const materialsByProject = {};
    for (const m of materials) {
      if (m.project_id) {
        if (!materialsByProject[m.project_id]) materialsByProject[m.project_id] = [];
        materialsByProject[m.project_id].push(m);
      }
    }

    const computeProjectStatus = (p) => {
      const projStages = stagesByProject[p.id] || [];
      const projMaterials = materialsByProject[p.id] || [];
      const progress = p.progress || 0;

      // 1) finalizado
      if (progress === 100 || p.actual_end) {
        return { status: "finalizado", reason: "Completado", blocked: false };
      }

      // 2) retraso_critico
      const atraso = p.end_date ? daysBetween(p.end_date, todayStr) : 0;
      if (p.end_date && todayStr > p.end_date && atraso > 3) {
        return { status: "retraso_critico", reason: `Proyecto vencido hace ${atraso} días`, blocked: false };
      }
      const stageCrit = projStages.find(s => s.status === "retraso_critico");
      if (stageCrit) {
        return { status: "retraso_critico", reason: `Etapa retrasada: ${stageCrit.name}`, blocked: false };
      }
      const matRet = projMaterials.find(m => m.status === "retrasado");
      if (matRet) {
        return { status: "retraso_critico", reason: `Material retrasado: ${matRet.material}`, blocked: false };
      }

      // 3) espera_material
      const matBlocking = projMaterials.find(m =>
        m.blocks_next_stage && m.status !== "entregado" && m.status !== "retrasado" && m.status !== "cancelado"
      );
      if (matBlocking) {
        return { status: "espera_material", reason: `Detenido por material: ${matBlocking.material}`, blocked: true };
      }

      // 4) retraso_menor
      if (p.end_date && todayStr > p.end_date && atraso <= 3) {
        return { status: "retraso_menor", reason: `Retrasado ${atraso} días`, blocked: false };
      }
      const stageMenor = projStages.find(s => s.status === "retraso_menor");
      if (stageMenor) {
        const n = atraso > 0 ? atraso : 1;
        return { status: "retraso_menor", reason: `Retrasado ${n} días`, blocked: false };
      }

      // 5) riesgo
      if (p.end_date) {
        const faltan = daysBetween(todayStr, p.end_date);
        if (faltan >= 0 && faltan <= 2) {
          return { status: "riesgo", reason: `Vence en ${faltan} días`, blocked: false };
        }
      }

      // 6) en_tiempo
      if (p.start_date && todayStr >= p.start_date && (!p.end_date || todayStr <= p.end_date)) {
        return { status: "en_tiempo", reason: "En tiempo", blocked: false };
      }

      // 7) programado
      if (p.start_date && todayStr < p.start_date) {
        const faltan = daysBetween(todayStr, p.start_date);
        return { status: "programado", reason: `Inicia en ${faltan} días`, blocked: false };
      }

      return { status: "programado", reason: "Programado", blocked: false };
    };

    for (const p of projects) {
      const projStages = stagesByProject[p.id] || [];

      // progress = promedio de etapas
      let avgProgress = p.progress || 0;
      if (projStages.length > 0) {
        const sum = projStages.reduce((acc, s) => acc + (s.progress || 0), 0);
        avgProgress = Math.round(sum / projStages.length);
      }

      const { status: newStatus, reason, blocked } = computeProjectStatus({ ...p, progress: avgProgress });

      const updates = {};
      let changed = false;
      let statusChanged = false;

      if ((p.progress || 0) !== avgProgress) {
        updates.progress = avgProgress;
        changed = true;
      }
      if (p.status !== newStatus) {
        updates.status = newStatus;
        updates.status_reason = reason;
        changed = true;
        statusChanged = true;
      } else if ((p.status_reason || "") !== reason) {
        updates.status_reason = reason;
        changed = true;
      }
      if ((p.blocked_by_material || false) !== blocked) {
        updates.blocked_by_material = blocked;
        changed = true;
      }

      if (changed) {
        const oldStatus = p.status;
        await base44.asServiceRole.entities.OpProject.update(p.id, updates);
        if (statusChanged) {
          await writeAudit("OpProject", p.id, oldStatus, newStatus, p.city || "");
          summary.audits++;
        }
        summary.projects_updated++;
        p.status = newStatus;
        p.status_reason = reason;
        p.progress = avgProgress;
        p.blocked_by_material = blocked;
      }
    }

    log(`resumen: ${JSON.stringify(summary)}`);
    return Response.json({ ok: true, date: todayStr, ...summary });
  } catch (error) {
    console.error(`[recalcularEstado] error: ${error.message}`);
    return Response.json({ error: error.message }, { status: 500 });
  }
});