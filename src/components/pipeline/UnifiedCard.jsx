import React from "react";
import {
  User, Pencil, ExternalLink, Calendar, CalendarClock, Zap, CheckCircle,
  XCircle, FileText, AlertTriangle, ClipboardCheck, Camera, MapPin,
} from "lucide-react";
import { serviceLabel, sourceLabel, formatDate } from "@/lib/pipelineMapper";

// ── Tarjeta unificada para PipelineLeads y ServiceOrders ───────────────────────
// item.unifiedStage determina en qué columna se muestra (mapeo solo display).
// "Ver operación" aparece solo si el trabajo tiene un OpProject vinculado.
export default function UnifiedCard({ item, onAction, onEdit, onClick, onVerOperacion, onRegistrarEvidencia, onIniciarServicio }) {
  const isLead = item.type === "lead";
  const isUnmapped = item.unifiedStage === "revisar";

  const stop = (fn) => (e) => { e.stopPropagation(); fn(); };

  const ActionBtn = ({ label, icon, color, bg, action }) => (
    <button
      onClick={stop(() => onAction(action, item))}
      className="flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] md:text-xs font-semibold transition-all hover:opacity-80"
      style={{ backgroundColor: bg, color }}
    >
      {icon}
      <span>{label}</span>
    </button>
  );

  const renderActions = () => {
    if (isLead) {
      switch (item.unifiedStage) {
        case "nuevo":
          return (
            <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-gray-100">
              {item.borradorCot && (
                <ActionBtn label="Continuar cotización" icon={<FileText className="w-3 h-3" />} color="#92400E" bg="#FFFBEB" action="continuar" />
              )}
              <ActionBtn label="Cotizar" icon={<FileText className="w-3 h-3" />} color="#013144" bg="#E0F2FE" action="cotizar" />
            </div>
          );
        case "cotizado":
          return (
            <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-gray-100">
              {item.borradorCot && (
                <ActionBtn label="Continuar cotización" icon={<FileText className="w-3 h-3" />} color="#92400E" bg="#FFFBEB" action="continuar" />
              )}
              <ActionBtn label="Agendar" icon={<Calendar className="w-3 h-3" />} color="#92400E" bg="#FFFBEB" action="programar" />
              <ActionBtn label="Cancelar" icon={<XCircle className="w-3 h-3" />} color="#991B1B" bg="#FEF2F2" action="perder" />
            </div>
          );
        case "agendado":
          return (
            <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-gray-100">
              <ActionBtn label="Reagendar" icon={<CalendarClock className="w-3 h-3" />} color="#92400E" bg="#FFFBEB" action="reprogramar" />
              <ActionBtn label="Iniciar servicio" icon={<Zap className="w-3 h-3" />} color="#C2410C" bg="#FFF7ED" action="iniciar" />
              <ActionBtn label="Cancelar" icon={<XCircle className="w-3 h-3" />} color="#991B1B" bg="#FEF2F2" action="perder" />
            </div>
          );
        case "en_servicio":
          return (
            <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-gray-100">
              <ActionBtn label="Completar" icon={<CheckCircle className="w-3 h-3" />} color="#166534" bg="#F0FDF4" action="completar" />
            </div>
          );
        default:
          return null;
      }
    }

    // Order actions
    switch (item.unifiedStage) {
      case "nuevo":
        return (
          <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-gray-100">
            <ActionBtn label="Confirmar" icon={<CheckCircle className="w-3 h-3" />} color="#013144" bg="#E0F2FE" action="confirmar" />
          </div>
        );
      case "agendado":
        return (
          <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-gray-100">
            <ActionBtn label="Iniciar servicio" icon={<Zap className="w-3 h-3" />} color="#C2410C" bg="#FFF7ED" action="iniciar_servicio" />
            <ActionBtn label="Cancelar" icon={<XCircle className="w-3 h-3" />} color="#991B1B" bg="#FEF2F2" action="cancelar" />
          </div>
        );
      case "en_camino":
        return (
          <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-gray-100">
            <ActionBtn label="Llegó — Iniciar servicio" icon={<Zap className="w-3 h-3" />} color="#C2410C" bg="#FFF7ED" action="iniciar_servicio" />
          </div>
        );
      case "en_servicio":
        return (
          <div className="flex flex-wrap gap-1 mt-2 pt-2 border-t border-gray-100">
            <ActionBtn label="Completar" icon={<CheckCircle className="w-3 h-3" />} color="#166534" bg="#F0FDF4" action="completar" />
          </div>
        );
      default:
        return null;
    }
  };

  const isAprobada = isLead && item.unifiedStage === "cotizado" && item.cotizacionAceptada;

  return (
    <div
      onClick={onClick ? stop(() => onClick(item)) : undefined}
      className={`rounded-xl p-2.5 md:p-3 transition-all border hover:shadow-md ${onClick ? "cursor-pointer" : ""} ${isAprobada ? "border-green-300 bg-green-50" : "border-gray-100 bg-white"}`}
      style={{ boxShadow: "0 1px 4px rgba(0,0,0,0.06)" }}
    >
      {isAprobada && (
        <div className="mb-1.5 flex items-center gap-1 px-2 py-1 rounded-lg bg-green-600 text-white">
          <CheckCircle className="w-3 h-3" />
          <span className="text-[10px] md:text-xs font-bold">Aprobada — falta agendar</span>
        </div>
      )}
      {/* Borrador de cotización en curso (no movió el lead a Cotizado) */}
      {isLead && item.borradorCot && (
        <div className="mb-1.5 flex items-center gap-1 px-2 py-1 rounded-lg" style={{ backgroundColor: "#FFF3D0", color: "#92400E" }}>
          <FileText className="w-3 h-3" />
          <span className="text-[10px] md:text-xs font-bold">Borrador de cotización · {item.borradorCot.folio}</span>
          <button
            onClick={stop(() => onAction("descartar_borrador", item))}
            className="ml-auto text-[10px] font-bold text-red-500 hover:underline"
          >Descartar</button>
        </div>
      )}
      {/* Cotizaciones existentes: total + vigente */}
      {isLead && item.cotizacionesCount > 0 && (
        <div className="mb-1 flex items-center gap-1 text-[9px] md:text-[10px] text-gray-500">
          <FileText className="w-2.5 h-2.5" />
          <span>{item.cotizacionesCount} cotización{item.cotizacionesCount === 1 ? "" : "es"}</span>
          {item.vigenteCot && <span className="font-semibold" style={{ color: "#013144" }}>· vigente {item.vigenteCot.folio}</span>}
        </div>
      )}
      {/* Folio + type badge + edit */}
      <div className="flex items-start justify-between gap-1 mb-1">
        <div className="flex items-center gap-1 min-w-0">
          <span className="text-[10px] md:text-xs font-bold text-gray-400 truncate">
            {item.folio || (isLead ? "Lead" : "Orden")}
          </span>
          {item.esPrueba && (
            <span className="flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700 font-bold shrink-0" title={`Cupón de prueba: ${item.cuponCodigo || ""}`}>
              <AlertTriangle className="w-2.5 h-2.5" /> PRUEBA
            </span>
          )}
          {isUnmapped && (
            <span className="flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded-full bg-orange-100 text-orange-700 font-medium shrink-0">
              <AlertTriangle className="w-2.5 h-2.5" /> Revisar
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span
            className="text-[9px] md:text-[10px] px-1.5 py-0.5 rounded-full font-medium"
            style={{
              backgroundColor: isLead ? "#E0F2FE" : "#FEF3C7",
              color: isLead ? "#013144" : "#92400E",
            }}
          >
            {isLead ? "Lead" : "Orden"}
          </span>
          {isLead && onEdit && (
            <button
              onClick={stop(() => onEdit(item.raw))}
              className="p-0.5 md:p-1 rounded-lg text-gray-400 hover:text-blue-500 hover:bg-blue-50 transition-all"
            >
              <Pencil className="w-2.5 h-2.5 md:w-3 md:h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Client name */}
      <p className="font-bold text-gray-900 text-xs md:text-sm leading-snug mb-1 truncate">
        {item.clientName || "—"}
      </p>

      {/* Service type */}
      {item.serviceType && (
        <span className="inline-block text-[9px] md:text-[10px] px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500 font-medium mb-1">
          {isLead ? serviceLabel(item.serviceType) : item.serviceType}
        </span>
      )}

      {/* Address + interior */}
      {item.address && (
        <div className="flex items-start gap-1 text-[9px] md:text-[10px] text-gray-500 mb-1">
          <MapPin className="w-2.5 h-2.5 mt-0.5 shrink-0 text-gray-400" />
          <span className="truncate">{item.address}{item.addressInterior ? ` · Int. ${item.addressInterior}` : ""}</span>
        </div>
      )}

      {/* Amount */}
      {item.amount > 0 && (
        <p className="text-sm md:text-base font-extrabold mb-1" style={{ color: "#013144" }}>
          ${(item.amount || 0).toLocaleString()}
        </p>
      )}

      {/* Fecha/hora programada destacada cuando ya está agendada */}
      {item.serviceDate ? (
        <div className="mt-1 mb-1 flex items-center gap-1.5 px-2 py-1.5 rounded-lg" style={{ backgroundColor: "#FFFBEB", border: "1px solid #FDE68A" }}>
          <Calendar className="w-3 h-3 shrink-0" style={{ color: "#92400E" }} />
          <span className="text-[10px] md:text-xs font-bold truncate" style={{ color: "#92400E" }}>
            {formatDate(item.serviceDate)}{item.serviceTime ? ` · ${item.serviceTime}` : ""}
          </span>
          {item.assignedTo && (
            <span className="ml-auto flex items-center gap-1 text-[10px] md:text-xs font-semibold text-gray-600 truncate">
              <User className="w-3 h-3 shrink-0" />{item.assignedTo}
            </span>
          )}
        </div>
      ) : (
        <>
          {/* Date + source */}
          <div className="flex items-center justify-between text-[9px] md:text-[10px] text-gray-400">
            <span className="truncate">{isLead ? sourceLabel(item.source) : "Orden de servicio"}</span>
            <span className="shrink-0 ml-1">{item.createdDate ? formatDate(item.createdDate) : "—"}</span>
          </div>
          {/* Assigned bider/technician */}
          {item.assignedTo && (
            <div className="mt-1 flex items-center gap-1 text-[9px] md:text-[10px] text-gray-500">
              <User className="w-2.5 h-2.5 md:w-3 md:h-3" />{item.assignedTo}
            </div>
          )}
        </>
      )}

      {/* Ver operación — solo en etapas operativas (Agendado, En camino, En servicio) */}
      {(item.unifiedStage === "agendado" || item.unifiedStage === "en_camino" || item.unifiedStage === "en_servicio") && (
        <button
          onClick={stop(() => onVerOperacion(item))}
          className="mt-2 flex items-center justify-center gap-1.5 w-full py-2 rounded-lg text-[10px] md:text-xs font-bold transition-all hover:opacity-90"
          style={{ backgroundColor: "#FFCC16", color: "#013144" }}
        >
          <ExternalLink className="w-3 h-3 md:w-3.5 md:h-3.5" />
          Ver operación
        </button>
      )}

      {/* Iniciar servicio (foto antes) — solo en etapa "En servicio" */}
      {item.unifiedStage === "en_servicio" && onIniciarServicio && (
        <button
          onClick={stop(() => onIniciarServicio(item))}
          className="mt-1.5 flex items-center justify-center gap-1.5 w-full py-2 rounded-lg text-[10px] md:text-xs font-bold transition-all hover:opacity-90"
          style={{ backgroundColor: "#013144", color: "#FFCC16" }}
        >
          <Camera className="w-3 h-3 md:w-3.5 md:h-3.5" />
          Iniciar servicio
        </button>
      )}

      {/* Registrar evidencia — solo en etapa "En servicio" */}
      {item.unifiedStage === "en_servicio" && onRegistrarEvidencia && (
        <button
          onClick={stop(() => onRegistrarEvidencia(item))}
          className="mt-1.5 flex items-center justify-center gap-1.5 w-full py-2 rounded-lg text-[10px] md:text-xs font-bold transition-all hover:opacity-90"
          style={{ backgroundColor: "#FFCC16", color: "#013144" }}
        >
          <ClipboardCheck className="w-3 h-3 md:w-3.5 md:h-3.5" />
          Registrar evidencia y finalizar
        </button>
      )}

      {/* Action buttons */}
      {renderActions()}
    </div>
  );
}