import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import AdminSidebar from "@/components/AdminSidebar";
import { exportExcel, exportPDF } from "@/components/ops/ReportsExport";
import { Download, Loader2, FileSpreadsheet, FileText } from "lucide-react";

const REPORT_TYPES = [
  { value: "proyecto", label: "Por proyecto" },
  { value: "bider",    label: "Por bider" },
  { value: "cliente",  label: "Por cliente" },
  { value: "city",     label: "Por ciudad" },
  { value: "etapa",    label: "Por etapa" },
];

const STATUS_COLOR = {
  programado: "#1E6F92", en_tiempo: "#2E9E5B", riesgo: "#FFCC16",
  retraso_menor: "#F08C00", retraso_critico: "#E03131",
  espera_material: "#7048E8", finalizado: "#868E96",
};
const STATUS_LABEL = {
  programado: "Programado", en_tiempo: "En tiempo", riesgo: "Riesgo",
  retraso_menor: "Retraso menor", retraso_critico: "Retraso crítico",
  espera_material: "Espera material", finalizado: "Finalizado",
};

const INPUT = "border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-yellow-300";
const fmt = n => n != null ? `$${Number(n).toLocaleString("es-MX", { minimumFractionDigits: 2 })}` : "—";
const todayStr = () => new Date().toISOString().slice(0, 10);

function inRange(dateStr, from, to) {
  if (!dateStr) return false;
  if (from && dateStr < from) return false;
  if (to && dateStr > to) return false;
  return true;
}

export default function OpsReports({ embedded }) {
  const [reportType, setReportType] = useState("proyecto");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState(todayStr());
  const [city, setCity] = useState("");

  const { data: projects = [] } = useQuery({ queryKey: ["OpProject"], queryFn: () => base44.entities.OpProject.filter({}) });
  const { data: stages = [] }    = useQuery({ queryKey: ["OpStage"],    queryFn: () => base44.entities.OpStage.filter({}) });
  const { data: assigns = [] }   = useQuery({ queryKey: ["OpAssignment"], queryFn: () => base44.entities.OpAssignment.filter({}) });
  const { data: materials = [] } = useQuery({ queryKey: ["OpMaterial"],  queryFn: () => base44.entities.OpMaterial.filter({}) });
  const { data: techs = [] }     = useQuery({ queryKey: ["Technician"],  queryFn: () => base44.entities.Technician.filter({}) });

  const cities = useMemo(() => Array.from(new Set(projects.map(p => p.city).filter(Boolean))).sort(), [projects]);
  const techMap = useMemo(() => { const m = {}; techs.forEach(t => { m[t.id] = t; }); return m; }, [techs]);
  const projMap = useMemo(() => { const m = {}; projects.forEach(p => { m[p.id] = p; }); return m; }, [projects]);

  // Working days for utilization calc
  const workingDays = useMemo(() => {
    if (!dateFrom || !dateTo) return 22;
    const start = new Date(dateFrom);
    const end = new Date(dateTo);
    let count = 0;
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const day = d.getDay();
      if (day !== 0 && day !== 6) count++;
    }
    return Math.max(count, 1);
  }, [dateFrom, dateTo]);

  // Filter projects by city
  const cityProjects = useMemo(() =>
    projects.filter(p => !city || (p.city || "").toLowerCase() === city.toLowerCase()),
    [projects, city]);

  // Build rows based on report type
  const rows = useMemo(() => {
    const projIdsInScope = new Set(cityProjects.map(p => p.id));

    // Pre-aggregate assignments and materials per project, respecting date range
    const assignsByProj = {};
    assigns.forEach(a => {
      if (!inRange(a.date, dateFrom, dateTo)) return;
      if (!projIdsInScope.has(a.project_id)) return;
      if (!assignsByProj[a.project_id]) assignsByProj[a.project_id] = [];
      assignsByProj[a.project_id].push(a);
    });
    const matsByProj = {};
    materials.forEach(m => {
      const dateRef = m.required_date || m.purchase_date || m.delivery_date;
      if (dateFrom && dateTo && !inRange(dateRef, dateFrom, dateTo)) {
        // If no date range, include; otherwise skip out-of-range
      }
      if (!projIdsInScope.has(m.project_id)) return;
      if (!matsByProj[m.project_id]) matsByProj[m.project_id] = [];
      matsByProj[m.project_id].push(m);
    });
    const stagesByProj = {};
    stages.forEach(s => {
      if (!projIdsInScope.has(s.project_id)) return;
      if (!stagesByProj[s.project_id]) stagesByProj[s.project_id] = [];
      stagesByProj[s.project_id].push(s);
    });

    if (reportType === "proyecto") {
      return cityProjects.map(p => {
        const aList = assignsByProj[p.id] || [];
        const mList = matsByProj[p.id] || [];
        const sList = stagesByProj[p.id] || [];
        const mo = aList.reduce((s, a) => s + (a.cost_day || 0), 0);
        const matCost = mList.reduce((s, m) => s + (m.cost_real || 0), 0);
        const total = mo + matCost;
        const hrsEst = sList.reduce((s, st) => s + (st.hours_estimated || 0), 0);
        const hrsReal = sList.reduce((s, st) => s + (st.hours_real || 0), 0);
        const revenue = p.revenue || 0;
        return {
          key: p.id,
          label: p.title || "Sin título",
          extra: p.client_name || "—",
          mo, matCost, total, hrsEst, hrsReal,
          revenue, rentabilidad: revenue - total,
          status: p.status,
        };
      });
    }

    if (reportType === "bider") {
      const byBider = {};
      assigns.forEach(a => {
        if (!inRange(a.date, dateFrom, dateTo)) return;
        if (!projIdsInScope.has(a.project_id)) return;
        if (!byBider[a.bider_id]) byBider[a.bider_id] = { id: a.bider_id, name: a.bider_name, assigns: [] };
        byBider[a.bider_id].assigns.push(a);
      });
      return Object.values(byBider).map(b => {
        const mo = b.assigns.reduce((s, a) => s + (a.cost_day || 0), 0);
        const full = b.assigns.filter(a => a.shift === "jornada_completa").length;
        const half = b.assigns.filter(a => a.shift === "media_jornada").length;
        const util = (full + 0.5 * half) / workingDays;
        const hrs = b.assigns.reduce((s, a) => s + (a.hours || 0), 0);
        return {
          key: b.id,
          label: b.name || techMap[b.id]?.name || b.id,
          extra: techMap[b.id]?.city || "—",
          mo, matCost: 0, total: mo, hrsEst: 0, hrsReal: hrs,
          revenue: 0, rentabilidad: 0,
          utilization: util,
          count: b.assigns.length,
        };
      }).sort((a, b) => b.mo - a.mo);
    }

    if (reportType === "cliente") {
      const byClient = {};
      cityProjects.forEach(p => {
        const key = p.client_name || "Sin cliente";
        if (!byClient[key]) byClient[key] = { name: key, projectIds: [] };
        byClient[key].projectIds.push(p.id);
      });
      return Object.values(byClient).map(c => {
        const aList = [].concat(...c.projectIds.map(id => assignsByProj[id] || []));
        const mList = [].concat(...c.projectIds.map(id => matsByProj[id] || []));
        const sList = [].concat(...c.projectIds.map(id => stagesByProj[id] || []));
        const mo = aList.reduce((s, a) => s + (a.cost_day || 0), 0);
        const matCost = mList.reduce((s, m) => s + (m.cost_real || 0), 0);
        const total = mo + matCost;
        const hrsEst = sList.reduce((s, st) => s + (st.hours_estimated || 0), 0);
        const hrsReal = sList.reduce((s, st) => s + (st.hours_real || 0), 0);
        const revenue = c.projectIds.reduce((s, id) => s + (projMap[id]?.revenue || 0), 0);
        return {
          key: c.name,
          label: c.name,
          extra: `${c.projectIds.length} proyecto(s)`,
          mo, matCost, total, hrsEst, hrsReal,
          revenue, rentabilidad: revenue - total,
          count: c.projectIds.length,
        };
      }).sort((a, b) => b.total - a.total);
    }

    if (reportType === "city") {
      const byCity = {};
      projects.forEach(p => {
        const key = p.city || "Sin ciudad";
        if (city && key.toLowerCase() !== city.toLowerCase()) return;
        if (!byCity[key]) byCity[key] = { name: key, projectIds: [] };
        byCity[key].projectIds.push(p.id);
      });
      return Object.values(byCity).map(c => {
        const aList = [].concat(...c.projectIds.map(id => assignsByProj[id] || []));
        const mList = [].concat(...c.projectIds.map(id => matsByProj[id] || []));
        const sList = [].concat(...c.projectIds.map(id => stagesByProj[id] || []));
        const mo = aList.reduce((s, a) => s + (a.cost_day || 0), 0);
        const matCost = mList.reduce((s, m) => s + (m.cost_real || 0), 0);
        const total = mo + matCost;
        const hrsEst = sList.reduce((s, st) => s + (st.hours_estimated || 0), 0);
        const hrsReal = sList.reduce((s, st) => s + (st.hours_real || 0), 0);
        const revenue = c.projectIds.reduce((s, id) => s + (projMap[id]?.revenue || 0), 0);
        const active = c.projectIds.filter(id => projMap[id]?.status !== "finalizado").length;
        const done = c.projectIds.filter(id => projMap[id]?.status === "finalizado").length;
        const delayed = c.projectIds.filter(id => ["retraso_menor", "retraso_critico"].includes(projMap[id]?.status)).length;
        return {
          key: c.name,
          label: c.name,
          extra: `${c.projectIds.length} proyecto(s)`,
          mo, matCost, total, hrsEst, hrsReal,
          revenue, rentabilidad: revenue - total,
          count: c.projectIds.length, active, done, delayed,
        };
      }).sort((a, b) => b.total - a.total);
    }

    if (reportType === "etapa") {
      const byStageName = {};
      stages.forEach(s => {
        const proj = projMap[s.project_id];
        if (!proj) return;
        if (city && (proj.city || "").toLowerCase() !== city.toLowerCase()) return;
        const dateRef = s.start_date || s.end_date;
        if (dateFrom && dateTo && !inRange(dateRef, dateFrom, dateTo)) return;
        const key = s.name || "Sin nombre";
        if (!byStageName[key]) byStageName[key] = { name: key, stageIds: [], projectIds: new Set() };
        byStageName[key].stageIds.push(s);
        byStageName[key].projectIds.add(s.project_id);
      });
      return Object.values(byStageName).map(c => {
        const projectIdsArr = Array.from(c.projectIds);
        const aList = [].concat(...projectIdsArr.map(id => (assignsByProj[id] || []).filter(a => inRange(a.date, dateFrom, dateTo))));
        const mList = [].concat(...projectIdsArr.map(id => matsByProj[id] || []));
        const mo = aList.reduce((s, a) => s + (a.cost_day || 0), 0);
        const matCost = mList.reduce((s, m) => s + (m.cost_real || 0), 0);
        const total = mo + matCost;
        const hrsEst = c.stageIds.reduce((s, st) => s + (st.hours_estimated || 0), 0);
        const hrsReal = c.stageIds.reduce((s, st) => s + (st.hours_real || 0), 0);
        return {
          key: c.name,
          label: c.name,
          extra: `${c.stageIds.length} etapa(s) · ${projectIdsArr.length} proyecto(s)`,
          mo, matCost, total, hrsEst, hrsReal,
          count: c.stageIds.length,
        };
      }).sort((a, b) => b.total - a.total);
    }

    return [];
  }, [reportType, dateFrom, dateTo, city, cityProjects, projects, stages, assigns, materials, techMap, projMap, workingDays]);

  // Totales
  const totals = useMemo(() => {
    const mo = rows.reduce((s, r) => s + (r.mo || 0), 0);
    const matCost = rows.reduce((s, r) => s + (r.matCost || 0), 0);
    const total = rows.reduce((s, r) => s + (r.total || 0), 0);
    const hrsEst = rows.reduce((s, r) => s + (r.hrsEst || 0), 0);
    const hrsReal = rows.reduce((s, r) => s + (r.hrsReal || 0), 0);
    const revenue = rows.reduce((s, r) => s + (r.revenue || 0), 0);
    return { mo, matCost, total, hrsEst, hrsReal, revenue, rentabilidad: revenue - total };
  }, [rows]);

  const labelCol = REPORT_TYPES.find(r => r.value === reportType)?.label.replace("Por ", "");
  const extraLabel = {
    proyecto: "Cliente", bider: "Ciudad", cliente: "Proyectos",
    city: "Proyectos", etapa: "Detalle",
  }[reportType];

  function buildExportData() {
    const headers = [labelCol, extraLabel, "Costo MO", "Costo Materiales", "Costo Total", "Hrs Estimadas", "Hrs Reales"];
    if (reportType === "proyecto") headers.push("Revenue", "Rentabilidad", "Status");
    if (reportType === "cliente")  headers.push("Revenue", "Rentabilidad");
    if (reportType === "city")     headers.push("Revenue", "Rentabilidad", "Activos", "Terminados", "Retrasados");
    if (reportType === "bider")    headers.push("Asignaciones", "% Utilización");
    if (reportType === "etapa")    headers.push("Etapas");

    const dataRows = rows.map(r => {
      const cells = [
        r.label || "",
        String(r.extra || ""),
        Number((r.mo || 0).toFixed(2)),
        Number((r.matCost || 0).toFixed(2)),
        Number((r.total || 0).toFixed(2)),
        r.hrsEst || 0,
        r.hrsReal || 0,
      ];
      if (reportType === "proyecto") cells.push(Number((r.revenue || 0).toFixed(2)), Number((r.rentabilidad || 0).toFixed(2)), STATUS_LABEL[r.status] || r.status || "");
      if (reportType === "cliente")  cells.push(Number((r.revenue || 0).toFixed(2)), Number((r.rentabilidad || 0).toFixed(2)));
      if (reportType === "city")     cells.push(Number((r.revenue || 0).toFixed(2)), Number((r.rentabilidad || 0).toFixed(2)), r.active || 0, r.done || 0, r.delayed || 0);
      if (reportType === "bider")    cells.push(r.count || 0, `${Math.round((r.utilization || 0) * 100)}%`);
      if (reportType === "etapa")    cells.push(r.count || 0);
      return cells;
    });

    // Fila de totales
    const totalRow = ["TOTAL", "", totals.mo.toFixed(2), totals.matCost.toFixed(2), totals.total.toFixed(2), totals.hrsEst, totals.hrsReal];
    if (reportType === "proyecto" || reportType === "cliente" || reportType === "city") {
      totalRow.push(totals.revenue.toFixed(2), totals.rentabilidad.toFixed(2));
    }
    if (reportType === "city") totalRow.push("", "", "");
    dataRows.push(totalRow);

    return { headers, dataRows };
  }

  function exportCSV() {
    const { headers, dataRows } = buildExportData();
    const esc = v => `"${String(v).replace(/"/g, '""')}"`;
    const lines = [headers.join(",")];
    dataRows.forEach(r => {
      lines.push(r.map(c => {
        if (typeof c === "number") return c.toFixed(2);
        if (/^-?\d+(\.\d+)?$/.test(String(c))) return c;
        return esc(c);
      }).join(","));
    });
    const csv = "\uFEFF" + lines.join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reporte_ops_${reportType}_${todayStr()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function exportExcel() {
    const { headers, dataRows } = buildExportData();
    exportExcel(`reporte_ops_${reportType}_${todayStr()}`, headers, dataRows);
  }

  async function exportPDFReport() {
    const { headers, dataRows } = buildExportData();
    const reportLabel = REPORT_TYPES.find(r => r.value === reportType)?.label || reportType;
    await exportPDF(
      `${reportLabel} · ${dateFrom || "Inicio"} → ${dateTo || "Fin"}${city ? " · " + city : ""}`,
      headers,
      dataRows,
      `reporte_ops_${reportType}_${todayStr()}`
    );
  }

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      {!embedded && <AdminSidebar />}
      <main className={embedded ? "flex-1 overflow-auto" : "flex-1 md:ml-[220px] pt-16 md:pt-0 overflow-auto"}>
        {/* Header */}
        <div className="bg-white border-b border-gray-100 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold" style={{ color: "#013144" }}>Reportes operativos</h1>
            <p className="text-sm text-gray-500 mt-0.5">Agrega costos, horas y rentabilidad por dimensión. Exporta a CSV.</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={exportCSV} disabled={rows.length === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-40"
              style={{ backgroundColor: "#FFCC16", color: "#013144" }}>
              <Download className="w-4 h-4" /> CSV
            </button>
            <button onClick={exportExcel} disabled={rows.length === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-40 bg-green-600 text-white hover:bg-green-700">
              <FileSpreadsheet className="w-4 h-4" /> Excel
            </button>
            <button onClick={exportPDFReport} disabled={rows.length === 0}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-40 bg-red-600 text-white hover:bg-red-700">
              <FileText className="w-4 h-4" /> PDF
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="px-6 py-4 bg-white border-b border-gray-100 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Tipo de reporte</label>
            <select value={reportType} onChange={e => setReportType(e.target.value)} className={INPUT}>
              {REPORT_TYPES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Desde</label>
            <input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className={INPUT} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Hasta</label>
            <input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className={INPUT} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Ciudad</label>
            <select value={city} onChange={e => setCity(e.target.value)} className={INPUT}>
              <option value="">Todas</option>
              {cities.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <span className="ml-auto text-xs text-gray-400 self-center">{rows.length} fila(s)</span>
        </div>

        {/* Table */}
        <div className="px-6 py-5">
          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
                    <th className="text-left px-4 py-3 font-semibold">{labelCol}</th>
                    <th className="text-left px-4 py-3 font-semibold">{extraLabel}</th>
                    <th className="text-right px-4 py-3 font-semibold">Costo MO</th>
                    <th className="text-right px-4 py-3 font-semibold">Costo Materiales</th>
                    <th className="text-right px-4 py-3 font-semibold">Costo Total</th>
                    <th className="text-right px-4 py-3 font-semibold">Hrs Est.</th>
                    <th className="text-right px-4 py-3 font-semibold">Hrs Real</th>
                    {reportType === "proyecto" && <>
                      <th className="text-right px-4 py-3 font-semibold">Revenue</th>
                      <th className="text-right px-4 py-3 font-semibold">Rentab.</th>
                      <th className="text-left px-4 py-3 font-semibold">Status</th>
                    </>}
                    {reportType === "cliente" && <>
                      <th className="text-right px-4 py-3 font-semibold">Revenue</th>
                      <th className="text-right px-4 py-3 font-semibold">Rentab.</th>
                    </>}
                    {reportType === "city" && <>
                      <th className="text-right px-4 py-3 font-semibold">Revenue</th>
                      <th className="text-right px-4 py-3 font-semibold">Rentab.</th>
                      <th className="text-center px-2 py-3 font-semibold">Activos</th>
                      <th className="text-center px-2 py-3 font-semibold">Terminados</th>
                      <th className="text-center px-2 py-3 font-semibold">Retrasados</th>
                    </>}
                    {reportType === "bider" && <>
                      <th className="text-center px-2 py-3 font-semibold">Asig.</th>
                      <th className="text-right px-4 py-3 font-semibold">% Util.</th>
                    </>}
                    {reportType === "etapa" && <th className="text-center px-2 py-3 font-semibold">Etapas</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr><td colSpan={20} className="text-center py-10 text-gray-400">Sin datos para los filtros seleccionados.</td></tr>
                  ) : rows.map(r => {
                    const util = r.utilization || 0;
                    const utilColor = util < 0.4 ? "#2E9E5B" : util > 1 ? "#E03131" : "#013144";
                    const rentColor = (r.rentabilidad || 0) < 0 ? "#E03131" : "#013144";
                    return (
                      <tr key={r.key} className="border-t border-gray-50 hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-2.5 font-medium text-gray-800">{r.label}</td>
                        <td className="px-4 py-2.5 text-gray-500 text-xs">{r.extra || "—"}</td>
                        <td className="px-4 py-2.5 text-right text-gray-700">{fmt(r.mo)}</td>
                        <td className="px-4 py-2.5 text-right text-gray-700">{fmt(r.matCost)}</td>
                        <td className="px-4 py-2.5 text-right font-semibold" style={{ color: "#013144" }}>{fmt(r.total)}</td>
                        <td className="px-4 py-2.5 text-right text-gray-500">{r.hrsEst || "—"}</td>
                        <td className="px-4 py-2.5 text-right text-gray-500">{r.hrsReal || "—"}</td>
                        {reportType === "proyecto" && <>
                          <td className="px-4 py-2.5 text-right text-gray-700">{fmt(r.revenue)}</td>
                          <td className="px-4 py-2.5 text-right font-semibold" style={{ color: rentColor }}>{fmt(r.rentabilidad)}</td>
                          <td className="px-4 py-2.5">
                            <span className="px-2 py-0.5 rounded text-xs font-bold"
                              style={{ backgroundColor: STATUS_COLOR[r.status] || "#868E96", color: r.status === "riesgo" ? "#013144" : "#fff" }}>
                              {STATUS_LABEL[r.status] || r.status || "—"}
                            </span>
                          </td>
                        </>}
                        {reportType === "cliente" && <>
                          <td className="px-4 py-2.5 text-right text-gray-700">{fmt(r.revenue)}</td>
                          <td className="px-4 py-2.5 text-right font-semibold" style={{ color: rentColor }}>{fmt(r.rentabilidad)}</td>
                        </>}
                        {reportType === "city" && <>
                          <td className="px-4 py-2.5 text-right text-gray-700">{fmt(r.revenue)}</td>
                          <td className="px-4 py-2.5 text-right font-semibold" style={{ color: rentColor }}>{fmt(r.rentabilidad)}</td>
                          <td className="px-2 py-2.5 text-center text-gray-600">{r.active || 0}</td>
                          <td className="px-2 py-2.5 text-center text-gray-600">{r.done || 0}</td>
                          <td className="px-2 py-2.5 text-center" style={{ color: (r.delayed || 0) > 0 ? "#E03131" : "#6B7280" }}>{r.delayed || 0}</td>
                        </>}
                        {reportType === "bider" && <>
                          <td className="px-2 py-2.5 text-center text-gray-600">{r.count || 0}</td>
                          <td className="px-4 py-2.5 text-right font-bold" style={{ color: utilColor }}>{Math.round(util * 100)}%</td>
                        </>}
                        {reportType === "etapa" && <td className="px-2 py-2.5 text-center text-gray-600">{r.count || 0}</td>}
                      </tr>
                    );
                  })}
                </tbody>
                {rows.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-gray-200 bg-gray-50 font-bold">
                      <td className="px-4 py-3 text-gray-700" colSpan={2}>TOTAL</td>
                      <td className="px-4 py-3 text-right" style={{ color: "#013144" }}>{fmt(totals.mo)}</td>
                      <td className="px-4 py-3 text-right" style={{ color: "#013144" }}>{fmt(totals.matCost)}</td>
                      <td className="px-4 py-3 text-right text-base" style={{ color: "#013144" }}>{fmt(totals.total)}</td>
                      <td className="px-4 py-3 text-right text-gray-600">{totals.hrsEst}</td>
                      <td className="px-4 py-3 text-right text-gray-600">{totals.hrsReal}</td>
                      {(reportType === "proyecto" || reportType === "cliente" || reportType === "city") && <>
                        <td className="px-4 py-3 text-right text-gray-700">{fmt(totals.revenue)}</td>
                        <td className="px-4 py-3 text-right" style={{ color: totals.rentabilidad < 0 ? "#E03131" : "#013144" }}>{fmt(totals.rentabilidad)}</td>
                        {reportType === "city" && <td colSpan={3} />}
                        {reportType === "proyecto" && <td />}
                      </>}
                      {(reportType === "bider" || reportType === "etapa") && <td colSpan={reportType === "bider" ? 2 : 1} />}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          <p className="mt-3 text-xs text-gray-400">Los reportes pueden exportarse a CSV, Excel y PDF con los filtros aplicados.</p>
        </div>
      </main>
    </div>
  );
}