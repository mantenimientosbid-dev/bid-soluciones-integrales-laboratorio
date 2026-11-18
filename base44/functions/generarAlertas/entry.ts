import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    const inDays = (n) => {
      const d = new Date(today);
      d.setDate(d.getDate() + n);
      return d.toISOString().slice(0, 10);
    };
    const plus3 = inDays(3);
    const plus2 = inDays(2);

    const log = (m) => console.log(`[generarAlertas] ${m}`);

    // Cargar entidades
    const projects = await base44.asServiceRole.entities.OpProject.list();
    const stages = await base44.asServiceRole.entities.OpStage.list();
    const assignments = await base44.asServiceRole.entities.OpAssignment.list();
    const materials = await base44.asServiceRole.entities.OpMaterial.list();
    const existingAlerts = await base44.asServiceRole.entities.OpAlert.filter({ auto: true });

    log(`proyectos=${projects.length} etapas=${stages.length} asignaciones=${assignments.length} materiales=${materials.length}`);

    // Indexar alertas auto existentes por clave única
    const alertKey = (a) => `${a.type}|${a.project_id || ""}|${a.stage_id || ""}|${a.technician_id || ""}|${a.title || ""}|${a.message || ""}`;
    const existingByKey = {};
    for (const a of existingAlerts) {
      existingByKey[alertKey(a)] = a;
    }

    const desiredKeys = new Set();
    const toCreate = [];
    const adminNotifications = [];

    const addAlert = (alert) => {
      const key = alertKey(alert);
      desiredKeys.add(key);
      if (!existingByKey[key]) {
        toCreate.push(alert);
        if (alert.severity === "critical") {
          adminNotifications.push({
            title: alert.title,
            message: alert.message || alert.title,
            type: "alert",
            read: false,
          });
        }
      } else {
        // Si ya existe pero estaba resolved, reabrir
        const ex = existingByKey[key];
        if (ex.resolved) {
          base44.asServiceRole.entities.OpAlert.update(ex.id, { resolved: false }).catch(() => {});
        }
      }
    };

    // 1) Bider con 2+ OpAssignment el mismo día (warning)
    const byTechDay = {};
    for (const a of assignments) {
      if (!a.technician_id || !a.date) continue;
      const k = `${a.technician_id}|${a.date}`;
      if (!byTechDay[k]) byTechDay[k] = { technician_id: a.technician_id, technician_name: a.technician_name, date: a.date, count: 0, project_ids: [] };
      byTechDay[k].count++;
      if (a.project_id) byTechDay[k].project_ids.push(a.project_id);
    }
    for (const k in byTechDay) {
      const v = byTechDay[k];
      if (v.count >= 2) {
        addAlert({
          type: "bider_doble",
          severity: "warning",
          technician_id: v.technician_id,
          project_id: v.project_ids[0] || undefined,
          title: "Técnico con sobreasignación",
          message: `${v.technician_name || v.technician_id} tiene ${v.count} asignaciones el ${v.date}.`,
          auto: true,
          resolved: false,
        });
      }
    }

    // 2) OpProject/OpStage con status de retraso (critical)
    const RETRASO_STATUS = ["retraso_menor", "retraso_critico"];
    for (const p of projects) {
      if (RETRASO_STATUS.includes(p.status)) {
        addAlert({
          type: "project_delay",
          severity: "critical",
          project_id: p.id,
          title: `Proyecto en retraso: ${p.title || p.id}`,
          message: `El proyecto "${p.title || p.id}" tiene status "${p.status}".`,
          auto: true,
          resolved: false,
        });
      }
    }
    for (const s of stages) {
      if (RETRASO_STATUS.includes(s.status)) {
        addAlert({
          type: "stage_delay",
          severity: "critical",
          project_id: s.project_id,
          stage_id: s.id,
          title: `Etapa en retraso: ${s.name || s.id}`,
          message: `La etapa "${s.name || s.id}" tiene status "${s.status}".`,
          auto: true,
          resolved: false,
        });
      }
    }

    // 3) OpMaterial no entregado con required_date dentro de 3 días (warning)
    for (const m of materials) {
      if (m.status === "entregado") continue;
      if (!m.required_date) continue;
      if (m.required_date >= todayStr && m.required_date <= plus3) {
        addAlert({
          type: "material_due_soon",
          severity: "warning",
          project_id: m.project_id,
          stage_id: m.stage_id,
          title: `Material por vencer: ${m.material || ""}`,
          message: `Material "${m.material || ""}" requiere entregarse para el ${m.required_date}.`,
          auto: true,
          resolved: false,
        });
      }
    }

    // 4) cost_labor_real > budget_labor o cost_materials_real > budget_materials (warning)
    for (const p of projects) {
      if (p.budget_labor != null && p.cost_labor_real != null && p.cost_labor_real > p.budget_labor) {
        addAlert({
          type: "budget_labor_over",
          severity: "warning",
          project_id: p.id,
          title: `Mano de obra sobre presupuesto: ${p.title || p.id}`,
          message: `cost_labor_real (${p.cost_labor_real}) > budget_labor (${p.budget_labor}).`,
          auto: true,
          resolved: false,
        });
      }
      if (p.budget_materials != null && p.cost_materials_real != null && p.cost_materials_real > p.budget_materials) {
        addAlert({
          type: "budget_materials_over",
          severity: "warning",
          project_id: p.id,
          title: `Materiales sobre presupuesto: ${p.title || p.id}`,
          message: `cost_materials_real (${p.cost_materials_real}) > budget_materials (${p.budget_materials}).`,
          auto: true,
          resolved: false,
        });
      }
    }

    // 5) OpProject o OpStage sin responsible_technician_id (warning)
    for (const p of projects) {
      if (!p.coordinator && !p.order_id) {
        // OpProject no tiene responsible_technician_id; usar coordinator como proxy de responsable
      }
    }
    // Para OpProject usamos ausencia de coordinator como "sin responsable" (warning)
    for (const p of projects) {
      if (!p.coordinator) {
        addAlert({
          type: "project_no_owner",
          severity: "warning",
          project_id: p.id,
          title: `Proyecto sin coordinador: ${p.title || p.id}`,
          message: `El proyecto "${p.title || p.id}" no tiene coordinador asignado.`,
          auto: true,
          resolved: false,
        });
      }
    }
    for (const s of stages) {
      if (!s.responsible_technician_id) {
        addAlert({
          type: "stage_no_owner",
          severity: "warning",
          project_id: s.project_id,
          stage_id: s.id,
          title: `Etapa sin responsable: ${s.name || s.id}`,
          message: `La etapa "${s.name || s.id}" no tiene responsible_technician_id.`,
          auto: true,
          resolved: false,
        });
      }
    }

    // 6) OpProject con blocked_by_material=true (critical)
    for (const p of projects) {
      if (p.blocked_by_material === true) {
        addAlert({
          type: "project_blocked_material",
          severity: "critical",
          project_id: p.id,
          title: `Proyecto bloqueado por material: ${p.title || p.id}`,
          message: `El proyecto "${p.title || p.id}" está bloqueado por material.`,
          auto: true,
          resolved: false,
        });
      }
    }

    // 7) OpProject con end_date dentro de 2 días (warning)
    for (const p of projects) {
      if (!p.end_date) continue;
      if (p.end_date >= todayStr && p.end_date <= plus2 && p.status !== "finalizado") {
        addAlert({
          type: "project_due_soon",
          severity: "warning",
          project_id: p.id,
          title: `Proyecto por vencer: ${p.title || p.id}`,
          message: `El proyecto "${p.title || p.id}" vence el ${p.end_date}.`,
          auto: true,
          resolved: false,
        });
      }
    }

    // Crear alertas nuevas
    let createdCount = 0;
    for (const a of toCreate) {
      await base44.asServiceRole.entities.OpAlert.create(a);
      createdCount++;
    }

    // Cerrar alertas que ya no aplican
    let closedCount = 0;
    for (const key in existingByKey) {
      if (!desiredKeys.has(key)) {
        const ex = existingByKey[key];
        if (!ex.resolved) {
          await base44.asServiceRole.entities.OpAlert.update(ex.id, { resolved: true });
          closedCount++;
        }
      }
    }

    // Crear AdminNotification para critical
    let notifCount = 0;
    for (const n of adminNotifications) {
      await base44.asServiceRole.entities.AdminNotification.create({
        title: n.title,
        message: n.message,
        type: "alert",
        read: false,
      });
      notifCount++;
    }

    log(`creadas=${createdCount} cerradas=${closedCount} notificaciones=${notifCount}`);
    return Response.json({
      ok: true,
      date: todayStr,
      created: createdCount,
      closed: closedCount,
      notifications: notifCount,
    });
  } catch (error) {
    console.error(`[generarAlertas] error: ${error.message}`);
    return Response.json({ error: error.message }, { status: 500 });
  }
});