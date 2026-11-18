import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import AdminSidebar from "@/components/AdminSidebar";
import MembresiaPlanModal from "@/components/membresia/MembresiaPlanModal";
import { formatearFecha } from "@/components/ops/fechaUtils";
import { useToast } from "@/components/ui/use-toast";
import { Plus, Pencil, Power, Loader2, Crown, Users } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;
const STATUS_STYLE = {
  activa: { bg: "#DCFCE7", color: "#15803D", label: "Activa" },
  pendiente: { bg: "#FFF3D0", color: "#946800", label: "Pendiente" },
  vencida: { bg: "#FEE2E2", color: "#B91C1C", label: "Vencida" },
  cancelada: { bg: "#F1F5F9", color: "#64748B", label: "Cancelada" },
};

function addPeriod(date, periodicity) {
  const d = new Date(date || new Date());
  if (periodicity === "anual") d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

export default function AdminMembresias() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState("planes");
  const [modalPlan, setModalPlan] = useState(null);
  const [showModal, setShowModal] = useState(false);

  const { data: planes = [], isLoading: lPlanes } = useQuery({
    queryKey: ["membresia-planes"],
    queryFn: () => base44.entities.MembresiaPlan.list("order_index", 100),
  });
  const { data: membresias = [], isLoading: lMem } = useQuery({
    queryKey: ["membresia-clientes"],
    queryFn: () => base44.entities.MembresiaCliente.list("-created_date", 200),
  });

  async function savePlan(id, data) {
    try {
      if (id) await base44.entities.MembresiaPlan.update(id, data);
      else await base44.entities.MembresiaPlan.create(data);
      qc.invalidateQueries({ queryKey: ["membresia-planes"] });
      qc.invalidateQueries({ queryKey: ["membresia-planes-activos"] });
      toast({ title: id ? "Plan actualizado" : "Plan creado" });
    } catch (e) { toast({ title: "Error", description: e?.message, variant: "destructive" }); }
  }

  async function toggleActive(p) {
    try {
      await base44.entities.MembresiaPlan.update(p.id, { active: p.active === false });
      qc.invalidateQueries({ queryKey: ["membresia-planes"] });
      qc.invalidateQueries({ queryKey: ["membresia-planes-activos"] });
    } catch (e) { toast({ title: "Error", description: e?.message, variant: "destructive" }); }
  }

  async function activar(m) {
    const today = new Date().toISOString().slice(0, 10);
    try {
      await base44.entities.MembresiaCliente.update(m.id, {
        status: "activa", start_date: m.start_date || today,
        next_renewal_date: m.next_renewal_date || addPeriod(today, m.periodicity),
        activated_at: new Date().toISOString(),
      });
      qc.invalidateQueries({ queryKey: ["membresia-clientes"] });
      toast({ title: "Membresía activada", description: `${m.client_name} · ${m.plan_name}` });
    } catch (e) { toast({ title: "Error", description: e?.message, variant: "destructive" }); }
  }

  async function cancelar(m) {
    try {
      await base44.entities.MembresiaCliente.update(m.id, { status: "cancelada" });
      qc.invalidateQueries({ queryKey: ["membresia-clientes"] });
      toast({ title: "Membresía cancelada" });
    } catch (e) { toast({ title: "Error", description: e?.message, variant: "destructive" }); }
  }

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <main className="flex-1 md:ml-[220px] pt-16 md:pt-0 p-4 sm:p-6 overflow-auto">
        <div className="flex items-center gap-3 mb-5">
          <Crown className="w-7 h-7" style={{ color: BID_NAVY }} />
          <div>
            <h1 className="text-2xl font-extrabold" style={{ color: BID_NAVY }}>Membresías</h1>
            <p className="text-sm text-gray-500">Configura planes y gestiona las membresías de los clientes.</p>
          </div>
        </div>

        <div className="flex gap-2 mb-5">
          <button onClick={() => setTab("planes")} className="px-4 py-2 rounded-xl text-sm font-bold"
            style={{ backgroundColor: tab === "planes" ? BID_NAVY : "#fff", color: tab === "planes" ? BID_GOLD : BID_NAVY, border: `1px solid ${tab === "planes" ? BID_NAVY : "#E5E7EB"}` }}>
            Planes
          </button>
          <button onClick={() => setTab("membresias")} className="px-4 py-2 rounded-xl text-sm font-bold"
            style={{ backgroundColor: tab === "membresias" ? BID_NAVY : "#fff", color: tab === "membresias" ? BID_GOLD : BID_NAVY, border: `1px solid ${tab === "membresias" ? BID_NAVY : "#E5E7EB"}` }}>
            Membresías de clientes
          </button>
        </div>

        {tab === "planes" ? (
          <div>
            <div className="flex justify-end mb-3">
              <button onClick={() => { setModalPlan(null); setShowModal(true); }} className="flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-sm"
                style={{ backgroundColor: BID_GOLD, color: BID_NAVY }}>
                <Plus className="w-4 h-4" /> Nuevo plan
              </button>
            </div>
            {lPlanes ? (
              <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" style={{ color: BID_NAVY }} /></div>
            ) : planes.length === 0 ? (
              <div className="bg-white rounded-xl p-10 text-center text-gray-400 border" style={{ borderColor: "#E5E7EB" }}>
                No hay planes. Crea el primero con el botón de arriba — tú cargas los precios reales.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {planes.map((p) => (
                  <div key={p.id} className="bg-white rounded-xl p-4 border" style={{ borderColor: "#E5E7EB", opacity: p.active === false ? 0.6 : 1 }}>
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-extrabold" style={{ color: BID_NAVY }}>{p.name}</p>
                        <p className="text-sm text-gray-500">{money(p.price)} / {p.periodicity === "anual" ? "año" : "mes"}</p>
                      </div>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${p.active === false ? "" : ""}`}
                        style={{ backgroundColor: p.active === false ? "#F1F5F9" : "#DCFCE7", color: p.active === false ? "#64748B" : "#15803D" }}>
                        {p.active === false ? "Inactivo" : "Activo"}
                      </span>
                    </div>
                    <p className="text-xs text-gray-400 mt-1">Orden: {p.order_index ?? 0}</p>
                    {p.description && <p className="text-sm text-gray-600 mt-2">{p.description}</p>}
                    <ul className="mt-2 space-y-1">
                      {(p.benefits || []).slice(0, 4).map((b, i) => <li key={i} className="text-xs text-gray-500">• {b}</li>)}
                    </ul>
                    <div className="flex gap-2 mt-3">
                      <button onClick={() => { setModalPlan(p); setShowModal(true); }} className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg" style={{ backgroundColor: "#F4F6F8", color: BID_NAVY }}>
                        <Pencil className="w-3.5 h-3.5" /> Editar
                      </button>
                      <button onClick={() => toggleActive(p)} className="flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg" style={{ backgroundColor: "#F4F6F8", color: BID_NAVY }}>
                        <Power className="w-3.5 h-3.5" /> {p.active === false ? "Activar" : "Desactivar"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div>
            {lMem ? (
              <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin" style={{ color: BID_NAVY }} /></div>
            ) : membresias.length === 0 ? (
              <div className="bg-white rounded-xl p-10 text-center text-gray-400 border" style={{ borderColor: "#E5E7EB" }}>
                <Users className="w-8 h-8 mx-auto mb-2 opacity-30" /> Sin membresías de clientes todavía.
              </div>
            ) : (
              <div className="bg-white rounded-xl border overflow-x-auto" style={{ borderColor: "#E5E7EB" }}>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-gray-400 text-left" style={{ backgroundColor: "#F8FAFC" }}>
                      <th className="px-4 py-2.5 font-medium">Cliente</th>
                      <th className="px-4 py-2.5 font-medium">Plan</th>
                      <th className="px-4 py-2.5 font-medium">Estado</th>
                      <th className="px-4 py-2.5 font-medium">Inicio</th>
                      <th className="px-4 py-2.5 font-medium">Renovación</th>
                      <th className="px-4 py-2.5 font-medium text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {membresias.map((m) => {
                      const s = STATUS_STYLE[m.status] || STATUS_STYLE.pendiente;
                      return (
                        <tr key={m.id} className="border-t" style={{ borderColor: "#F1F5F9" }}>
                          <td className="px-4 py-3">
                            <p className="font-semibold" style={{ color: BID_NAVY }}>{m.client_name || "—"}</p>
                            <p className="text-xs text-gray-400">{m.client_email || ""}</p>
                          </td>
                          <td className="px-4 py-3">{m.plan_name}<span className="text-xs text-gray-400 block">{money(m.price)} / {m.periodicity === "anual" ? "año" : "mes"}</span></td>
                          <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full text-xs font-bold" style={{ backgroundColor: s.bg, color: s.color }}>{s.label}</span></td>
                          <td className="px-4 py-3 text-gray-600">{m.start_date ? formatearFecha(m.start_date) : "—"}</td>
                          <td className="px-4 py-3 text-gray-600">{m.next_renewal_date ? formatearFecha(m.next_renewal_date) : "—"}</td>
                          <td className="px-4 py-3 text-right">
                            {m.status !== "activa" && (
                              <button onClick={() => activar(m)} className="text-xs font-bold px-3 py-1.5 rounded-lg text-white mr-1" style={{ backgroundColor: "#15803D" }}>Activar</button>
                            )}
                            {m.status === "activa" && (
                              <button onClick={() => cancelar(m)} className="text-xs font-bold px-3 py-1.5 rounded-lg" style={{ backgroundColor: "#FEE2E2", color: "#B91C1C" }}>Cancelar</button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {showModal && <MembresiaPlanModal plan={modalPlan} onClose={() => setShowModal(false)} onSave={savePlan} />}
      </main>
    </div>
  );
}