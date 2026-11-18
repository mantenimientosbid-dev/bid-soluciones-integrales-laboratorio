import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// Finanzas del arquitecto/responsable de obra. SOLO admin o arquitecto (accessInfo).
// Acota ESTRICTAMENTE a los proyectos del responsable (responsible_email vacío o == su email).
// No expone finanzas globales del negocio. Reusa FinanzaMovimiento (ledger) + OpProject
// (revenue / costos reales / presupuestados) como fallback. Calcula utilidad, margen y
// la comisión del arquitecto (= utilidad × % configurable por el admin en OpSettings).
//
// El admin puede pasar `arquitecto_email` para ver las finanzas de un responsable concreto
// (control/pago). El arquitecto NO puede cambiar el %; solo el admin (vía OpSettings).

const DEFAULT_PCT = 10;
const num = (v) => (typeof v === "number" && isFinite(v)) ? v : 0;

function currentMonthMX() {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit" }).formatToParts(new Date());
    const y = parts.find(p => p.type === "year")?.value;
    const m = parts.find(p => p.type === "month")?.value;
    return `${y}-${m}`;
  } catch { return new Date().toISOString().slice(0, 7); }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const period = body?.period === "year" ? "year" : "month";
    const periodValue = (body?.value && String(body.value)) || (period === "year" ? currentMonthMX().slice(0, 4) : currentMonthMX());

    // Email del responsable a consultar: el del propio arquitecto, o el que indique el admin.
    let targetEmail = acc.role === "arquitecto" ? (acc.arqEmail || "") : "";
    if (acc.role === "admin") targetEmail = (body?.arquitecto_email || "").trim().toLowerCase();
    if (!targetEmail && acc.role === "admin") targetEmail = (acc.arqEmail || "").trim().toLowerCase();

    const sr = base44.asServiceRole;
    const [projects, movements, settings] = await Promise.all([
      sr.entities.OpProject.list("-updated_date", 500).catch(() => []),
      sr.entities.FinanzaMovimiento.list("-fecha", 2000).catch(() => []),
      sr.entities.OpSettings.list().catch(() => []),
    ]);
    const pct = num(settings?.[0]?.arquitecto_utilidad_pct) || DEFAULT_PCT;

    // Sus proyectos: responsible_email vacío (asume al configurado) o coincida con el suyo.
    const his = (projects || []).filter(p => {
      const re = String(p.responsible_email || "").trim().toLowerCase();
      return re === "" || re === targetEmail;
    });

    // Agrupar movimientos por proyecto.
    const movByProject = {};
    (movements || []).forEach(m => {
      const pid = m.proyectoId || m.pedidoId || "";
      if (!pid) return;
      if (!movByProject[pid]) movByProject[pid] = { ing: 0, mat: 0, mob: 0, gop: 0 };
      const t = m.tipo;
      const amt = num(m.monto);
      if (t === "ing") movByProject[pid].ing += amt;
      else if (t === "mat") movByProject[pid].mat += amt;
      else if (t === "mob") movByProject[pid].mob += amt;
      else if (t === "gop") movByProject[pid].gop += amt;
    });

    const inPeriod = (dateStr) => !dateStr ? false : (period === "year" ? String(dateStr).startsWith(periodValue) : String(dateStr).startsWith(periodValue));

    let ingresoTotal = 0, costosTotal = 0, utilidadTotal = 0, comisionTotal = 0;
    let ingresoPeriodo = 0, utilidadPeriodo = 0, comisionPeriodo = 0, nPeriodo = 0;

    const rows = his.map(p => {
      const mv = movByProject[p.id] || { ing: 0, mat: 0, mob: 0, gop: 0 };
      const ingreso = mv.ing > 0 ? mv.ing : num(p.revenue);
      const mat = mv.mat > 0 ? mv.mat : num(p.cost_materials_real);
      const mob = mv.mob > 0 ? mv.mob : num(p.cost_labor_real);
      const gop = mv.gop;
      const costos = mat + mob + gop;
      const utilidad = ingreso - costos;
      const margen = ingreso > 0 ? (utilidad / ingreso) * 100 : 0;
      const presupuesto = num(p.budget_labor) + num(p.budget_materials);
      const real = costos;
      const comision = utilidad > 0 ? utilidad * (pct / 100) : 0;
      const enPeriodo = inPeriod(p.end_date || p.actual_end);

      ingresoTotal += ingreso; costosTotal += costos; utilidadTotal += utilidad; comisionTotal += comision;
      if (enPeriodo) { ingresoPeriodo += ingreso; utilidadPeriodo += utilidad; comisionPeriodo += comision; nPeriodo++; }

      return {
        id: p.id,
        title: p.title,
        client_name: p.client_name,
        status: p.status,
        start_date: p.start_date,
        end_date: p.end_date,
        responsible_email: p.responsible_email || "",
        ingreso, mat, mob, gop, costos, utilidad, margen,
        presupuesto, real,
        comision,
        en_periodo: enPeriodo,
      };
    });

    const margenPromedio = ingresoTotal > 0 ? (utilidadTotal / ingresoTotal) * 100 : 0;

    return Response.json({
      access: acc,
      pct,
      target_email: targetEmail,
      periodo: { tipo: period, valor: periodValue },
      projects: rows.sort((a, b) => (b.utilidad || 0) - (a.utilidad || 0)),
      totals: {
        n: rows.length,
        ingreso: ingresoTotal,
        costos: costosTotal,
        utilidad: utilidadTotal,
        margen: margenPromedio,
        comision: comisionTotal,
      },
      periodo_resumen: {
        n: nPeriodo,
        ingreso: ingresoPeriodo,
        utilidad: utilidadPeriodo,
        comision: comisionPeriodo,
      },
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});