import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useNavigate } from "react-router-dom";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, FileText, Wrench, Package, Users, Mic, Clock, DollarSign, TrendingUp, Copy, ArrowRight, AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatearFecha } from "@/components/ops/fechaUtils";
import { useToast } from "@/components/ui/use-toast";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX")}`;

const ORIGEN_LABEL = { historico: "Real (compra)", inventario: "Inventario", estimado_ia: "Estimado IA" };
const ORIGEN_STYLE = {
  historico: { backgroundColor: "#DCFCE7", color: "#15803D" },
  inventario: { backgroundColor: "#E0E7FF", color: BID_NAVY },
  estimado_ia: { backgroundColor: "#FFF3D0", color: "#946800" },
};

const SEGMENTO_LABEL = {
  condominio: "Condominio", poliza_mantenimiento: "Póliza", negocio: "Negocio",
  individual: "Casa", airbnb_anfitrion: "Airbnb",
};

const RANGO_LABEL = {
  menos_5k: "< $5,000", "5k_15k": "$5k–$15k", "15k_50k": "$15k–$50k", "50k_mas": "> $50,000",
};

function precisionColor(p) {
  if (p == null) return "#868E96";
  if (p >= 85) return "#2E9E5B";
  if (p >= 65) return "#FFCC16";
  return "#E03131";
}

export default function AnalisisDetailModal({ analysisId, onClose, onUsarComoBase }) {
  const navigate = useNavigate();
  const { toast } = useToast();

  const { data, isLoading } = useQuery({
    queryKey: ["biblioteca-analisis-detail", analysisId],
    queryFn: async () => { const r = await base44.functions.invoke("getBibliotecaAnalisis", { detail_id: analysisId }); return r?.data ?? r; },
    enabled: !!analysisId,
  });

  const k = data?.detalle;

  function usarComoBase() {
    if (!k?.transcription) return;
    if (onUsarComoBase) { onUsarComoBase(k); return; }
    navigator.clipboard?.writeText(k.transcription).catch(() => {});
    toast({ title: "Transcripción copiada", description: "Pégala en un nuevo análisis de BIDAI para trabajar desde esta base." });
    onClose?.();
  }

  return (
    <Dialog open={!!analysisId} onOpenChange={(o) => !o && onClose?.()}>
      <DialogContent className="max-w-3xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2" style={{ color: BID_NAVY }}>
            <FileText className="w-5 h-5" /> Análisis de BIDAI
          </DialogTitle>
        </DialogHeader>

        {isLoading ? (
          <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" style={{ color: BID_NAVY }} /></div>
        ) : !k ? (
          <p className="text-sm text-gray-400 py-8 text-center">No se encontró el análisis.</p>
        ) : (
          <div className="space-y-4">
            {/* Header del análisis */}
            <div className="rounded-xl border border-gray-100 p-4" style={{ backgroundColor: "#F9FAFB" }}>
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0">
                  <h3 className="font-bold text-base truncate" style={{ color: BID_NAVY }}>{k.work_label || "Trabajo"}</h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {k.architect_name && <span>{k.architect_name} · </span>}
                    {k.analysis_date && formatearFecha(k.analysis_date)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {k.especialidad && <Chip text={k.especialidad} bg="#E0E7FF" color={BID_NAVY} />}
                  {k.segmento && <Chip text={SEGMENTO_LABEL[k.segmento] || k.segmento} bg="#F1F5F9" color="#475569" />}
                  {k.rango_costo && <Chip text={RANGO_LABEL[k.rango_costo] || k.rango_costo} bg="#FFF3D0" color="#946800" />}
                </div>
              </div>
              {k.service_description && (
                <p className="text-sm text-gray-600 mt-2 line-clamp-2">{k.service_description}</p>
              )}
            </div>

            {/* Comparativa estimado vs real */}
            {(k.has_real || k.real_total_cost > 0 || k.real_hours_total > 0) && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <CompCard label="Costo estimado" value={money(k.estimated_total_cost)} />
                <CompCard label="Costo real" value={money(k.real_total_cost)} color="#2E9E5B" />
                <CompCard label="Horas est." value={`${k.estimated_hours_total || 0}h`} />
                <CompCard label="Horas real" value={`${k.real_hours_total || 0}h`} color="#2E9E5B" />
                {k.accuracy_cost_pct != null && (
                  <CompCard label="Precisión costo" value={`${k.accuracy_cost_pct}%`} color={precisionColor(k.accuracy_cost_pct)} />
                )}
                {k.deviation_cost_pct != null && (
                  <CompCard
                    label="Desviación costo"
                    value={`${k.deviation_cost_pct > 0 ? "+" : ""}${k.deviation_cost_pct}%`}
                    color={Math.abs(k.deviation_cost_pct) > 15 ? "#E03131" : "#868E96"}
                  />
                )}
              </div>
            )}

            {/* Transcripción */}
            {k.transcription && (
              <Section icon={Mic} title="Transcripción del audio">
                <p className="text-sm text-gray-600 whitespace-pre-wrap bg-gray-50 rounded-lg p-3">{k.transcription}</p>
              </Section>
            )}

            {/* Etapas */}
            {(k.stages || []).length > 0 && (
              <Section icon={Clock} title={`Etapas (${(k.stages || []).length})`}>
                <div className="space-y-1.5">
                  {(k.stages || []).map((s, i) => (
                    <div key={i} className="flex items-start gap-2 rounded-lg border border-gray-100 px-3 py-2">
                      <span className="text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: BID_NAVY, color: "#fff" }}>{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold" style={{ color: BID_NAVY }}>{s.name}</p>
                        {s.description && <p className="text-xs text-gray-500 mt-0.5">{s.description}</p>}
                        <div className="flex gap-3 mt-1 text-[11px] text-gray-400">
                          {s.hours_estimated > 0 && <span>{s.hours_estimated}h</span>}
                          {s.duration_days > 0 && <span>{s.duration_days} día(s)</span>}
                          {s.priority && <span className="font-semibold" style={{ color: s.priority === "urgente" ? "#E03131" : s.priority === "alta" ? "#F08C00" : "#868E96" }}>{s.priority}</span>}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Materiales */}
            {(k.materials || []).length > 0 && (
              <Section icon={Package} title={`Materiales (${(k.materials || []).length})`}>
                <div className="space-y-1.5">
                  {(k.materials || []).map((m, i) => (
                    <div key={i} className="flex items-center gap-2 rounded-lg border border-gray-100 px-3 py-2 text-sm">
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold truncate" style={{ color: BID_NAVY }}>{m.name}</p>
                        <p className="text-[11px] text-gray-400">
                          {m.quantity} {m.unit}
                          {m.supplier && ` · ${m.supplier}`}
                          {m.last_date && ` · ${formatearFecha(m.last_date)}`}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-bold text-sm" style={{ color: BID_NAVY }}>{money(m.cost)}</p>
                        {m.real_cost > 0 && <p className="text-[11px] text-green-600">real {money(m.real_cost)}</p>}
                      </div>
                      {m.source && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0" style={ORIGEN_STYLE[m.source] || {}}>
                          {ORIGEN_LABEL[m.source] || m.source}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Personal */}
            {(k.crew || []).length > 0 && (
              <Section icon={Users} title={`Personal propuesto (${(k.crew || []).length})`}>
                <div className="flex flex-wrap gap-2">
                  {(k.crew || []).map((c, i) => (
                    <div key={i} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm" style={{ backgroundColor: "#F4F6F8" }}>
                      <Wrench className="w-3.5 h-3.5" style={{ color: BID_NAVY }} />
                      <span className="font-semibold" style={{ color: BID_NAVY }}>{c.profile_label || c.specialty}</span>
                      <span className="text-xs text-gray-400">×{c.count}</span>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Acciones */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100">
              {k.cotizacion_id && (
                <button
                  onClick={() => navigate(k.cotizacion_token ? `/cotizacion?token=${k.cotizacion_token}` : "/mis-cotizaciones")}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100"
                >
                  <FileText className="w-4 h-4" /> Ver cotización {k.cotizacion_folio && `(${k.cotizacion_folio})`}
                </button>
              )}
              {k.project_id && (
                <button
                  onClick={() => navigate(`/arquitecto/proyecto?id=${k.project_id}`)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold bg-gray-100 text-gray-700 hover:bg-gray-200"
                >
                  <ArrowRight className="w-4 h-4" /> Ver proyecto
                </button>
              )}
              <button
                onClick={usarComoBase}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold ml-auto"
                style={{ backgroundColor: BID_GOLD, color: BID_NAVY }}
              >
                <Copy className="w-4 h-4" /> Usar como base
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Section({ icon: Icon, title, children }) {
  return (
    <div>
      <h4 className="font-bold text-sm mb-2 flex items-center gap-1.5" style={{ color: BID_NAVY }}>
        <Icon className="w-4 h-4" /> {title}
      </h4>
      {children}
    </div>
  );
}

function Chip({ text, bg, color }) {
  return <span className="text-[11px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: bg, color }}>{text}</span>;
}

function CompCard({ label, value, color }) {
  return (
    <div className="rounded-lg border border-gray-100 px-3 py-2">
      <p className="text-[11px] text-gray-400">{label}</p>
      <p className="font-bold text-sm" style={{ color: color || BID_NAVY }}>{value}</p>
    </div>
  );
}