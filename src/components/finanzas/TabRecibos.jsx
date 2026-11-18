import React, { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { X, FileText, Eye } from "lucide-react";

const TIPO_LABELS = { ing:"Ingreso", mat:"Material", mob:"Mano de Obra", gop:"Gasto Op." };
const TIPO_COLORS = { ing:"bg-green-100 text-green-700", mat:"bg-amber-100 text-amber-700", mob:"bg-blue-100 text-blue-700", gop:"bg-red-100 text-red-700" };

const MONTHS = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];

function VisorModal({ movimiento, onClose }) {
  const url = movimiento.ticket_url;
  const isPDF = url && (url.toLowerCase().includes(".pdf") || url.toLowerCase().includes("pdf"));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-gray-100 shrink-0">
          <div>
            <p className="font-bold text-gray-900 text-sm">{movimiento.descripcion}</p>
            <p className="text-xs text-gray-400">{movimiento.fecha} · ${Math.round(movimiento.monto).toLocaleString("es-MX")}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 ml-4">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-hidden rounded-b-2xl">
          {isPDF ? (
            <iframe src={url} className="w-full h-full min-h-[500px]" title="Recibo PDF" />
          ) : (
            <img src={url} alt="Recibo" className="w-full h-full object-contain max-h-[500px]" />
          )}
        </div>
      </div>
    </div>
  );
}

export default function TabRecibos() {
  const [filterTipo, setFilterTipo] = useState("");
  const [filterMes, setFilterMes] = useState("");
  const [visor, setVisor] = useState(null);

  const { data: movimientos = [], isLoading } = useQuery({
    queryKey: ["finanza-movimientos"],
    queryFn: () => base44.entities.FinanzaMovimiento.list("-fecha", 1000),
  });

  const conRecibo = useMemo(() => {
    return movimientos
      .filter(m => m.ticket_url)
      .filter(m => !filterTipo || m.tipo === filterTipo)
      .filter(m => {
        if (!filterMes) return true;
        if (!m.fecha) return false;
        const mes = new Date(m.fecha + "T12:00:00").getMonth() + 1;
        return mes === parseInt(filterMes);
      });
  }, [movimientos, filterTipo, filterMes]);

  const selectCls = "border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/30 bg-white";

  const isPDF = (url) => url && (url.toLowerCase().includes(".pdf") || url.toLowerCase().includes("pdf"));

  return (
    <div className="space-y-4">
      {/* Filtros */}
      <div className="flex flex-wrap gap-2">
        <select className={selectCls} value={filterTipo} onChange={e => setFilterTipo(e.target.value)}>
          <option value="">Todos los tipos</option>
          <option value="ing">Ingreso</option>
          <option value="mat">Material</option>
          <option value="mob">Mano de Obra</option>
          <option value="gop">Gasto Op.</option>
        </select>
        <select className={selectCls} value={filterMes} onChange={e => setFilterMes(e.target.value)}>
          <option value="">Todos los meses</option>
          {MONTHS.map((m, i) => <option key={i + 1} value={String(i + 1)}>{m}</option>)}
        </select>
      </div>

      {isLoading ? (
        <div className="text-center py-16 text-gray-400 text-sm">Cargando...</div>
      ) : conRecibo.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <p className="text-3xl mb-2">🧾</p>
          <p className="font-semibold">Sin recibos registrados</p>
          <p className="text-xs mt-1">Adjunta recibos/tickets al registrar movimientos</p>
        </div>
      ) : (
        <>
          {/* Galería */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {conRecibo.map(m => (
              <div
                key={m.id}
                className="bg-white rounded-xl shadow-sm overflow-hidden cursor-pointer hover:shadow-md transition-shadow"
                onClick={() => setVisor(m)}
              >
                <div className="h-32 bg-gray-50 flex items-center justify-center overflow-hidden">
                  {isPDF(m.ticket_url) ? (
                    <div className="flex flex-col items-center gap-2 text-gray-400">
                      <FileText className="w-10 h-10" />
                      <span className="text-xs font-semibold">PDF</span>
                    </div>
                  ) : (
                    <img src={m.ticket_url} alt="ticket" className="w-full h-full object-cover" />
                  )}
                </div>
                <div className="p-3">
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${TIPO_COLORS[m.tipo]}`}>{TIPO_LABELS[m.tipo]}</span>
                  <p className="text-xs text-gray-700 mt-1 truncate font-medium">{m.descripcion}</p>
                  <p className="text-xs text-gray-400">{m.fecha}</p>
                  <p className={`text-sm font-bold mt-1 ${m.tipo === "ing" ? "text-green-600" : "text-red-500"}`}>
                    {m.tipo === "ing" ? "+" : "−"}${Math.round(m.monto).toLocaleString("es-MX")}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Tabla */}
          <div className="bg-white rounded-xl shadow-sm overflow-hidden">
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    {["Fecha","Tipo","Descripción","Monto",""].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-bold text-gray-400 uppercase">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {conRecibo.map(m => (
                    <tr key={m.id} className="border-b border-gray-50 hover:bg-gray-50">
                      <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">{m.fecha}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${TIPO_COLORS[m.tipo]}`}>{TIPO_LABELS[m.tipo]}</span>
                      </td>
                      <td className="px-4 py-3 text-gray-700 max-w-[200px] truncate">{m.descripcion}</td>
                      <td className={`px-4 py-3 font-bold text-xs tabular-nums ${m.tipo === "ing" ? "text-green-600" : "text-red-500"}`}>
                        {m.tipo === "ing" ? "+" : "−"}${Math.round(m.monto).toLocaleString("es-MX")}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => setVisor(m)}
                          className="flex items-center gap-1.5 text-xs text-[#1E3A8A] hover:text-[#1e2d6e] font-semibold"
                        >
                          <Eye className="w-3.5 h-3.5" /> Ver recibo
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile */}
            <div className="sm:hidden divide-y divide-gray-50">
              {conRecibo.map(m => (
                <div key={m.id} className="px-4 py-3 flex items-center gap-3">
                  <div className="w-12 h-12 rounded-lg bg-gray-50 flex items-center justify-center shrink-0 overflow-hidden">
                    {isPDF(m.ticket_url) ? <FileText className="w-6 h-6 text-gray-400" /> : <img src={m.ticket_url} alt="" className="w-full h-full object-cover" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-700 truncate">{m.descripcion}</p>
                    <p className="text-xs text-gray-400">{m.fecha}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className={`text-sm font-bold ${m.tipo === "ing" ? "text-green-600" : "text-red-500"}`}>
                      {m.tipo === "ing" ? "+" : "−"}${Math.round(m.monto).toLocaleString("es-MX")}
                    </p>
                    <button onClick={() => setVisor(m)} className="text-xs text-[#1E3A8A] font-semibold flex items-center gap-1 ml-auto mt-0.5">
                      <Eye className="w-3 h-3" /> Ver
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {visor && <VisorModal movimiento={visor} onClose={() => setVisor(null)} />}
    </div>
  );
}