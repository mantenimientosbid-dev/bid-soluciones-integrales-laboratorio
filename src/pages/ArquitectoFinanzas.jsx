import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useObraAccess } from "@/hooks/useObraAccess";
import { useToast } from "@/components/ui/use-toast";
import AdminSidebar from "@/components/AdminSidebar";
import { Loader2, Wallet, TrendingUp, Percent, Save, Calendar, UserCircle } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

const money = (n) => new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 }).format(Number(n) || 0);
const pct = (n) => `${(Number(n) || 0).toFixed(1)}%`;

function KpiCard({ icon: Icon, label, value, sub, accent }) {
  return (
    <div className="bg-white rounded-2xl p-4 border" style={{ borderColor: "#E5E7EB" }}>
      <div className="flex items-center gap-2 mb-1">
        <Icon className="w-4 h-4" style={{ color: accent || BID_NAVY }} />
        <p className="text-xs font-semibold text-gray-500">{label}</p>
      </div>
      <p className="text-xl font-extrabold" style={{ color: BID_NAVY }}>{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  );
}

export default function ArquitectoFinanzas() {
  const { data: access } = useObraAccess();
  const isAdmin = access?.role === "admin";
  const isArq = access?.role === "arquitecto";
  const { toast } = useToast();
  const qc = useQueryClient();

  const now = new Date();
  const [period, setPeriod] = useState("month");
  const [monthVal, setMonthVal] = useState(now.toISOString().slice(0, 7));
  const [yearVal, setYearVal] = useState(String(now.getFullYear()));
  const value = period === "year" ? yearVal : monthVal;

  const [pctInput, setPctInput] = useState("");
  const [savingPct, setSavingPct] = useState(false);
  const [editResp, setEditResp] = useState({}); // projectId -> email draft
  const [savingResp, setSavingResp] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ["arq-finanzas", period, value],
    queryFn: () => base44.functions.invoke("getArquitectoFinanzas", { period, value }),
    enabled: !!access?.canAccess,
  });
  const d = data?.data ?? data;
  useEffectPct(d, setPctInput);

  const projects = d?.projects || [];
  const totals = d?.totals || {};
  const periodoRes = d?.periodo_resumen || {};

  async function savePct() {
    const v = Number(pctInput);
    if (!isFinite(v) || v < 0 || v > 100) { toast({ title: "Ingresa un % válido (0-100)", variant: "destructive" }); return; }
    setSavingPct(true);
    try {
      const list = await base44.entities.OpSettings.list().catch(() => []);
      const s = list?.[0];
      if (s?.id) await base44.entities.OpSettings.update(s.id, { arquitecto_utilidad_pct: v });
      else await base44.entities.OpSettings.create({ role: "admin", arquitecto_utilidad_pct: v });
      qc.invalidateQueries({ queryKey: ["arq-finanzas"] });
      toast({ title: "% actualizado" });
    } catch (e) { toast({ title: "Error", description: e?.message, variant: "destructive" }); }
    finally { setSavingPct(false); }
  }

  async function saveResp(projectId, email) {
    setSavingResp(projectId);
    try {
      await base44.entities.OpProject.update(projectId, { responsible_email: (email || "").trim().toLowerCase() });
      qc.invalidateQueries({ queryKey: ["arq-finanzas"] });
      toast({ title: "Responsable actualizado" });
    } catch (e) { toast({ title: "Error", description: e?.message, variant: "destructive" }); }
    finally { setSavingResp(null); }
  }

  return (
    <div className="min-h-screen bg-[#F4F6F8]">
      <AdminSidebar />
      <div className="md:ml-[220px] pt-16 md:pt-0">
        <div className="px-4 md:px-8 py-6 max-w-6xl mx-auto">
          {/* Header */}
          <div className="flex items-center gap-3 mb-5">
            <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ backgroundColor: BID_NAVY }}>
              <Wallet className="w-6 h-6" style={{ color: BID_GOLD }} />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-extrabold" style={{ color: BID_NAVY }}>
                {isArq ? "Mis finanzas" : "Finanzas del responsable"}
              </h1>
              <p className="text-sm text-gray-500">
                {isArq ? "Utilidad y comisión de tus proyectos" : "Control y pago por responsable de obra"}
              </p>
            </div>
          </div>

          {/* Aviso de alcance (arquitecto) */}
          {isArq && (
            <div className="rounded-xl p-3 mb-4 text-xs" style={{ backgroundColor: "#FFF8E1", border: "1px solid #FFE082", color: "#7a5b00" }}>
              Vista acotada a los proyectos donde eres el responsable. No incluye finanzas globales del negocio ni proyectos de otros responsables.
            </div>
          )}

          {/* % de comisión (admin edita; arq solo ve) */}
          <div className="bg-white rounded-2xl p-4 mb-4 border flex flex-wrap items-center gap-3" style={{ borderColor: "#E5E7EB" }}>
            <div className="flex items-center gap-2">
              <Percent className="w-5 h-5" style={{ color: BID_GOLD }} />
              <div>
                <p className="text-xs font-semibold text-gray-500">% de utilidad del responsable (comisión)</p>
                <p className="text-sm text-gray-400">Aplica sobre la utilidad de cada proyecto</p>
              </div>
            </div>
            <div className="ml-auto flex items-center gap-2">
              {isAdmin ? (
                <>
                  <input type="number" min={0} max={100} value={pctInput} onChange={(e) => setPctInput(e.target.value)}
                    className="w-20 border border-gray-200 rounded-lg px-2 py-1.5 text-right text-sm outline-none focus:ring-2 focus:ring-yellow-300" />
                  <span className="text-sm font-bold text-gray-600">%</span>
                  <button onClick={savePct} disabled={savingPct}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-bold disabled:opacity-50"
                    style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
                    {savingPct ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Guardar
                  </button>
                </>
              ) : (
                <p className="text-2xl font-extrabold" style={{ color: BID_NAVY }}>{pct(d?.pct)}<span className="text-sm text-gray-400 ml-1">configurado por el admin</span></p>
              )}
            </div>
          </div>

          {/* Periodo */}
          <div className="flex flex-wrap items-center gap-2 mb-4">
            <div className="flex rounded-lg overflow-hidden border" style={{ borderColor: "#CBD5E1" }}>
              <button onClick={() => setPeriod("month")} className="px-3 py-1.5 text-sm font-semibold"
                style={{ backgroundColor: period === "month" ? BID_NAVY : "white", color: period === "month" ? BID_GOLD : BID_NAVY }}>Mes</button>
              <button onClick={() => setPeriod("year")} className="px-3 py-1.5 text-sm font-semibold"
                style={{ backgroundColor: period === "year" ? BID_NAVY : "white", color: period === "year" ? BID_GOLD : BID_NAVY }}>Año</button>
            </div>
            {period === "month" ? (
              <input type="month" value={monthVal} onChange={(e) => setMonthVal(e.target.value)}
                className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm outline-none" />
            ) : (
              <input type="number" min={2000} max={2100} value={yearVal} onChange={(e) => setYearVal(e.target.value)}
                className="w-28 border border-gray-200 rounded-lg px-2 py-1.5 text-sm outline-none" />
            )}
            <span className="text-xs text-gray-400 flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Comisión acumulada del periodo</span>
          </div>

          {isLoading ? (
            <div className="flex justify-center py-16"><Loader2 className="w-7 h-7 animate-spin" style={{ color: BID_NAVY }} /></div>
          ) : (
            <>
              {/* KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
                <KpiCard icon={TrendingUp} label="Utilidad total" value={money(totals.utilidad)} sub={`${totals.n || 0} proyectos`} />
                <KpiCard icon={Percent} label="Margen promedio" value={pct(totals.margen)} accent="#15803D" />
                <KpiCard icon={Wallet} label="Tu comisión (total)" value={money(totals.comision)} accent={BID_GOLD} />
                <KpiCard icon={Calendar} label={`Comisión del ${period === "year" ? "año" : "mes"}`} value={money(periodoRes.comision)} sub={`${periodoRes.n || 0} proyectos en el periodo`} accent={BID_GOLD} />
              </div>

              {/* Proyectos */}
              <div className="bg-white rounded-2xl border overflow-hidden" style={{ borderColor: "#E5E7EB" }}>
                <div className="px-4 py-3 border-b" style={{ borderColor: "#E5E7EB" }}>
                  <p className="font-bold" style={{ color: BID_NAVY }}>Proyectos {isArq ? "asignados a ti" : "del responsable"}</p>
                </div>
                {projects.length === 0 ? (
                  <div className="px-4 py-10 text-center text-gray-400 text-sm">
                    No hay proyectos con finanzas registradas para este responsable.
                  </div>
                ) : (
                  <div className="divide-y" style={{ borderColor: "#E5E7EB" }}>
                    {projects.map(p => (
                      <div key={p.id} className="px-4 py-3" style={{ borderLeft: `4px solid ${p.en_periodo ? BID_GOLD : "transparent"}` }}>
                        <div className="flex flex-wrap items-start justify-between gap-2 mb-2">
                          <div className="min-w-0">
                            <p className="font-bold text-sm truncate" style={{ color: BID_NAVY }}>{p.title || "Sin título"}</p>
                            <p className="text-xs text-gray-500">{p.client_name || "—"} · {p.status}{p.end_date ? ` · fin ${p.end_date}` : ""}</p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-gray-400">Tu comisión</p>
                            <p className="font-extrabold" style={{ color: BID_NAVY }}>{money(p.comision)}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 text-xs">
                          <Fin label="Ingreso" value={money(p.ingreso)} color="#15803D" />
                          <Fin label="Material" value={money(p.mat)} />
                          <Fin label="Mano de obra" value={money(p.mob)} />
                          <Fin label="Gastos op." value={money(p.gop)} />
                          <Fin label="Utilidad" value={money(p.utilidad)} color={p.utilidad >= 0 ? "#15803D" : "#DC2626"} sub={`Margen ${pct(p.margen)}`} />
                        </div>
                        {(p.presupuesto > 0 || p.real > 0) && (
                          <div className="mt-2 text-xs text-gray-500">
                            Presupuestado: <b>{money(p.presupuesto)}</b> · Real: <b>{money(p.real)}</b>
                          </div>
                        )}
                        {/* Admin: asignar responsable por proyecto */}
                        {isAdmin && (
                          <div className="mt-2 flex items-center gap-2">
                            <UserCircle className="w-4 h-4 text-gray-400" />
                            <input
                              type="email"
                              placeholder="Sin asignar (asume al responsable configurado)"
                              value={editResp[p.id] ?? p.responsible_email ?? ""}
                              onChange={(e) => setEditResp({ ...editResp, [p.id]: e.target.value })}
                              className="flex-1 max-w-xs border border-gray-200 rounded-lg px-2 py-1 text-xs outline-none focus:ring-2 focus:ring-yellow-300"
                            />
                            <button onClick={() => saveResp(p.id, editResp[p.id] ?? p.responsible_email ?? "")} disabled={savingResp === p.id}
                              className="text-xs font-bold px-2 py-1 rounded-lg disabled:opacity-50" style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
                              {savingResp === p.id ? <Loader2 className="w-3 h-3 animate-spin" /> : "Guardar"}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <p className="text-xs text-gray-400 mt-3">
                Costos tomados del ledger financiero (FinanzaMovimiento) con respaldo en OpProject. El costo de técnico (mano de obra) se incluye como costo del proyecto para calcular la utilidad.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Fin({ label, value, color, sub }) {
  return (
    <div>
      <p className="text-gray-400">{label}</p>
      <p className="font-bold" style={{ color: color || BID_NAVY }}>{value}</p>
      {sub && <p className="text-gray-400">{sub}</p>}
    </div>
  );
}

// Hook ligero para sincronizar el % cuando llega del backend
function useEffectPct(d, setPctInput) {
  React.useEffect(() => {
    if (d?.pct != null) setPctInput(String(d.pct));
  }, [d?.pct]);
}