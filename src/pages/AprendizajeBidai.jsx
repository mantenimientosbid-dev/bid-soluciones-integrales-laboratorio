import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "@/components/AdminSidebar";
import { Loader2, Sparkles, Brain, TrendingUp, Package, Wrench, CheckCircle2, AlertTriangle, ArrowLeft, RefreshCw, Gauge, Zap, Library, Flag, Ban, RotateCcw, Link2 } from "lucide-react";
import { formatearFecha } from "@/components/ops/fechaUtils";
import { useToast } from "@/components/ui/use-toast";
import BibliotecaAnalisis from "@/components/aprendizaje/BibliotecaAnalisis";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX")}`;

const SERVICE_LABELS = {
  plomeria: "Plomería", electricidad: "Electricidad", pintura: "Pintura",
  impermeabilizacion: "Impermeabilización", carpinteria: "Carpintería",
  cerrajeria: "Cerrajería", mantenimiento_general: "Mantenimiento gral.",
  mantenimiento: "Mantenimiento", otro: "Otro",
};

const ORIGEN_LABEL = { historico: "Real (compra)", inventario: "Inventario", estimado_ia: "Estimado IA" };

export default function AprendizajeBidai() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [tab, setTab] = useState("resumen");

  const { data, isLoading } = useQuery({
    queryKey: ["aprendizaje-bidai"],
    queryFn: async () => { const r = await base44.functions.invoke("getAprendizajeBidai", {}); return r?.data ?? r; },
  });

  function refresh() { qc.invalidateQueries({ queryKey: ["aprendizaje-bidai"] }); }

  // Excluir/reincluir un registro (reversible). No borra: solo lo saca de las
  // estimaciones de BIDAI. El admin decide cuáles son datos de prueba.
  const toggleExclude = async (k) => {
    try {
      const nuevo = !k.excluded;
      await base44.entities.BidaiKnowledge.update(k.id, {
        excluded: nuevo,
        excluded_at: nuevo ? new Date().toISOString() : null,
        excluded_by: nuevo ? "admin" : "",
      });
      refresh();
    } catch (e) {
      alert("No se pudo actualizar: " + (e?.message || e));
    }
  };

  const pg = data?.precisionGlobal || {};
  const materiales = data?.materiales || [];
  const tipos = data?.tiposTrabajo || [];
  const recientes = data?.recientes || [];
  const excludedCount = data?.excluded_count || 0;
  const autoFlagCount = data?.auto_flag_count || 0;
  const unlinkedCount = data?.unlinked_count || 0;
  const totalCount = data?.total || 0;

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <main className="flex-1 md:ml-[220px] pt-16 md:pt-0 overflow-auto">
        {/* Header */}
        <div className="px-4 sm:px-6 pt-5 pb-3 bg-white border-b border-gray-100 sticky top-0 z-10">
          <button onClick={() => navigate(-1)} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 mb-2">
            <ArrowLeft className="w-4 h-4" /> Volver
          </button>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2" style={{ color: BID_NAVY }}>
                <Brain className="w-6 h-6" /> Aprendizaje de BIDAI
              </h1>
              <p className="text-sm text-gray-500 mt-0.5">Cierre de ciclo 100% automático: el sistema captura solito el costo, tiempo y personal real conforme avanza la obra.</p>
            </div>
            <button onClick={refresh} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold bg-gray-100 text-gray-600">
              <RefreshCw className="w-4 h-4" /> Actualizar
            </button>
          </div>
        </div>

        {/* Tab switcher */}
        <div className="px-4 sm:px-6 py-2 bg-white border-b border-gray-100 flex gap-1">
          <TabBtn active={tab === "resumen"} onClick={() => setTab("resumen")} icon={TrendingUp} label="Resumen" />
          <TabBtn active={tab === "biblioteca"} onClick={() => setTab("biblioteca")} icon={Library} label="Biblioteca de análisis" />
        </div>

        {tab === "biblioteca" ? (
          <div className="px-4 sm:px-6 py-5">
            <BibliotecaAnalisis />
          </div>
        ) : isLoading ? (
          <div className="flex justify-center py-20"><Loader2 className="w-7 h-7 animate-spin" style={{ color: BID_NAVY }} /></div>
        ) : (
          <div className="px-4 sm:px-6 py-5 space-y-5">
            {/* Precisión global */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <StatCard icon={Sparkles} label="Registros totales" value={totalCount} />
              <StatCard icon={CheckCircle2} label="Cerrados (con real)" value={pg.analisis_cerrados || 0} />
              <StatCard icon={Gauge} label="Precisión costo" value={pg.precision_costo_pct != null ? `${pg.precision_costo_pct}%` : "—"} color={precisionColor(pg.precision_costo_pct)} />
              <StatCard icon={Gauge} label="Precisión tiempo" value={pg.precision_tiempo_pct != null ? `${pg.precision_tiempo_pct}%` : "—"} color={precisionColor(pg.precision_tiempo_pct)} />
              <StatCard icon={Flag} label="Posible prueba" value={autoFlagCount} color={autoFlagCount > 0 ? "#E03131" : undefined} />
              <StatCard icon={Link2} label="Sin liga (revisar)" value={unlinkedCount} color={unlinkedCount > 0 ? "#92400E" : undefined} />
              <StatCard icon={Ban} label="Excluidos" value={excludedCount} color={excludedCount > 0 ? "#92400E" : undefined} />
            </div>

            {autoFlagCount > 0 && (
              <div className="flex items-start gap-2 rounded-xl p-3" style={{ backgroundColor: "#FEF2F2", border: "1px solid #FECACA" }}>
                <Flag className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                <p className="text-sm text-red-800">
                  <b>{autoFlagCount} registro(s) marcados como posible prueba por nombre</b> (cliente/proyecto contiene prueba/test/demo/ejemplo). Revísalos abajo y excluye los que sean basura.
                </p>
              </div>
            )}

            {unlinkedCount > 0 && (
              <div className="flex items-start gap-2 rounded-xl p-3" style={{ backgroundColor: "#FFF7ED", border: "1px solid #FED7AA" }}>
                <Link2 className="w-5 h-5 shrink-0 mt-0.5" style={{ color: "#92400E" }} />
                <p className="text-sm" style={{ color: "#92400E" }}>
                  <b>{unlinkedCount} registro(s) sin liga a lead u orden</b> (cotizaciones por voz sin lead). <b>No son prueba</b>: son datos que perdieron (o nunca tuvieron) su vínculo. <b>Siguen contando para las estimaciones</b> hasta que decidas excluirlos caso por caso.
                </p>
              </div>
            )}

            {pg.sesgo_costo_global_pct != null && pg.sesgo_costo_global_pct > 5 && (
              <div className="flex items-center gap-2 rounded-xl p-3" style={{ backgroundColor: "#FEF3C7", border: "1px solid #FCD34D" }}>
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                <p className="text-sm text-amber-800">
                  BIDAI tiende a <b>subestimar el costo en ~{pg.sesgo_costo_global_pct}%</b> en promedio. La IA ahora ajusta sus estimaciones con este aprendizaje.
                </p>
              </div>
            )}

            {/* Tipos de trabajo más frecuentes */}
            <Section icon={Wrench} title="Tipos de trabajo — estimado vs real">
              {tipos.length === 0 ? <Empty text="Aún no hay análisis suficientes." /> : (
                <div className="space-y-2">
                  {tipos.map((t) => (
                    <div key={t.service_type} className="bg-white rounded-xl border border-gray-100 px-4 py-3">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-bold text-sm" style={{ color: BID_NAVY }}>{SERVICE_LABELS[t.service_type] || t.service_type}</span>
                        <span className="text-xs font-semibold text-gray-400">{t.count} análisis</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <Metric label="Costo est. prom." value={t.costo_estimado_avg != null ? money(t.costo_estimado_avg) : "—"} />
                        <Metric label="Costo real prom." value={t.costo_real_avg != null ? money(t.costo_real_avg) : "—"} highlight />
                        <Metric label="Tiempo est./real" value={t.tiempo_estimado_avg != null ? `${t.tiempo_estimado_avg}h / ${t.tiempo_real_avg != null ? t.tiempo_real_avg + "h" : "—"}` : "—"} />
                        <Metric label="Precisión costo" value={t.precision_costo_pct != null ? `${t.precision_costo_pct}%` : "—"} color={precisionColor(t.precision_costo_pct)} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            {/* Materiales más usados */}
            <Section icon={Package} title="Materiales más usados — precio real promedio">
              {materiales.length === 0 ? <Empty text="Aún no hay materiales registrados." /> : (
                <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
                  <div className="grid grid-cols-12 gap-2 px-4 py-2 text-xs font-bold uppercase text-gray-400 border-b border-gray-100">
                    <div className="col-span-5">Material</div>
                    <div className="col-span-2 text-right">Usos</div>
                    <div className="col-span-2 text-right">Estimado</div>
                    <div className="col-span-2 text-right">Real prom.</div>
                    <div className="col-span-1 text-right">Origen</div>
                  </div>
                  {materiales.slice(0, 15).map((m, i) => (
                    <div key={i} className="grid grid-cols-12 gap-2 px-4 py-2.5 text-sm border-b border-gray-50 last:border-0">
                      <div className="col-span-5 font-semibold truncate" style={{ color: BID_NAVY }}>{m.name}</div>
                      <div className="col-span-2 text-right text-gray-500">{m.usos}x</div>
                      <div className="col-span-2 text-right text-gray-500">{m.precio_estimado_avg != null ? money(m.precio_estimado_avg) : "—"}</div>
                      <div className="col-span-2 text-right font-bold" style={{ color: BID_NAVY }}>{m.precio_real_avg != null ? money(m.precio_real_avg) : "—"}</div>
                      <div className="col-span-1 text-right">
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={origenStyle(m.origen_dominante)}>{origenShort(m.origen_dominante)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            {/* Registros recientes — cierre automático + gestión de exclusión */}
            <Section icon={TrendingUp} title="Registros de aprendizaje — revisa y excluye los datos de prueba">
              {recientes.length === 0 ? <Empty text="No hay análisis aún." /> : (
                <div className="space-y-2">
                  {recientes.map((k) => (
                    <div key={k.id} className={`rounded-xl border px-4 py-3 flex flex-wrap items-center gap-3 ${k.excluded ? "opacity-50 bg-gray-50 border-gray-200" : "bg-white border-gray-100"}`}>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm truncate" style={{ color: BID_NAVY }}>{k.work_label || "Trabajo"}</span>
                          <span className="text-xs px-2 py-0.5 rounded font-bold" style={statusStyle(k.status)}>{statusLabel(k.status)}</span>
                          {k.auto_flag && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1" style={{ backgroundColor: "#FEF2F2", color: "#E03131" }}>
                              <Flag className="w-3 h-3" /> Posible prueba
                            </span>
                          )}
                          {k.unlinked && !k.excluded && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1" style={{ backgroundColor: "#FFF7ED", color: "#92400E" }}>
                              <Link2 className="w-3 h-3" /> Sin liga (revisar)
                            </span>
                          )}
                          {k.excluded && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1" style={{ backgroundColor: "#FFF7ED", color: "#92400E" }}>
                              <Ban className="w-3 h-3" /> Excluido
                            </span>
                          )}
                        </div>
                        <div className="flex gap-3 text-xs text-gray-400 mt-0.5 flex-wrap">
                          <span>{SERVICE_LABELS[k.service_type] || k.service_type}</span>
                          {k.architect_name && <span>· Generó: {k.architect_name}</span>}
                          {k.analysis_date && <span>· {formatearFecha(k.analysis_date)}</span>}
                          {!k.lead_id && !k.order_id && <span className="text-amber-600 font-semibold">· sin cliente ligado</span>}
                          {k.flag_reason && <span className="text-red-400">· {k.flag_reason}</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-sm">
                        <div className="text-right">
                          <p className="text-xs text-gray-400">Estimado</p>
                          <p className="font-bold" style={{ color: BID_NAVY }}>{money(k.estimated_total_cost)} · {k.estimated_hours_total}h</p>
                        </div>
                        {k.real_total_cost > 0 && (
                          <div className="text-right">
                            <p className="text-xs text-gray-400">Real</p>
                            <p className="font-bold text-green-600">{money(k.real_total_cost)} · {k.real_hours_total}h</p>
                          </div>
                        )}
                        <button
                          onClick={() => toggleExclude(k)}
                          className="flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-bold transition-all"
                          style={k.excluded
                            ? { backgroundColor: "#DCFCE7", color: "#15803D" }
                            : { backgroundColor: "#FEF2F2", color: "#E03131" }}
                        >
                          {k.excluded ? <><RotateCcw className="w-3 h-3" /> Reincluir</> : <><Ban className="w-3 h-3" /> Excluir</>}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Section>
          </div>
        )}
      </main>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  return (
    <div className="bg-white rounded-xl border border-gray-100 px-4 py-3">
      <div className="flex items-center gap-1.5 text-xs text-gray-400 mb-1"><Icon className="w-3.5 h-3.5" /> {label}</div>
      <p className="text-lg font-extrabold" style={{ color: color || BID_NAVY }}>{value}</p>
    </div>
  );
}

function Section({ icon: Icon, title, children }) {
  return (
    <div>
      <h3 className="font-bold text-sm mb-2 flex items-center gap-1.5" style={{ color: BID_NAVY }}><Icon className="w-4 h-4" /> {title}</h3>
      {children}
    </div>
  );
}

function Metric({ label, value, highlight, color }) {
  return (
    <div>
      <p className="text-gray-400">{label}</p>
      <p className="font-bold" style={{ color: color || (highlight ? BID_NAVY : "#374151") }}>{value}</p>
    </div>
  );
}

function Empty({ text }) { return <p className="text-sm text-gray-400 py-4 bg-white rounded-xl border border-gray-100 px-4">{text}</p>; }

function TabBtn({ active, onClick, icon: Icon, label }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
      style={{ backgroundColor: active ? "#013144" : "transparent", color: active ? "#fff" : "#6B7280" }}>
      <Icon className="w-4 h-4" /> {label}
    </button>
  );
}

function precisionColor(p) {
  if (p == null) return "#868E96";
  if (p >= 85) return "#2E9E5B";
  if (p >= 65) return "#FFCC16";
  return "#E03131";
}

function statusStyle(s) {
  const map = { estimado: { backgroundColor: "#E0E7FF", color: BID_NAVY }, en_ejecucion: { backgroundColor: "#FEF3C7", color: "#92400E" }, finalizado: { backgroundColor: "#DCFCE7", color: "#15803D" }, sin_datos: { backgroundColor: "#F1F5F9", color: "#64748B" } };
  return map[s] || map.estimado;
}
function statusLabel(s) { return { estimado: "Estimado", en_ejecucion: "En ejecución", finalizado: "Finalizado", sin_datos: "Sin datos" }[s] || s; }
function origenStyle(o) {
  const map = { historico: { backgroundColor: "#DCFCE7", color: "#15803D" }, inventario: { backgroundColor: "#E0E7FF", color: BID_NAVY }, estimado_ia: { backgroundColor: "#FFF3D0", color: "#946800" } };
  return map[o] || { backgroundColor: "#F1F5F9", color: "#64748B" };
}
function origenShort(o) { return { historico: "Real", inventario: "Inv.", estimado_ia: "IA" }[o] || "—"; }