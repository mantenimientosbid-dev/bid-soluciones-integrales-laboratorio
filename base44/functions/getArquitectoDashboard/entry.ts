import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// Dashboard del arquitecto/responsable de obra. SOLO admin o arquitecto (accessInfo).
// Reusa OpProject, OpAssignment y OpAlert existentes. Devuelve resumen (activos /
// programados / en riesgo) + lista de proyectos activos. La lógica de "en riesgo"
// reusa los statuses y alertas ya existentes del Ops Dashboard.
// Mismo criterio que el Ops Dashboard (atRisk): status en riesgo/retraso.
const RISK_SET = new Set(["riesgo", "retraso_menor", "retraso_critico"]);
const today = () => new Date().toISOString().slice(0, 10);
function addDays(d, n) { const x = new Date(d + "T00:00:00"); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); }

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });

    const sr = base44.asServiceRole;
    const [projects, assignments, alerts, settings] = await Promise.all([
      sr.entities.OpProject.list("-updated_date", 500).catch(() => []),
      sr.entities.OpAssignment.list(1000).catch(() => []),
      sr.entities.OpAlert.filter({ resolved: false }).catch(() => []),
      sr.entities.OpSettings.list().catch(() => []),
    ]);
    const alertDays = Number(settings?.[0]?.alert_lead_days) || 3;
    const t = today();

    const active = projects.filter(p => p.status !== "finalizado");
    const programados = active.filter(p => p.start_date && p.start_date > t);

    const assignByProject = {};
    assignments.forEach(a => { if (a.project_id) assignByProject[a.project_id] = (assignByProject[a.project_id] || 0) + 1; });
    const alertByProject = {};
    alerts.forEach(a => { if (a.project_id) (alertByProject[a.project_id] = alertByProject[a.project_id] || []).push(a); });

    // Falta asignar: activo, con inicio dentro de la ventana de alerta, sin asignaciones.
    const faltaAsignar = active.filter(p => p.start_date && p.start_date <= addDays(t, alertDays) && !(assignByProject[p.id] > 0));

    // En riesgo = mismo criterio que Ops Dashboard (status en riesgo/retraso).
    const atRiskProjects = active.filter(p => RISK_SET.has(p.status));
    // IDs que requieren atención (para resaltar en la lista): en riesgo, falta asignar o con alertas.
    const attentionIds = new Set();
    atRiskProjects.forEach(p => attentionIds.add(p.id));
    faltaAsignar.forEach(p => attentionIds.add(p.id));
    Object.keys(alertByProject).forEach(id => attentionIds.add(id));

    const breakdown = {
      material: active.filter(p => p.status === "espera_material").length,
      personal: active.filter(p => ["retraso_menor", "retraso_critico"].includes(p.status)).length,
      faltaAsignar: faltaAsignar.length,
      riesgo: active.filter(p => p.status === "riesgo").length,
      alertas: Object.keys(alertByProject).length,
    };

    const list = active.map(p => ({
      id: p.id,
      title: p.title,
      client_name: p.client_name,
      city: p.city,
      status: p.status,
      status_reason: p.status_reason,
      priority: p.priority,
      start_date: p.start_date,
      end_date: p.end_date,
      progress: p.progress || 0,
      hasAssignments: assignByProject[p.id] > 0,
      enRiesgo: attentionIds.has(p.id),
      alertCount: (alertByProject[p.id] || []).length,
    })).sort((a, b) => (a.start_date || "").localeCompare(b.start_date || ""));

    return Response.json({
      access: acc,
      counts: { activos: active.length, programados: programados.length, enRiesgo: atRiskProjects.length },
      breakdown,
      projects: list,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});