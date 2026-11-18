import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import AdminSidebar from "@/components/AdminSidebar";
import { formatearFecha } from "@/components/ops/fechaUtils";
import {
  Search, Plus, Pencil, Trash2, ArrowRight, Move, UserCog,
  CheckCircle2, Eye, Lock, History,
} from "lucide-react";

const ACTION_META = {
  create:          { icon: Plus,       color: "#2E9E5B", label: "Creación" },
  update:          { icon: Pencil,     color: "#1E6F92", label: "Actualización" },
  delete_request:  { icon: Trash2,     color: "#E03131", label: "Solicitud de borrado" },
  move:            { icon: Move,       color: "#7048E8", label: "Movimiento" },
  assign:          { icon: UserCog,    color: "#F08C00", label: "Asignación" },
  status_change:   { icon: CheckCircle2, color: "#FFCC16", label: "Cambio de status" },
};

const INPUT = "border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-yellow-300";
const todayStr = () => new Date().toISOString().slice(0, 10);

function inRange(dateStr, from, to) {
  if (!dateStr) return false;
  const d = dateStr.slice(0, 10);
  if (from && d < from) return false;
  if (to && d > to) return false;
  return true;
}

export default function OpsAudit() {
  const [filters, setFilters] = useState({
    entity: "", city: "", actor: "", from: "", to: todayStr(), q: "",
  });

  const { data: logs = [] } = useQuery({
    queryKey: ["OpAuditLog"],
    queryFn: () => base44.entities.OpAuditLog.filter({}),
  });

  const entities = useMemo(() => Array.from(new Set(logs.map(l => l.entity).filter(Boolean))).sort(), [logs]);
  const cities = useMemo(() => Array.from(new Set(logs.map(l => l.city).filter(Boolean))).sort(), [logs]);
  const actors = useMemo(() => Array.from(new Set(logs.map(l => l.actor).filter(Boolean))).sort(), [logs]);

  const filtered = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return logs
      .filter(l => {
        if (filters.entity && l.entity !== filters.entity) return false;
        if (filters.city && l.city !== filters.city) return false;
        if (filters.actor && l.actor !== filters.actor) return false;
        if (filters.from || filters.to) {
          if (!inRange(l.timestamp, filters.from, filters.to)) return false;
        }
        if (q) {
          const hay = [l.entity, l.entity_id, l.field, l.old_value, l.new_value, l.actor, l.city, l.action]
            .map(v => (v || "").toString().toLowerCase()).join(" ");
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (b.timestamp || "").localeCompare(a.timestamp || ""));
  }, [logs, filters]);

  const set = (k, v) => setFilters(f => ({ ...f, [k]: v }));

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <main className="flex-1 md:ml-[220px] pt-16 md:pt-0 overflow-auto">
        {/* Header */}
        <div className="bg-white border-b border-gray-100 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold flex items-center gap-2" style={{ color: "#013144" }}>
              <History className="w-5 h-5" /> Auditoría · Bitácora de cambios
            </h1>
            <p className="text-sm text-gray-500 mt-0.5 flex items-center gap-1">
              <Lock className="w-3 h-3" /> Solo lectura · No se edita ni se borra.
            </p>
          </div>
          <span className="text-xs text-gray-400">{filtered.length} evento(s)</span>
        </div>

        {/* Filters */}
        <div className="px-6 py-4 bg-white border-b border-gray-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Entidad</label>
            <select value={filters.entity} onChange={e => set("entity", e.target.value)} className={INPUT}>
              <option value="">Todas</option>
              {entities.map(en => <option key={en} value={en}>{en}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Ciudad</label>
            <select value={filters.city} onChange={e => set("city", e.target.value)} className={INPUT}>
              <option value="">Todas</option>
              {cities.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Actor</label>
            <select value={filters.actor} onChange={e => set("actor", e.target.value)} className={INPUT}>
              <option value="">Todos</option>
              {actors.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Búsqueda</label>
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input value={filters.q} onChange={e => set("q", e.target.value)}
                placeholder="entity, campo, valor, actor…"
                className={`${INPUT} pl-8`} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Desde</label>
            <input type="date" value={filters.from} onChange={e => set("from", e.target.value)} className={INPUT} />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">Hasta</label>
            <input type="date" value={filters.to} onChange={e => set("to", e.target.value)} className={INPUT} />
          </div>
          <div className="flex items-end">
            <button onClick={() => setFilters({ entity: "", city: "", actor: "", from: "", to: todayStr(), q: "" })}
              className="px-3 py-1.5 rounded-lg text-sm font-semibold border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors">
              Limpiar filtros
            </button>
          </div>
        </div>

        {/* Timeline */}
        <div className="px-6 py-6">
          {filtered.length === 0 ? (
            <div className="bg-white rounded-xl border border-gray-100 py-16 text-center">
              <Eye className="w-10 h-10 text-gray-300 mx-auto mb-3" />
              <p className="text-gray-400 text-sm">Sin eventos para los filtros seleccionados.</p>
            </div>
          ) : (
            <ol className="relative border-l-2 border-gray-200 ml-3 space-y-1">
              {filtered.map(log => {
                const meta = ACTION_META[log.action] || { icon: Eye, color: "#868E96", label: log.action || "Evento" };
                const Icon = meta.icon;
                return (
                  <li key={log.id} className="ml-6 pb-5">
                    <span className="absolute -left-[13px] flex items-center justify-center w-6 h-6 rounded-full ring-4 ring-white"
                      style={{ backgroundColor: meta.color }}>
                      <Icon className="w-3 h-3 text-white" />
                    </span>
                    <div className="bg-white rounded-lg border border-gray-100 shadow-sm px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2 py-0.5 rounded font-bold text-white"
                          style={{ backgroundColor: meta.color }}>
                          {meta.label}
                        </span>
                        <span className="font-semibold text-gray-700">{log.entity}</span>
                        {log.entity_id && (
                          <span className="text-gray-400 font-mono">#{log.entity_id.slice(-6)}</span>
                        )}
                        {log.city && (
                          <span className="text-gray-400">· {log.city}</span>
                        )}
                        <span className="ml-auto text-gray-400">
                          {formatearFecha(log.timestamp, true)}
                        </span>
                      </div>

                      <div className="mt-2 flex items-center gap-2 text-sm">
                        {log.field && (
                          <span className="text-gray-500">
                            Campo: <span className="font-semibold text-gray-700">{log.field}</span>
                          </span>
                        )}
                        {(log.old_value != null && log.old_value !== "") && (
                          <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-600 text-xs font-mono">
                            {String(log.old_value)}
                          </span>
                        )}
                        {log.old_value != null && log.old_value !== "" && (
                          <ArrowRight className="w-3.5 h-3.5 text-gray-400" />
                        )}
                        {log.new_value != null && log.new_value !== "" && (
                          <span className="px-2 py-0.5 rounded text-xs font-mono text-white"
                            style={{ backgroundColor: meta.color }}>
                            {String(log.new_value)}
                          </span>
                        )}
                      </div>

                      {log.actor && (
                        <div className="mt-2 text-xs text-gray-400 flex items-center gap-1">
                          <UserCog className="w-3 h-3" /> Actor: <span className="font-medium text-gray-600">{log.actor}</span>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </main>
    </div>
  );
}