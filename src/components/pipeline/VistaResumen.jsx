import React, { useMemo } from "react";
import { Calendar, AlertTriangle, Clock, Phone, MapPin, Zap, FileText } from "lucide-react";

function serviceLabel(val) {
  const map = {
    plomeria: "Plomería", electricidad: "Electricidad", pintura: "Pintura",
    impermeabilizacion: "Impermeabilización", carpinteria: "Carpintería",
    cerrajeria: "Cerrajería", mantenimiento_general: "Mant. General", otro: "Otro",
  };
  return map[val] || val || "—";
}

function stageLabel(s) {
  const map = { leads: "Lead", cotizados: "Cotizado", programados: "Programado", en_ejecucion: "En Ejecución" };
  return map[s] || s;
}

function stageBadge(s) {
  const map = {
    leads:        "bg-gray-100 text-gray-600",
    cotizados:    "bg-blue-100 text-blue-700",
    programados:  "bg-amber-100 text-amber-800",
    en_ejecucion: "bg-orange-100 text-orange-800",
  };
  return map[s] || "bg-gray-100 text-gray-500";
}

// Lunes de la semana actual (lunes-domingo)
function getWeekRange() {
  const now = new Date();
  const day = now.getDay(); // 0=dom
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(now);
  monday.setDate(now.getDate() + diffToMonday);
  monday.setHours(0, 0, 0, 0);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);
  return { monday, sunday };
}

function dayLabel(dateStr) {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("es-MX", { weekday: "long", day: "2-digit", month: "short" });
}

function LeadRow({ lead, highlight }) {
  return (
    <div className={`flex flex-col sm:flex-row sm:items-center gap-2 px-4 py-3 rounded-xl border transition-all ${highlight ? "border-amber-300 bg-amber-50" : "border-gray-100 bg-white"}`}>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-bold text-gray-900 text-sm">{lead.client_name}</span>
          <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${stageBadge(lead.stage)}`}>
            {stageLabel(lead.stage)}
          </span>
          <span className="text-xs text-gray-400">{serviceLabel(lead.service_type)}</span>
          {lead.folio && <span className="text-xs text-gray-300">{lead.folio}</span>}
        </div>
        <div className="flex flex-wrap gap-3 mt-1">
          {lead.client_phone && (
            <a href={`tel:${lead.client_phone}`} className="flex items-center gap-1 text-xs text-blue-500">
              <Phone className="w-3 h-3" />{lead.client_phone}
            </a>
          )}
          {lead.address && (
            <span className="flex items-center gap-1 text-xs text-gray-400 truncate max-w-xs">
              <MapPin className="w-3 h-3 shrink-0" />{lead.address}
            </span>
          )}
        </div>
        {lead.notes && (
          <p className="text-xs text-gray-500 mt-1 italic truncate max-w-md">{lead.notes}</p>
        )}
      </div>
      <div className="flex flex-col items-end shrink-0 gap-1">
        {lead.estimated_amount > 0 && (
          <span className="font-extrabold text-sm text-[#013144]">${(lead.estimated_amount).toLocaleString()}</span>
        )}
        {lead.service_date && (
          <span className="flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
            <Calendar className="w-3 h-3" />
            {dayLabel(lead.service_date)}
            {lead.service_time && ` · ${lead.service_time}`}
          </span>
        )}
      </div>
    </div>
  );
}

export default function VistaResumen({ leads }) {
  const { monday, sunday } = useMemo(() => getWeekRange(), []);



  // Programados esta semana (service_date dentro del rango lunes-domingo)
  const programadosSemana = useMemo(() => {
    return leads.filter(l => {
      if (!l.service_date) return false;
      if (l.stage !== "programados") return false;
      const d = new Date(l.service_date + "T12:00:00");
      return d >= monday && d <= sunday;
    }).sort((a, b) => a.service_date.localeCompare(b.service_date));
  }, [leads, monday, sunday]);

  // En ejecución actualmente
  const enEjecucion = useMemo(() => {
    return leads.filter(l => l.stage === "en_ejecucion");
  }, [leads]);

  // Cotizados esta semana (updated_date o created_date dentro del rango)
  const cotizadosSemana = useMemo(() => {
    return leads.filter(l => {
      if (l.stage !== "cotizados") return false;
      const d = new Date(l.updated_date || l.created_date);
      return d >= monday && d <= sunday;
    }).sort((a, b) => new Date(b.updated_date || b.created_date) - new Date(a.updated_date || a.created_date));
  }, [leads, monday, sunday]);

  // Leads sin movimiento por más de 7 días en etapas activas (sin contar completados/perdidos)
  const stale = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    const active = ["leads", "cotizados", "programados", "en_ejecucion"];
    return leads.filter(l => {
      if (!active.includes(l.stage)) return false;
      const updated = new Date(l.updated_date || l.created_date);
      return updated < cutoff;
    }).sort((a, b) => new Date(a.updated_date || a.created_date) - new Date(b.updated_date || b.created_date));
  }, [leads]);

  const weekLabel = `${monday.toLocaleDateString("es-MX", { day: "2-digit", month: "short" })} – ${sunday.toLocaleDateString("es-MX", { day: "2-digit", month: "short" })}`;

  return (
    <div className="space-y-5 p-3 md:p-6 max-w-4xl mx-auto">

      {/* Programados esta semana */}
      <div>
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <Calendar className="w-5 h-5 text-[#013144]" />
          <h2 className="font-extrabold text-gray-900 text-sm md:text-base">Programados esta semana</h2>
          <span className="text-xs text-gray-400 font-medium">{weekLabel}</span>
          <span className="ml-auto text-xs font-bold px-2.5 py-1 rounded-full bg-[#013144] text-white">
            {programadosSemana.length}
          </span>
        </div>
        {programadosSemana.length === 0 ? (
          <div className="text-center py-8 rounded-2xl border-2 border-dashed border-gray-200 text-gray-400">
            <Calendar className="w-7 h-7 mx-auto mb-2 opacity-30" />
            <p className="font-semibold text-sm">Sin trabajos programados esta semana</p>
          </div>
        ) : (
          <div className="space-y-2">
            {programadosSemana.map(l => <LeadRow key={l.id} lead={l} highlight />)}
          </div>
        )}
      </div>

      {/* En ejecución */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <Zap className="w-5 h-5 text-orange-500" />
          <h2 className="font-extrabold text-gray-900 text-sm md:text-base">En ejecución ahora</h2>
          {enEjecucion.length > 0 && (
            <span className="ml-auto text-xs font-bold px-2.5 py-1 rounded-full bg-orange-500 text-white">
              {enEjecucion.length}
            </span>
          )}
        </div>
        {enEjecucion.length === 0 ? (
          <div className="text-center py-8 rounded-2xl border-2 border-dashed border-gray-200 text-gray-400">
            <Zap className="w-7 h-7 mx-auto mb-2 opacity-30" />
            <p className="font-semibold text-sm">Sin trabajos en ejecución</p>
          </div>
        ) : (
          <div className="space-y-2">
            {enEjecucion.map(l => <LeadRow key={l.id} lead={l} highlight={false} />)}
          </div>
        )}
      </div>

      {/* Cotizados esta semana — pendientes de respuesta */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <FileText className="w-5 h-5 text-blue-500" />
          <h2 className="font-extrabold text-gray-900 text-sm md:text-base">Cotizados esta semana</h2>
          <span className="hidden sm:inline text-xs text-gray-400">sin respuesta</span>
          {cotizadosSemana.length > 0 && (
            <span className="ml-auto text-xs font-bold px-2.5 py-1 rounded-full bg-blue-500 text-white">
              {cotizadosSemana.length}
            </span>
          )}
        </div>
        {cotizadosSemana.length === 0 ? (
          <div className="text-center py-8 rounded-2xl border-2 border-dashed border-gray-200 text-gray-400">
            <FileText className="w-7 h-7 mx-auto mb-2 opacity-30" />
            <p className="font-semibold text-sm">Sin cotizaciones enviadas esta semana</p>
          </div>
        ) : (
          <div className="space-y-2">
            {cotizadosSemana.map(l => <LeadRow key={l.id} lead={l} highlight={false} />)}
          </div>
        )}
      </div>

      {/* Leads sin movimiento +7 días */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <AlertTriangle className="w-5 h-5 text-amber-500" />
          <h2 className="font-extrabold text-gray-900 text-sm md:text-base">Sin movimiento +7 días</h2>
          <span className="hidden sm:inline text-xs text-gray-400 ml-1">(leads, cotizados, programados o en ejecución)</span>
          {stale.length > 0 && (
            <span className="ml-auto text-xs font-bold px-2.5 py-1 rounded-full bg-amber-500 text-white">
              {stale.length}
            </span>
          )}
        </div>

        {stale.length === 0 ? (
          <div className="text-center py-10 rounded-2xl border-2 border-dashed border-gray-200 text-gray-400">
            <Clock className="w-8 h-8 mx-auto mb-2 opacity-30" />
            <p className="font-semibold text-sm">¡Todo al día! Sin leads estancados</p>
          </div>
        ) : (
          <div className="space-y-2">
            {stale.map(l => {
              const daysAgo = Math.floor((Date.now() - new Date(l.updated_date || l.created_date)) / 86400000);
              return (
                <div key={l.id} className="relative">
                  <LeadRow lead={l} highlight={false} />
                  <span className="absolute top-2 right-3 text-xs text-amber-600 font-bold bg-amber-100 px-2 py-0.5 rounded-full">
                    {daysAgo}d sin cambios
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}