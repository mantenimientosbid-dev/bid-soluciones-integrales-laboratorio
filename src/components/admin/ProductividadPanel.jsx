import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Zap, Trophy, Save } from "lucide-react";
import { nivelFromPuntos } from "@/lib/productividad";
import { toast } from "sonner";

export default function ProductividadPanel() {
  const queryClient = useQueryClient();
  const { data: settings = [] } = useQuery({
    queryKey: ["op-settings"],
    queryFn: () => base44.entities.OpSettings.list(null, 5),
  });
  const rec = settings[0];
  const [bono, setBono] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded) return;
    if (rec) { setBono(String(rec.bono_adelantar ?? 50)); setLoaded(true); }
    else if (settings && settings.length === 0 && bono === "") { setBono("50"); setLoaded(true); }
  }, [rec, settings, loaded, bono]);

  const { data: rankData } = useQuery({
    queryKey: ["admin-ranking"],
    queryFn: () => base44.functions.invoke("getMyRanking", {}).then(r => r.data),
  });

  const saveMutation = useMutation({
    mutationFn: async (val) => {
      const num = Number(val);
      if (!Number.isFinite(num) || num < 0) throw new Error("Monto inválido");
      if (rec) await base44.entities.OpSettings.update(rec.id, { bono_adelantar: num });
      else await base44.entities.OpSettings.create({ role: "admin", bono_adelantar: num });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["op-settings"] });
      toast.success("Bono por actividad adelantada actualizado");
    },
    onError: (e) => toast.error(e?.message || "Error al guardar"),
  });

  const ranking = rankData?.ranking || [];

  return (
    <div className="px-6 pb-4 grid grid-cols-1 lg:grid-cols-3 gap-3">
      {/* Bono config */}
      <div className="bg-white rounded-xl p-4 lg:col-span-1" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.05)" }}>
        <div className="flex items-center gap-2 mb-1">
          <Zap className="w-4 h-4" style={{ color: "#FFCC16" }} />
          <p className="font-bold text-sm" style={{ color: "#013144" }}>Bono por actividad adelantada</p>
        </div>
        <p className="text-xs text-gray-400 mb-3">
          Pago extra fijo (MXN) que gana el técnico por cada actividad adelantada y completada. Sale del margen, no del precio al cliente.
        </p>
        <div className="flex gap-2">
          <div className="flex items-center rounded-lg border border-gray-200 px-2 flex-1">
            <span className="text-gray-400 text-sm">$</span>
            <input type="number" min={0} value={bono} onChange={e => setBono(e.target.value)}
              className="w-full px-2 py-2 text-sm outline-none" />
          </div>
          <button onClick={() => saveMutation.mutate(bono)} disabled={saveMutation.isPending}
            className="flex items-center gap-1 px-3 rounded-lg text-sm font-bold text-white disabled:opacity-60"
            style={{ backgroundColor: "#013144" }}>
            <Save className="w-4 h-4" /> Guardar
          </button>
        </div>
      </div>

      {/* Ranking */}
      <div className="bg-white rounded-xl p-4 lg:col-span-2" style={{ boxShadow: "0 1px 6px rgba(0,0,0,0.05)" }}>
        <div className="flex items-center gap-2 mb-2">
          <Trophy className="w-4 h-4" style={{ color: "#FFCC16" }} />
          <p className="font-bold text-sm" style={{ color: "#013144" }}>Ranking de productividad</p>
          <span className="text-xs text-gray-400 ml-auto">+1 pt por actividad a tiempo · +2 pt por adelantada</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-400 uppercase">
                <th className="text-left py-1.5">#</th>
                <th className="text-left py-1.5">Técnico</th>
                <th className="text-right py-1.5">Puntos</th>
                <th className="text-left py-1.5">Nivel</th>
                <th className="text-right py-1.5">Adelantadas</th>
              </tr>
            </thead>
            <tbody>
              {ranking.length === 0 && (
                <tr><td colSpan={5} className="text-center text-gray-400 py-4">Sin datos aún</td></tr>
              )}
              {ranking.map(r => {
                const lvl = nivelFromPuntos(r.points);
                return (
                  <tr key={r.technician_id} className="border-t border-gray-50">
                    <td className="py-1.5 font-bold" style={{ color: "#013144" }}>{r.position}</td>
                    <td className="py-1.5">{r.name}</td>
                    <td className="py-1.5 text-right font-bold">{r.points}</td>
                    <td className="py-1.5">
                      <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: lvl.color + "22", color: lvl.color }}>
                        {lvl.icon} {lvl.name}
                      </span>
                    </td>
                    <td className="py-1.5 text-right">{r.adelantadas}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}