import React, { useState, useMemo, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { STATUS_COLOR } from "./opsCalendarUtils";

const STATUS_LABEL = {
  programado: "Programado",
  en_tiempo: "En tiempo",
  riesgo: "Riesgo",
  retraso_menor: "Retraso menor",
  retraso_critico: "Retraso crítico",
  espera_material: "Espera material",
  finalizado: "Finalizado",
};

function daysBetween(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 86400000);
}
function addDays(dateStr, n) {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}
function hasCycle(stages, stageId, newDepends) {
  const graph = {};
  for (const s of stages) {
    const deps = s.id === stageId ? (newDepends || "") : (s.depends_on || "");
    graph[s.id] = (deps || "").split(",").map(x => x.trim()).filter(Boolean);
  }
  const visited = {};
  const stack = {};
  function visit(id) {
    if (stack[id]) return true;
    if (visited[id]) return false;
    visited[id] = true;
    stack[id] = true;
    for (const dep of graph[id] || []) {
      if (visit(dep)) return true;
    }
    stack[id] = false;
    return false;
  }
  return visit(stageId);
}

export default function GanttChart({ stages, project }) {
  const queryClient = useQueryClient();
  const [dragState, setDragState] = useState(null);

  const sortedStages = useMemo(() => {
    return [...stages].sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
  }, [stages]);

  const { rangeStart, totalDays } = useMemo(() => {
    if (sortedStages.length === 0) {
      const today = new Date();
      const start = new Date(today); start.setDate(start.getDate() - 7);
      const end = new Date(today); end.setDate(end.getDate() + 30);
      return { rangeStart: start.toISOString().slice(0,10), totalDays: 37 };
    }
    let min = sortedStages[0].start_date;
    let max = sortedStages[0].end_date;
    for (const s of sortedStages) {
      if (s.start_date && s.start_date < min) min = s.start_date;
      if (s.end_date && s.end_date > max) max = s.end_date;
    }
    const ms = new Date(min); ms.setDate(ms.getDate() - 2);
    const me = new Date(max); me.setDate(me.getDate() + 2);
    return { rangeStart: ms.toISOString().slice(0, 10), totalDays: daysBetween(ms.toISOString().slice(0,10), me.toISOString().slice(0,10)) + 1 };
  }, [sortedStages]);

  const DAY_PX = 38;
  const ROW_H = 44;
  const LABEL_W = 200;

  function dateToX(dateStr) {
    return daysBetween(rangeStart, dateStr) * DAY_PX;
  }

  async function auditStage(stageId, field, oldVal, newVal) {
    const user = await base44.auth.me().catch(() => null);
    await base44.entities.OpAuditLog.create({
      entity: "OpStage",
      entity_id: stageId,
      action: "move",
      field,
      old_value: String(oldVal || ""),
      new_value: String(newVal || ""),
      actor: user?.full_name || user?.email || "usuario",
      city: project?.city || "",
      timestamp: new Date().toISOString(),
    }).catch(() => {});
  }

  async function handleStageUpdate(stage, newStart, newEnd) {
    const oldStart = stage.start_date;
    const oldEnd = stage.end_date;
    try {
      await base44.entities.OpStage.update(stage.id, { start_date: newStart, end_date: newEnd });
      if (oldStart !== newStart) await auditStage(stage.id, "start_date", oldStart, newStart);
      if (oldEnd !== newEnd) await auditStage(stage.id, "end_date", oldEnd, newEnd);
      await base44.functions.invoke("recalcularEstado", { admin: true });
      queryClient.invalidateQueries(["OpStage", project?.id]);
      queryClient.invalidateQueries(["OpProject"]);
    } catch (e) { console.error("update stage", e); }
  }

  async function handleDependChange(stage, newDependsStr) {
    const deps = newDependsStr.split(",").map(s => s.trim()).filter(Boolean);
    if (hasCycle(stages, stage.id, deps.join(","))) {
      alert("No se puede agregar: formaría un ciclo de dependencia.");
      return;
    }
    try {
      await base44.entities.OpStage.update(stage.id, { depends_on: deps.join(",") });
      await auditStage(stage.id, "depends_on", stage.depends_on || "", deps.join(","));
      queryClient.invalidateQueries(["OpStage", project?.id]);
    } catch (e) { console.error("update deps", e); }
  }

  function onBarMouseDown(e, stage, mode) {
    e.stopPropagation();
    e.preventDefault();
    setDragState({
      stage, mode,
      startX: e.clientX,
      origStart: stage.start_date,
      origEnd: stage.end_date,
    });
  }

  function onMouseMove(e) {
    if (!dragState) return;
    const deltaDays = Math.round((e.clientX - dragState.startX) / DAY_PX);
    let newStart = dragState.origStart;
    let newEnd = dragState.origEnd;
    if (dragState.mode === "move") {
      newStart = addDays(dragState.origStart, deltaDays);
      newEnd = addDays(dragState.origEnd, deltaDays);
    } else if (dragState.mode === "resize-left") {
      newStart = addDays(dragState.origStart, deltaDays);
      if (newStart > newEnd) newStart = newEnd;
    } else if (dragState.mode === "resize-right") {
      newEnd = addDays(dragState.origEnd, deltaDays);
      if (newEnd < newStart) newEnd = newStart;
    }
    setDragState({ ...dragState, previewStart: newStart, previewEnd: newEnd });
  }

  function onMouseUp() {
    if (!dragState) return;
    const { stage, previewStart, previewEnd } = dragState;
    setDragState(null);
    if (previewStart && previewEnd) handleStageUpdate(stage, previewStart, previewEnd);
  }

  useEffect(() => {
    if (!dragState) return;
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [dragState]);

  const headerDays = useMemo(() => {
    const arr = [];
    for (let i = 0; i < totalDays; i++) arr.push(addDays(rangeStart, i));
    return arr;
  }, [rangeStart, totalDays]);

  if (sortedStages.length === 0) {
    return (
      <div className="bg-white rounded-xl p-8 text-center text-gray-500 text-sm">
        No hay etapas. Usa "Aplicar plantilla" para generarlas.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="overflow-x-auto" onMouseUp={onMouseUp}>
        <div style={{ minWidth: LABEL_W + totalDays * DAY_PX + 40 }}>
          {/* Header */}
          <div className="flex sticky top-0 bg-gray-50 border-b border-gray-100 z-10">
            <div className="sticky left-0 bg-gray-50 border-r border-gray-100 px-3 py-2 text-xs font-semibold text-gray-500" style={{ width: LABEL_W }}>Etapa</div>
            <div className="flex">
              {headerDays.map(d => {
                const dt = new Date(d);
                const isWeekend = dt.getDay() === 0 || dt.getDay() === 6;
                return (
                  <div key={d} className="text-center text-[10px] py-2 border-r border-gray-50"
                    style={{ width: DAY_PX, color: isWeekend ? "#9CA3AF" : "#6B7280", backgroundColor: isWeekend ? "#F9FAFB" : "transparent" }}>
                    <div className="font-semibold">{dt.getDate()}</div>
                    <div>{["D","L","M","M","J","V","S"][dt.getDay()]}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Filas */}
          <div className="relative" style={{ height: sortedStages.length * ROW_H }}>
            {/* Grid fondo */}
            <div className="absolute inset-0 flex">
              <div className="sticky left-0 bg-white" style={{ width: LABEL_W }} />
              <div className="flex">
                {headerDays.map(d => {
                  const dt = new Date(d);
                  const isWeekend = dt.getDay() === 0 || dt.getDay() === 6;
                  return <div key={d} className="border-r border-gray-50" style={{ width: DAY_PX, backgroundColor: isWeekend ? "#F9FAFB" : "transparent" }} />;
                })}
              </div>
            </div>

            {/* Líneas de dependencia */}
            <svg className="absolute pointer-events-none"
              style={{ left: LABEL_W, top: 0, width: totalDays * DAY_PX, height: sortedStages.length * ROW_H }}>
              {sortedStages.map((s, rowIdx) => {
                if (!s.depends_on) return null;
                const deps = s.depends_on.split(",").map(x => x.trim()).filter(Boolean);
                return deps.map(depId => {
                  const depStage = sortedStages.find(x => x.id === depId);
                  if (!depStage) return null;
                  const depRow = sortedStages.indexOf(depStage);
                  const x1 = dateToX(depStage.end_date) + DAY_PX / 2;
                  const y1 = depRow * ROW_H + ROW_H / 2;
                  const x2 = dateToX(s.start_date);
                  const y2 = rowIdx * ROW_H + ROW_H / 2;
                  const midX = Math.max(x1 + 8, x2 - 12);
                  return (
                    <path key={`${s.id}-${depId}`} d={`M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`}
                      stroke="#94A3B8" strokeWidth={1.5} fill="none" markerEnd="url(#arrow)" />
                  );
                });
              })}
              <defs>
                <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                  <path d="M0,0 L6,3 L0,6 Z" fill="#94A3B8" />
                </marker>
              </defs>
            </svg>

            {/* Etiquetas + barras */}
            {sortedStages.map((s, rowIdx) => {
              const preview = dragState?.stage?.id === s.id ? dragState : null;
              const startD = preview?.previewStart || s.start_date;
              const endD = preview?.previewEnd || s.end_date;
              const x = dateToX(startD);
              const w = Math.max(DAY_PX, (daysBetween(startD, endD) + 1) * DAY_PX);
              const bg = STATUS_COLOR[s.status] || "#868E96";
              const isLight = s.status === "riesgo";
              return (
                <div key={s.id} className="relative" style={{ height: ROW_H }}>
                  <div className="sticky left-0 absolute bg-white border-r border-gray-100 px-3 flex items-center text-xs font-medium text-gray-700 truncate"
                    style={{ width: LABEL_W, height: ROW_H, zIndex: 5 }} title={s.name}>
                    <span className="truncate">{s.order_index + 1}. {s.name}</span>
                  </div>
                  <div className="absolute rounded flex items-center px-2 select-none"
                    style={{
                      left: LABEL_W + x, top: rowIdx * ROW_H + 6, width: w, height: ROW_H - 12,
                      backgroundColor: bg, color: isLight ? "#013144" : "#fff",
                      border: s.is_critical ? "3px solid #013144" : "none",
                      cursor: dragState?.mode === "move" ? "grabbing" : "grab",
                      zIndex: 6, boxShadow: preview ? "0 4px 12px rgba(0,0,0,0.2)" : "0 1px 3px rgba(0,0,0,0.1)",
                    }}
                    onMouseDown={(e) => onBarMouseDown(e, s, "move")} title={`${s.name} — ${startD} → ${endD}`}>
                    <span className="text-[11px] font-semibold truncate pointer-events-none">{s.name}</span>
                    <div className="absolute left-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-black/20"
                      onMouseDown={(e) => onBarMouseDown(e, s, "resize-left")} />
                    <div className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-black/20"
                      onMouseDown={(e) => onBarMouseDown(e, s, "resize-right")} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Dependencias editables */}
      <div className="border-t border-gray-100 p-4">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">Dependencias</h3>
        <div className="space-y-2">
          {sortedStages.map(s => {
            const deps = (s.depends_on || "").split(",").map(x => x.trim()).filter(Boolean);
            const depNames = deps.map(id => {
              const ds = stages.find(x => x.id === id);
              return ds ? ds.name : "?";
            });
            return (
              <div key={s.id} className="flex items-center gap-3 text-sm">
                <span className="font-medium text-gray-700 w-48 truncate">{s.order_index + 1}. {s.name}</span>
                <span className="text-gray-400">depende de:</span>
                <select multiple value={deps}
                  onChange={(e) => {
                    const selected = Array.from(e.target.selectedOptions).map(o => o.value);
                    handleDependChange(s, selected.join(","));
                  }}
                  className="flex-1 border border-gray-200 rounded px-2 py-1 text-xs min-h-[60px]">
                  {sortedStages.filter(x => x.id !== s.id).map(x => (
                    <option key={x.id} value={x.id}>{x.order_index + 1}. {x.name}</option>
                  ))}
                </select>
                <span className="text-xs text-gray-400 w-48 truncate">
                  {depNames.length ? depNames.join(", ") : "—"}
                </span>
              </div>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-3 text-xs text-gray-500">
          {Object.entries(STATUS_LABEL).map(([k, v]) => (
            <span key={k} className="flex items-center gap-1">
              <span className="w-3 h-3 rounded" style={{ backgroundColor: STATUS_COLOR[k] || "#868E96" }} />
              {v}
            </span>
          ))}
          <span className="flex items-center gap-1">
            <span className="w-3 h-3 rounded border-[3px] border-[#013144]" />
            Etapa crítica
          </span>
        </div>
      </div>
    </div>
  );
}