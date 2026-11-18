import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Star, MapPin, Award, Loader2, Phone, Mail, Trophy } from "lucide-react";
import { SPEC_LABELS } from "@/lib/biderStages";
import { nivelFromPuntos, LEVELS } from "@/lib/productividad";

export default function PerfilView({ technician, available, onToggleAvailability, toggling }) {
  const { data: rankData } = useQuery({
    queryKey: ["bider-ranking"],
    queryFn: () => base44.functions.invoke("getMyRanking", {}).then(r => r.data),
  });

  const ranking = rankData?.ranking || [];
  const myEntry = ranking.find(r => r.technician_id === technician.id);
  const points = myEntry?.points ?? technician.puntos_productividad ?? 0;
  const nivel = nivelFromPuntos(points);
  const position = myEntry?.position;
  const adelantadas = myEntry?.adelantadas ?? technician.actividades_adelantadas ?? 0;
  const totalTechs = ranking.length;

  const idx = LEVELS.findIndex(l => l.name === nivel.name);
  const next = LEVELS[idx + 1];
  let barPct = 100, toNext = 0;
  if (next) {
    const span = next.min - nivel.min;
    const done = points - nivel.min;
    barPct = Math.min(100, Math.max(0, Math.round((done / span) * 100)));
    toNext = Math.max(0, next.min - points);
  }

  return (
    <div className="max-w-lg mx-auto px-4 py-4 space-y-4">
      <h1 className="text-2xl font-extrabold" style={{ color: "#013144" }}>Mi perfil</h1>

      {/* Tarjeta de identidad */}
      <div className="bg-white rounded-2xl p-5 flex items-center gap-4">
        {technician.photo_url ? (
          <img src={technician.photo_url} className="w-16 h-16 rounded-full object-cover" alt={technician.name} />
        ) : (
          <div className="w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold"
            style={{ backgroundColor: "#013144", color: "#FFCC16" }}>{technician.name?.charAt(0)}</div>
        )}
        <div className="flex-1 min-w-0">
          <p className="font-bold text-lg truncate" style={{ color: "#013144" }}>{technician.name}</p>
          <p className="text-sm text-gray-500 flex items-center gap-1.5 truncate"><Mail className="w-3.5 h-3.5" />{technician.email}</p>
          {technician.phone && <p className="text-sm text-gray-500 flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" />{technician.phone}</p>}
          <p className="text-sm flex items-center gap-1 mt-1">
            <Star className="w-4 h-4 text-amber-500" />
            {technician.average_rating?.toFixed(1) ?? "5.0"} · {technician.total_jobs ?? 0} trabajos
          </p>
        </div>
      </div>

      {/* Productividad / Ranking */}
      <div className="bg-white rounded-2xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <Trophy className="w-5 h-5" style={{ color: "#FFCC16" }} />
          <p className="font-bold text-base" style={{ color: "#013144" }}>Productividad</p>
        </div>
        <div className="flex items-center gap-3 mb-3">
          <div className="w-14 h-14 rounded-full flex items-center justify-center text-2xl shrink-0"
            style={{ backgroundColor: nivel.color + "22" }}>{nivel.icon}</div>
          <div className="min-w-0 flex-1">
            <p className="font-extrabold text-lg" style={{ color: nivel.color }}>{nivel.name}</p>
            <p className="text-sm text-gray-500">{points} puntos</p>
            {position != null && <p className="text-xs text-gray-400">Posición #{position} de {totalTechs}</p>}
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs text-gray-400">Adelantadas</p>
            <p className="font-extrabold text-xl" style={{ color: "#013144" }}>{adelantadas}</p>
          </div>
        </div>

        {next ? (
          <div>
            <div className="flex justify-between text-[10px] text-gray-400 mb-1">
              <span>{nivel.name}</span>
              <span>Faltan {toNext} pts para {next.name}</span>
            </div>
            <div className="h-2 rounded-full bg-gray-200 overflow-hidden">
              <div className="h-2 rounded-full" style={{ width: barPct + "%", backgroundColor: nivel.color }} />
            </div>
          </div>
        ) : (
          <p className="text-xs font-semibold text-center py-1" style={{ color: nivel.color }}>¡Nivel máximo alcanzado! 💠</p>
        )}

        <p className="text-xs font-bold uppercase text-gray-400 mb-2 mt-4">Ranking de técnicos</p>
        <div className="space-y-1.5">
          {ranking.length === 0 && <p className="text-sm text-gray-400">Cargando ranking...</p>}
          {ranking.slice(0, 5).map(r => {
            const rl = nivelFromPuntos(r.points);
            const me = r.technician_id === technician.id;
            return (
              <div key={r.technician_id}
                className={`flex items-center gap-2 p-2 rounded-lg ${me ? "bg-yellow-50 border border-yellow-200" : "bg-gray-50"}`}>
                <span className="w-6 text-center font-bold text-sm" style={{ color: "#013144" }}>{r.position}</span>
                <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                  style={{ backgroundColor: me ? "#FFCC16" : "#E5E7EB", color: me ? "#013144" : "#6B7280" }}>
                  {r.name?.charAt(0)}
                </div>
                <p className="text-sm font-medium flex-1 truncate">{r.name}{me ? " (tú)" : ""}</p>
                <span className="text-sm">{rl.icon}</span>
                <span className="text-sm font-bold" style={{ color: "#013144" }}>{r.points}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Disponibilidad */}
      <div className="bg-white rounded-2xl p-4 flex items-center justify-between">
        <div className="flex-1">
          <p className="font-bold text-base" style={{ color: "#013144" }}>Acepto órdenes</p>
          <p className="text-xs text-gray-400">{available ? "Disponible para recibir trabajos" : "No disponible"}</p>
        </div>
        <button onClick={onToggleAvailability} disabled={toggling}
          className="relative inline-flex h-9 w-16 items-center rounded-full transition-colors disabled:opacity-60 shrink-0"
          style={{ backgroundColor: available ? "#16A34A" : "#94A3B8", minHeight: 36 }}>
          {toggling ? <Loader2 className="w-5 h-5 absolute left-1/2 -translate-x-1/2 text-white animate-spin" />
            : <span className="inline-block h-7 w-7 rounded-full bg-white transition-transform"
              style={{ transform: available ? "translateX(34px)" : "translateX(4px)" }} />}
        </button>
      </div>

      {/* Especialidades */}
      {technician.specialties?.length > 0 && (
        <div className="bg-white rounded-2xl p-4">
          <p className="text-xs text-gray-400 uppercase font-semibold mb-2">Especialidades</p>
          <div className="flex flex-wrap gap-2">
            {technician.specialties.map(s => (
              <span key={s} className="text-xs font-semibold px-2.5 py-1.5 rounded-full"
                style={{ backgroundColor: "#FFCC16", color: "#013144" }}>{SPEC_LABELS[s] || s}</span>
            ))}
          </div>
        </div>
      )}

      {/* Certificaciones */}
      {technician.certification_history?.length > 0 ? (
        <div className="bg-white rounded-2xl p-4">
          <p className="text-xs text-gray-400 uppercase font-semibold mb-2 flex items-center gap-1.5"><Award className="w-4 h-4" />Certificaciones / Cursos</p>
          <div className="space-y-2">
            {technician.certification_history.map((c, i) => (
              <div key={i} className="flex items-center gap-2 p-2 rounded-lg bg-blue-50 border border-blue-100">
                <Award className="w-4 h-4 text-blue-600 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{c.name}</p>
                  {c.date && <p className="text-xs text-gray-400">{c.date}{c.notes ? ` · ${c.notes}` : ""}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl p-4">
          <p className="text-xs text-gray-400 uppercase font-semibold mb-1 flex items-center gap-1.5"><Award className="w-4 h-4" />Certificaciones / Cursos</p>
          <p className="text-sm text-gray-400">Aún no tienes cursos registrados. La administración los agregará al certificarte.</p>
        </div>
      )}

      {/* Tarifa y zona */}
      <div className="bg-white rounded-2xl p-4 text-sm text-gray-600 space-y-1">
        <p className="flex items-center gap-2"><MapPin className="w-4 h-4 text-gray-400" /> {technician.work_zone || technician.city || "—"}</p>
        {technician.base_rate != null && <p>Tarifa base: <strong>${Number(technician.base_rate).toLocaleString("es-MX")}</strong></p>}
      </div>

      <p className="text-xs text-gray-400 text-center">Para editar tus datos, contacta a administración.</p>
    </div>
  );
}