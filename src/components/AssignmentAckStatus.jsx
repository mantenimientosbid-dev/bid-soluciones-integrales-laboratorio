import React from "react";
import { Bell, Eye, CheckCircle2, AlertTriangle, Mail, Smartphone, MessageCircle } from "lucide-react";
import moment from "moment";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

const CHANNEL_ICON = { email: Mail, app: Smartphone, whatsapp: MessageCircle };
const CHANNEL_LABEL = { email: "Correo", app: "App", whatsapp: "WhatsApp" };

function fmt(dt) {
  if (!dt) return null;
  return moment(dt).format("DD MMM HH:mm");
}

// Estado de acuse de recibo del bider sobre un trabajo asignado.
// Recibe el objeto ServiceOrder (con assignment_* fields) y opcionalmente `compact`.
export default function AssignmentAckStatus({ order, compact = false }) {
  const notifiedAt = order?.assignment_notified_at;
  const seenAt = order?.assignment_seen_at;
  const confirmedAt = order?.assignment_confirmed_at;
  const channels = Array.isArray(order?.assignment_channels) ? order.assignment_channels : [];
  const notifyCount = order?.assignment_notify_count || 0;
  const escalatedAt = order?.assignment_escalated_at;

  // Último resultado por canal (del último intento).
  const lastByChannel = {};
  channels.forEach(c => { lastByChannel[c.channel] = c; });
  const channelList = Object.values(lastByChannel);

  const anyFail = channelList.some(c => c.status === "fallo");

  if (!notifiedAt && !order?.technician_id) {
    return <p className="text-xs text-gray-400">Sin bider asignado.</p>;
  }
  if (!notifiedAt) {
    return <p className="text-xs text-gray-400">Bider asignado, aviso pendiente de registrar.</p>;
  }

  const Step = ({ label, done, at, color, icon: Icon }) => (
    <div className="flex items-center gap-1.5">
      <span className={`flex items-center justify-center w-5 h-5 rounded-full ${done ? "" : "bg-gray-100"}`}
        style={done ? { backgroundColor: color } : {}}>
        <Icon className={`w-3 h-3 ${done ? "text-white" : "text-gray-400"}`} />
      </span>
      <span className={`text-[11px] font-semibold ${done ? "" : "text-gray-400"}`} style={done ? { color: BID_NAVY } : {}}>
        {label}{at ? <span className="font-normal text-gray-400 ml-1">· {at}</span> : null}
      </span>
    </div>
  );

  return (
    <div className={`rounded-xl ${compact ? "p-2" : "p-3"}`} style={{ backgroundColor: confirmedAt ? "#F0FDF4" : (anyFail ? "#FFFBEB" : "#F4F6F8"), border: `1px solid ${confirmedAt ? "#BBF7D0" : (anyFail ? "#FDE68A" : "#E5E7EB")}` }}>
      <div className="flex items-center gap-1.5 mb-2">
        <Bell className="w-3.5 h-3.5" style={{ color: BID_NAVY }} />
        <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: BID_NAVY }}>
          Notificación al bider
        </span>
        {notifyCount > 1 && (
          <span className="ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ backgroundColor: BID_GOLD, color: BID_NAVY }}>
            Reenvío ×{notifyCount - 1}
          </span>
        )}
        {escalatedAt && !confirmedAt && (
          <span className="ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" /> Escalado
          </span>
        )}
      </div>

      {/* Pasos: NOTIFICADO → VISTO → CONFIRMADO */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <Step label="Notificado" done={true} at={fmt(notifiedAt)} color="#0EA5E9" icon={Mail} />
        <Chevron />
        <Step label="Visto" done={!!seenAt} at={fmt(seenAt)} color="#F59E0B" icon={Eye} />
        <Chevron />
        <Step label="Confirmado" done={!!confirmedAt} at={fmt(confirmedAt)} color="#10B981" icon={CheckCircle2} />
      </div>

      {/* Canales con éxito/fallo */}
      {channelList.length > 0 && (
        <div className="mt-2 pt-2 border-t border-black/5 flex flex-wrap gap-x-3 gap-y-1">
          {channelList.map((c, i) => {
            const Icon = CHANNEL_ICON[c.channel] || Mail;
            const fail = c.status === "fallo";
            return (
              <span key={i} className="flex items-center gap-1 text-[10px] font-medium">
                <Icon className="w-3 h-3" style={{ color: fail ? "#EF4444" : "#10B981" }} />
                <span style={{ color: fail ? "#B91C1C" : "#374151" }}>
                  {CHANNEL_LABEL[c.channel] || c.channel}
                </span>
                <span className={fail ? "text-red-600" : "text-green-600"}>{fail ? "✗ falló" : "✓"}</span>
              </span>
            );
          })}
        </div>
      )}

      {anyFail && !confirmedAt && (
        <p className="mt-1.5 text-[10px] text-red-600 flex items-center gap-1">
          <AlertTriangle className="w-3 h-3" /> Un canal falló — el aviso pudo no llegar por ahí. La app sigue siendo el canal confiable.
        </p>
      )}
    </div>
  );
}

function Chevron() {
  return <span className="text-gray-300 text-xs">→</span>;
}