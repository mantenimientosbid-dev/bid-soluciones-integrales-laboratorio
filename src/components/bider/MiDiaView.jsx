import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import confetti from "canvas-confetti";
import { CalendarCheck, Loader2, CheckCircle2, PlayCircle, Clock, Building2, Zap, Sparkles, Trophy, Star, ClipboardList } from "lucide-react";
import { nivelFromPuntos, LEVELS } from "@/lib/productividad";
import JobCard from "./JobCard";
import DaySummary from "./DaySummary";

// El estado "En progreso / Hecha" del bider se basa en el PROGRESO manual de la etapa
// (progress > 0 = en progreso; status finalizado = hecha), NO en el status auto-calculado
// por fechas (en_tiempo/riesgo/...) que ya refleja Operaciones. Así el botón "En progreso"
// sí cambia estado y color al tocarlo, y persiste (recalcularEstado no toca el progress).

function Celebration({ data, onClose }) {
  const isAdelantar = data.type === "adelantar";
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-6" onClick={onClose}>
      <div className="bg-white rounded-3xl p-6 max-w-xs w-full text-center" onClick={e => e.stopPropagation()}>
        {isAdelantar
          ? <Trophy className="w-14 h-14 mx-auto mb-2" style={{ color: "#FFCC16" }} />
          : <Star className="w-12 h-12 mx-auto mb-2" style={{ color: "#FFCC16" }} />}
        <p className="text-xl font-extrabold" style={{ color: "#013144" }}>
          {isAdelantar ? "¡Adelantaste!" : "¡+1 punto!"}
        </p>
        <p className="text-sm text-gray-600 mt-1 truncate">{data.stage}</p>
        {isAdelantar ? (
          <>
            <div className="flex justify-center gap-3 mt-3">
              <div className="rounded-xl px-3 py-2" style={{ backgroundColor: "#FFF7E0" }}>
                <p className="text-lg font-extrabold" style={{ color: "#C2410C" }}>+${data.bonus}</p>
                <p className="text-[10px] text-gray-500">Extra</p>
              </div>
              <div className="rounded-xl px-3 py-2" style={{ backgroundColor: "#EFF6FF" }}>
                <p className="text-lg font-extrabold" style={{ color: "#1D4ED8" }}>+{data.points} pts</p>
                <p className="text-[10px] text-gray-500">Productividad</p>
              </div>
            </div>
            <p className="text-xs text-gray-400 mt-3">Total: {data.newPoints} pts · Nivel {data.level}</p>
          </>
        ) : null}
        <button onClick={onClose} className="mt-4 w-full py-3 rounded-xl font-bold text-white"
          style={{ backgroundColor: "#013144", minHeight: 48 }}>¡Genial!</button>
      </div>
    </div>
  );
}

export default function MiDiaView({ jobs = [], onOpenJob, daySummary, onNextJob }) {
  const queryClient = useQueryClient();
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["bider-my-day"],
    queryFn: () => base44.functions.invoke("getMyDay", {}).then(r => r.data),
  });
  const [busyId, setBusyId] = useState(null);
  const [advancing, setAdvancing] = useState(null);
  const [celebration, setCelebration] = useState(null);

  const activities = data?.activities || [];
  const advance = data?.advance || {};
  const upcoming = data?.upcoming_stages || [];
  const bono = data?.bono_adelantar ?? 50;
  const nivel = nivelFromPuntos(data?.points || 0);

  const groupsMap = {};
  for (const a of activities) {
    if (!groupsMap[a.project_id]) groupsMap[a.project_id] = { project_id: a.project_id, title: a.project_title || "Proyecto", client: a.client_name || "", items: [] };
    groupsMap[a.project_id].items.push(a);
  }
  const groupList = Object.values(groupsMap);

  const hechas = activities.filter(a => a.status === "finalizado").length;
  const pendientes = activities.length - hechas;
  const todayJobs = jobs || [];

  const setStage = async (id, status) => {
    setBusyId(id);
    try {
      const res = await base44.functions.invoke("setMyDayStageStatus", { stage_id: id, status });
      const d = res?.data || res;
      if (d?.error) { alert(d.error); return; }
      if (status === "hecha" && d?.points_awarded) {
        const a = activities.find(x => x.id === id);
        setCelebration({ type: "point", points: d.points_awarded, stage: a?.name });
      }
      await refetch();
    } catch (e) {
      alert(e?.message || "No se pudo actualizar la etapa");
    } finally { setBusyId(null); }
  };

  const adelantar = async (projectId) => {
    setAdvancing(projectId);
    try {
      const res = await base44.functions.invoke("adelantarSiguienteEtapa", { project_id: projectId });
      const d = res?.data;
      if (d?.success) {
        try { confetti({ particleCount: 130, spread: 75, origin: { y: 0.6 } }); } catch (_) {}
        setCelebration({ type: "adelantar", stage: d.stage?.name, points: d.points_awarded, bonus: d.bonus_amount, newPoints: d.new_points, level: d.new_level });
      }
      await refetch();
      queryClient.invalidateQueries({ queryKey: ["bider-my-bonos"] });
      queryClient.invalidateQueries({ queryKey: ["bider-ranking"] });
    } finally { setAdvancing(null); }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-7 h-7 animate-spin" style={{ color: "#013144" }} />
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-4 pt-4 pb-4 space-y-4">
      {/* Resumen */}
      <div className="bg-white rounded-2xl p-4">
        <div className="flex items-center gap-2 mb-2">
          <CalendarCheck className="w-5 h-5" style={{ color: "#013144" }} />
          <p className="font-bold text-base" style={{ color: "#013144" }}>Mi día</p>
          {data?.today && <span className="text-xs text-gray-400 ml-auto">{data.today}</span>}
        </div>
        <p className="text-sm text-gray-600">
          Hoy: <b style={{ color: "#013144" }}>{activities.length} actividades</b>
          {todayJobs.length > 0 && <> · <b style={{ color: "#1D4ED8" }}>{todayJobs.length} trabajo{todayJobs.length > 1 ? "s" : ""}</b></>}
          {activities.length > 0 && <> · <b style={{ color: "#16A34A" }}>{hechas} hechas</b> · <b style={{ color: "#C2410C" }}>{pendientes} pendientes</b></>}
        </p>
        {data?.points != null && (
          <div className="flex items-center gap-2 mt-3 flex-wrap">
            <span className="text-xs font-bold px-2.5 py-1 rounded-full" style={{ backgroundColor: nivel.color + "22", color: nivel.color }}>{nivel.icon} {nivel.name}</span>
            <span className="text-xs text-gray-500">{data.points} pts · {data.actividades_adelantadas || 0} adelantadas</span>
          </div>
        )}
      </div>

      {(daySummary?.justCompleted || daySummary?.earnedToday > 0 || daySummary?.allDone) && (
        <DaySummary
          justCompleted={daySummary.justCompleted}
          earnedToday={daySummary.earnedToday}
          remaining={daySummary.remaining}
          allDone={daySummary.allDone}
          onNext={onNextJob}
        />
      )}

      {todayJobs.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 px-1">
            <ClipboardList className="w-4 h-4 text-gray-400 shrink-0" />
            <p className="text-xs font-bold uppercase text-gray-500">Trabajos agendados hoy</p>
          </div>
          {todayJobs.map(o => (
            <JobCard key={o.id} order={o} onOpen={onOpenJob} />
          ))}
        </div>
      )}

      {activities.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 text-center">
          <CalendarCheck className="w-10 h-10 text-gray-300 mx-auto mb-2" />
          <p className="font-semibold text-gray-600">Sin actividades para hoy</p>
          <p className="text-sm text-gray-400">No tienes etapas programadas para hoy en tus proyectos.</p>
        </div>
      ) : (
        groupList.map((g, gi) => {
          const adv = advance[g.project_id];
          return (
            <div key={gi} className="space-y-2.5">
              <div className="flex items-center gap-2 px-1">
                <Building2 className="w-4 h-4 text-gray-400 shrink-0" />
                <p className="text-xs font-bold uppercase text-gray-500 truncate">{g.title}</p>
                {g.client && <span className="text-xs text-gray-400 truncate">· {g.client}</span>}
              </div>
              {g.items.map(a => {
                const isHecha = a.status === "finalizado";
                const isProg = !isHecha && (a.progress || 0) > 0;
                const canHecha = a.order_status === "en_proceso";
                const stLabel = isHecha ? "Hecha" : isProg ? "En progreso" : "Pendiente";
                const stColor = isHecha ? "#16A34A" : isProg ? "#2E9E5B" : "#1E6F92";
                const busy = busyId === a.id;
                return (
                  <div key={a.id} className="bg-white rounded-2xl p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-bold text-sm" style={{ color: "#013144" }}>{a.name}</p>
                          {a.adelantada && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ backgroundColor: "#FFCC16", color: "#013144" }}>Adelantada</span>}
                        </div>
                        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full" style={{ backgroundColor: stColor + "22", color: stColor }}>{stLabel}</span>
                          {a.hours_estimated != null && (
                            <span className="text-xs text-gray-400 flex items-center gap-1"><Clock className="w-3 h-3" />≈ {a.hours_estimated}h</span>
                          )}
                          {a.shift && (
                            <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: "#E3F0F7", color: "#013144" }}>
                              {a.shift === "media_jornada" ? "1/2 jornada" : "Jornada completa"}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-3">
                      <button onClick={() => setStage(a.id, "en_progreso")} disabled={busy || isHecha}
                        className="flex items-center justify-center gap-1.5 rounded-xl font-bold text-sm disabled:opacity-50 active:scale-95 transition-transform"
                        style={{ minHeight: 56, backgroundColor: isProg ? "#2E9E5B" : "#2E9E5B15", color: isProg ? "#fff" : "#2E9E5B", border: `2px solid ${isProg ? "#2E9E5B" : "#2E9E5B40"}` }}>
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <PlayCircle className="w-5 h-5" />} En progreso
                      </button>
                      <button onClick={() => setStage(a.id, "hecha")} disabled={busy || isHecha || !canHecha}
                        className="flex items-center justify-center gap-1.5 rounded-xl font-bold text-sm disabled:opacity-50 active:scale-95 transition-transform"
                        style={{ minHeight: 56, backgroundColor: isHecha ? "#16A34A" : "#16A34A15", color: isHecha ? "#fff" : "#16A34A", border: `2px solid ${isHecha ? "#16A34A" : "#16A34A40"}` }}>
                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />} Hecha
                      </button>
                    </div>
                    {!canHecha && !isHecha && (
                      <p className="text-[11px] text-gray-400 mt-2 text-center">Inicia el servicio (Llegué) para poder marcarla hecha</p>
                    )}
                  </div>
                );
              })}

              {/* ADELANTAR */}
              {adv?.all_done_today && adv?.next_stage && (
                <div className="rounded-2xl p-4" style={{ background: "linear-gradient(135deg,#013144,#0e4d63)", color: "#fff" }}>
                  <div className="flex items-center gap-2 mb-1">
                    <Zap className="w-5 h-5 shrink-0" style={{ color: "#FFCC16" }} />
                    <p className="font-bold text-sm">¡Terminaste antes! Adelanta la siguiente</p>
                  </div>
                  <p className="text-sm text-white/90 mb-2">Siguiente: <b>{adv.next_stage.name}</b></p>
                  <p className="text-xs text-white/70 mb-3">Gana <b style={{ color: "#FFCC16" }}>+${bono} extra</b> y <b style={{ color: "#FFCC16" }}>+2 pts</b> de productividad</p>
                  <button onClick={() => adelantar(g.project_id)} disabled={advancing === g.project_id}
                    className="w-full flex items-center justify-center gap-2 rounded-xl font-bold text-sm active:scale-95 transition-transform disabled:opacity-70"
                    style={{ minHeight: 56, backgroundColor: "#FFCC16", color: "#013144" }}>
                    {advancing === g.project_id ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
                    Adelantar y ganar premio
                  </button>
                </div>
              )}
            </div>
          );
        })
      )}

      {/* Próximas etapas — respeta fechas del cronograma firmado */}
      {upcoming.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 px-1">
            <CalendarCheck className="w-4 h-4 text-gray-400 shrink-0" />
            <p className="text-xs font-bold uppercase text-gray-500">Próximas etapas</p>
          </div>
          {upcoming.map(u => (
            <div key={u.id} className="bg-white rounded-2xl p-4">
              <p className="font-bold text-sm" style={{ color: "#013144" }}>{u.name}</p>
              <p className="text-xs text-gray-400 mt-0.5">{u.project_title} · {u.client_name}</p>
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full" style={{ backgroundColor: "#1E6F9222", color: "#1E6F92" }}>
                  {u.start_date} → {u.end_date}
                </span>
                {u.shift && (
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: "#E3F0F7", color: "#013144" }}>
                    {u.shift === "media_jornada" ? "1/2 jornada" : "Jornada completa"}
                  </span>
                )}
                {u.hours_estimated != null && (
                  <span className="text-xs text-gray-400 flex items-center gap-1"><Clock className="w-3 h-3" />≈ {u.hours_estimated}h</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {celebration && <Celebration data={celebration} onClose={() => setCelebration(null)} />}
    </div>
  );
}