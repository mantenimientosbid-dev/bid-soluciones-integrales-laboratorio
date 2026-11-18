import React, { useState } from "react";
import { Phone, MapPin, User, ChevronRight, Clock, Sparkles, CreditCard } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { mapOrderStage, reverseMapOrderStage, ORDER_MOVABLE_STAGES, formatDate, orderRegressionCleanup } from "@/lib/pipelineMapper";
import { getOrderTiempos, formatMin } from "@/lib/tiempoUtils";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import AssignmentAckStatus from "@/components/AssignmentAckStatus";
import BidaiModal from "@/components/arquitecto/BidaiModal";
import BidaiReportesList from "@/components/arquitecto/BidaiReportesList";
import BidaiKnowledgeList from "@/components/aprendizaje/BidaiKnowledgeList";
import RegistrarPagoTransferModal from "@/components/pipeline/RegistrarPagoTransferModal";

// ── Modal de detalle de orden: mover etapa + editar precio ────────────────────
function AssignBiderSelect({ order, onAssign }) {
  const { data: tecnicos = [] } = useQuery({
    queryKey: ["pipeline-tecnicos"],
    queryFn: () => base44.entities.Technician.filter({ active: true }, "name", 200),
  });
  const current = order?.technician_id || "";
  const [shift, setShift] = useState(order?.shift || "jornada_completa");
  const selectedTech = tecnicos.find(x => x.id === current) || null;

  return (
    <div className="space-y-2">
      <Select value={current} onValueChange={(tid) => {
        if (tid === "__none__") { if (onAssign) onAssign(order.id, "", "", shift); return; }
        const t = tecnicos.find(x => x.id === tid);
        if (onAssign) onAssign(order.id, tid, t?.name || "", shift);
      }}>
        <SelectTrigger className="rounded-xl w-full"><SelectValue placeholder="Sin asignar" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="__none__">— Sin asignar —</SelectItem>
          {tecnicos.map(t => (
            <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {/* Jornada del día: define el pago del bider (doble ciego: no ve el precio al cliente) */}
      {current && current !== "__none__" && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400 font-medium shrink-0">Jornada del día</span>
          <Select value={shift} onValueChange={(v) => {
            setShift(v);
            if (onAssign) onAssign(order.id, current, selectedTech?.name || order?.technician_name || "", v);
          }}>
            <SelectTrigger className="rounded-xl flex-1 h-9 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="jornada_completa">Día completo (9 h)</SelectItem>
              <SelectItem value="media_jornada">Medio día (5 h)</SelectItem>
            </SelectContent>
          </Select>
          {selectedTech && (
            <span className="text-[11px] font-semibold whitespace-nowrap" style={{ color: "#013144" }}>
              ${((shift === "media_jornada" ? (selectedTech.tarifa_medio_dia || selectedTech.base_rate || 0) : (selectedTech.tarifa_dia_completo || selectedTech.base_rate || 0))).toLocaleString("es-MX")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export default function OrderDetailModal({ order, onClose, onMove, onEditPrice, onAssignTech, onSchedule, isPending }) {
  const [price, setPrice] = useState(order?.total_price ?? "");
  const [fecha, setFecha] = useState(order?.service_date || "");
  const [hora, setHora] = useState(order?.service_time || "");
  const [bidaiOpen, setBidaiOpen] = useState(false);
  const [pagoTransferOpen, setPagoTransferOpen] = useState(false);
  const { data: tecnicos = [] } = useQuery({ queryKey: ["pipeline-tecnicos"], queryFn: () => base44.entities.Technician.filter({ active: true }, "name", 200) });
  const { data: linkedProject = [] } = useQuery({ queryKey: ["opp-order", order?.id], queryFn: () => base44.entities.OpProject.filter({ order_id: order?.id }), enabled: !!order?.id });

  if (!order) return null;
  const unifiedStage = mapOrderStage(order.status, order.payment_status) || "revisar";

  return (
    <Dialog open={!!order} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="text-sm font-bold text-gray-400">Orden de Servicio</span>
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 mt-1">
          <button onClick={() => setBidaiOpen(true)} className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-bold text-sm"
            style={{ backgroundColor: "#FFCC16", color: "#013144" }}>
            <Sparkles className="w-4 h-4" /> BIDAI
          </button>
          <BidaiReportesList orderId={order.id} />
          <BidaiKnowledgeList orderId={order.id} />
          {/* Cliente */}
          <div>
            <p className="text-xl font-extrabold text-gray-900">{order.client_name || "—"}</p>
            {order.client_phone && (
              <a href={`tel:${order.client_phone}`} className="flex items-center gap-1 text-sm text-blue-600 mt-0.5">
                <Phone className="w-3.5 h-3.5" />{order.client_phone}
              </a>
            )}
            {order.client_email && (
              <a href={`mailto:${order.client_email}`} className="flex items-center gap-1 text-sm text-blue-600 mt-0.5">
                <span className="text-gray-400 text-xs">✉</span>{order.client_email}
              </a>
            )}
          </div>

          {/* Dirección */}
          {order.service_address && (
            <div className="flex items-start gap-2 text-sm text-gray-600">
              <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-gray-400" />{order.service_address}
            </div>
          )}

          {/* Servicio + fecha */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400 mb-0.5">Servicio</p>
              <p className="font-semibold text-gray-800">{order.services?.[0]?.service_name || "—"}</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400 mb-0.5">Fecha</p>
              <p className="font-semibold text-gray-800">{order.service_date ? formatDate(order.service_date) : "—"}</p>
            </div>
          </div>

          {/* Técnico */}
          {order.technician_name && (
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <User className="w-4 h-4 text-gray-400" /> <span className="font-medium">{order.technician_name}</span>
            </div>
          )}

          {/* Asignar / cambiar bider (dispara el aviso de asignación existente) */}
          <div>
            <Label className="text-xs text-gray-400 mb-1.5 font-medium uppercase tracking-wide">Bider asignado</Label>
            <AssignBiderSelect
              order={order}
              onAssign={(id, tid, name, shift) => { if (onAssignTech) onAssignTech(id, tid, name, shift); onClose(); }}
            />
          </div>

          {/* Estado del acuse de recibo del bider (notificado → visto → confirmado) */}
          {order.technician_id && (
            <AssignmentAckStatus order={order} />
          )}

          {/* Programar fecha y hora del servicio */}
          <div>
            <Label className="text-xs text-gray-400 mb-1.5 font-medium uppercase tracking-wide">Programar fecha y hora</Label>
            <div className="grid grid-cols-2 gap-2">
              <Input type="date" className="rounded-xl" value={fecha} onChange={e => setFecha(e.target.value)} />
              <Input type="time" className="rounded-xl" value={hora} onChange={e => setHora(e.target.value)} />
            </div>
            <button
              onClick={() => onSchedule?.(order.id, { service_date: fecha || null, service_time: hora || null })}
              disabled={isPending}
              className="mt-2 w-full py-2 rounded-xl text-sm font-bold text-white disabled:opacity-40"
              style={{ backgroundColor: "#013144" }}
            >
              {isPending ? "Guardando..." : "Guardar fecha y hora"}
            </button>
          </div>

          {/* Tiempos (solo admin) */}
          <div className="rounded-xl p-3" style={{ backgroundColor: "#F4F6F8", border: "1px solid #E5E7EB" }}>
            <p className="text-xs text-gray-400 mb-1.5 font-medium uppercase tracking-wide flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> Tiempos
            </p>
            {(() => {
              const { traslado, duracion } = getOrderTiempos(order);
              const vacio = traslado == null && duracion == null;
              if (vacio) {
                return <p className="text-sm text-gray-400">— (sin registrar)</p>;
              }
              return (
                <p className="text-sm text-gray-800">
                  <span className="font-semibold">Traslado:</span> {formatMin(traslado)}
                  <span className="mx-1.5 text-gray-300">·</span>
                  <span className="font-semibold">Servicio:</span> {formatMin(duracion)}
                </p>
              );
            })()}
          </div>

          {/* Editar precio */}
          <div>
            <Label className="text-xs text-gray-400 mb-1.5 font-medium uppercase tracking-wide">Precio (MXN)</Label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-semibold text-sm">$</span>
                <Input
                  type="number"
                  className="rounded-xl pl-7"
                  value={price}
                  onChange={e => setPrice(e.target.value)}
                  placeholder="0"
                  min={0}
                />
              </div>
              <button
                onClick={() => onEditPrice(order.id, price !== "" ? Number(price) : 0)}
                disabled={isPending}
                className="px-4 py-2 rounded-xl text-sm font-bold text-white disabled:opacity-40"
                style={{ backgroundColor: "#013144" }}
              >
                {isPending ? "..." : "Guardar"}
              </button>
            </div>
          </div>

          {/* Registrar pago por transferencia (admin) */}
          <button
            onClick={() => setPagoTransferOpen(true)}
            className="w-full py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2"
            style={{ backgroundColor: "#F4F6F8", border: "1px solid #013144", color: "#013144" }}
          >
            <CreditCard className="w-4 h-4" /> Registrar pago (transferencia)
          </button>

          {/* Mover etapa */}
          <div>
            <p className="text-xs text-gray-400 mb-1.5 font-medium uppercase tracking-wide">Mover a etapa</p>
            <div className="flex items-center gap-2">
              <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
              <Select value={unifiedStage} onValueChange={(val) => {
                const orderStatus = reverseMapOrderStage(val);
                if (orderStatus) onMove(order.id, orderStatus, orderRegressionCleanup(order.status, orderStatus));
                onClose();
              }}>
                <SelectTrigger className="rounded-xl flex-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ORDER_MOVABLE_STAGES.map(s => (
                    <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <BidaiModal open={bidaiOpen} onClose={() => setBidaiOpen(false)}
          work={{ order_id: order.id, project_id: linkedProject?.[0]?.id || "", work_label: order.client_name || "", client_name: order.client_name || "", client_phone: order.client_phone || "", client_email: order.client_email || "", service_type: "mantenimiento_general", address: order.service_address || "" }}
          technicians={tecnicos} onDone={() => setBidaiOpen(false)} />

        <RegistrarPagoTransferModal
          order={pagoTransferOpen ? order : null}
          onClose={() => setPagoTransferOpen(false)}
          onDone={() => { onClose(); }}
        />
      </DialogContent>
    </Dialog>
  );
}