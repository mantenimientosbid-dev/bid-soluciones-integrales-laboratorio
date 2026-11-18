import React, { useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { X, Calendar, Clock, Trash2, Plus, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

const ALL_TIME_SLOTS = [
  "08:00","09:00","10:00","11:00","12:00",
  "13:00","14:00","15:00","16:00","17:00","18:00","19:00","20:00","21:00"
];

const EDITABLE_STATUSES = ["solicitado", "confirmado"];

export default function EditOrderModal({ order, onClose }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState("datetime"); // "datetime" | "services" | "cancel"
  const [date, setDate] = useState(order.service_date || "");
  const [time, setTime] = useState(order.service_time || "");
  const [selectedServices, setSelectedServices] = useState(order.services || []);
  const [cancelConfirm, setCancelConfirm] = useState(false);

  const canEdit = EDITABLE_STATUSES.includes(order.status);

  const { data: allServices = [] } = useQuery({
    queryKey: ["all-services-edit"],
    queryFn: () => base44.entities.Service.filter({ active: true }, "name", 100),
  });

  const availableToAdd = allServices.filter(
    s => !selectedServices.find(sel => sel.service_id === s.id || sel.id === s.id)
  );

  const availableSlots = useMemo(() => {
    if (!date) return ALL_TIME_SLOTS;
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
    if (date !== todayStr) return ALL_TIME_SLOTS;
    const minHour = now.getHours() + 2 + (now.getMinutes() > 0 ? 1 : 0);
    return ALL_TIME_SLOTS.filter(s => parseInt(s) >= minHour);
  }, [date]);

  const updateMutation = useMutation({
    mutationFn: (data) => base44.entities.ServiceOrder.update(order.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-orders"] });
      onClose();
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => base44.entities.ServiceOrder.update(order.id, { status: "cancelado" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["my-orders"] });
      onClose();
    },
  });

  const handleSaveDatetime = () => {
    updateMutation.mutate({ service_date: date, service_time: time });
  };

  const handleSaveServices = () => {
    const total_price = selectedServices.reduce((s, sv) => s + (sv.price || sv.client_price || 0), 0);
    const total_tokens = selectedServices.reduce((s, sv) => s + (sv.tokens || sv.internal_tokens || 0), 0);
    updateMutation.mutate({ services: selectedServices, total_price, total_tokens });
  };

  const addService = (svc) => {
    setSelectedServices(prev => [...prev, {
      service_id: svc.id,
      service_name: svc.name,
      price: svc.client_price,
      tokens: svc.internal_tokens,
    }]);
  };

  const removeService = (serviceId) => {
    setSelectedServices(prev => prev.filter(s => (s.service_id || s.id) !== serviceId));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50" onClick={onClose}>
      <div
        className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl max-h-[90vh] overflow-y-auto"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <div>
            <h2 className="font-bold text-[#0A1628] text-lg">Modificar orden</h2>
            <p className="text-xs text-gray-400">#{order.id?.slice(-6).toUpperCase()}</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-xl">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {!canEdit && (
          <div className="mx-5 mt-4 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-sm text-amber-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            Solo puedes modificar órdenes en estado "Solicitado" o "Confirmado".
          </div>
        )}

        {/* Tabs */}
        <div className="flex gap-1 px-5 pt-4">
          {[
            { key: "datetime", label: "Fecha / Hora" },
            { key: "services", label: "Servicios" },
            { key: "cancel", label: "Cancelar" },
          ].map(t => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                tab === t.key
                  ? t.key === "cancel" ? "bg-red-100 text-red-700" : "bg-[#1E3A8A] text-white"
                  : "text-gray-500 hover:bg-gray-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-5">
          {/* Tab: Date / Time */}
          {tab === "datetime" && (
            <div className="space-y-5">
              <div>
                <label className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-gray-400" /> Fecha
                </label>
                <Input
                  type="date"
                  value={date}
                  onChange={e => setDate(e.target.value)}
                  min={new Date().toISOString().split("T")[0]}
                  disabled={!canEdit}
                  className="h-11 rounded-xl"
                />
              </div>
              <div>
                <label className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-gray-400" /> Horario
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {availableSlots.map(slot => (
                    <button
                      key={slot}
                      onClick={() => canEdit && setTime(slot)}
                      disabled={!canEdit}
                      className={`py-2 rounded-xl text-sm font-medium border transition-all ${
                        time === slot
                          ? "bg-[#2563EB] text-white border-[#2563EB]"
                          : "bg-white text-gray-600 border-gray-200 hover:border-blue-200"
                      } disabled:opacity-40`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              </div>
              <Button
                onClick={handleSaveDatetime}
                disabled={!canEdit || !date || !time || updateMutation.isPending}
                className="w-full bg-[#1E3A8A] hover:bg-[#163072] text-white rounded-xl h-11"
              >
                {updateMutation.isPending ? "Guardando..." : "Guardar cambios"}
              </Button>
            </div>
          )}

          {/* Tab: Services */}
          {tab === "services" && (
            <div className="space-y-4">
              <div>
                <p className="text-sm font-semibold text-gray-700 mb-2">Servicios actuales</p>
                {selectedServices.length === 0 && (
                  <p className="text-sm text-gray-400">No hay servicios seleccionados.</p>
                )}
                <div className="space-y-2">
                  {selectedServices.map(svc => (
                    <div key={svc.service_id || svc.id} className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3">
                      <div>
                        <p className="text-sm font-medium text-[#0A1628]">{svc.service_name || svc.name}</p>
                        <p className="text-xs text-gray-400">${(svc.price || svc.client_price || 0).toLocaleString()} MXN</p>
                      </div>
                      {canEdit && selectedServices.length > 1 && (
                        <button
                          onClick={() => removeService(svc.service_id || svc.id)}
                          className="p-1.5 hover:bg-red-50 rounded-lg"
                        >
                          <X className="w-4 h-4 text-red-400" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {canEdit && availableToAdd.length > 0 && (
                <div>
                  <p className="text-sm font-semibold text-gray-700 mb-2">Agregar servicio</p>
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {availableToAdd.map(svc => (
                      <div key={svc.id} className="flex items-center justify-between bg-blue-50 rounded-xl px-4 py-3">
                        <div>
                          <p className="text-sm font-medium text-[#0A1628]">{svc.name}</p>
                          <p className="text-xs text-gray-400">${svc.client_price?.toLocaleString()} MXN</p>
                        </div>
                        <button
                          onClick={() => addService(svc)}
                          className="p-1.5 bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
                        >
                          <Plus className="w-4 h-4 text-white" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <Button
                onClick={handleSaveServices}
                disabled={!canEdit || selectedServices.length === 0 || updateMutation.isPending}
                className="w-full bg-[#1E3A8A] hover:bg-[#163072] text-white rounded-xl h-11"
              >
                {updateMutation.isPending ? "Guardando..." : "Guardar servicios"}
              </Button>
            </div>
          )}

          {/* Tab: Cancel */}
          {tab === "cancel" && (
            <div className="space-y-4">
              <div className="bg-red-50 border border-red-100 rounded-xl p-4 text-center">
                <Trash2 className="w-10 h-10 text-red-400 mx-auto mb-2" />
                <p className="font-semibold text-[#0A1628] mb-1">¿Cancelar este servicio?</p>
                <p className="text-sm text-gray-500">Esta acción no se puede deshacer. Te recomendamos reprogramar si solo necesitas cambiar la fecha.</p>
              </div>
              {!cancelConfirm ? (
                <Button
                  onClick={() => setCancelConfirm(true)}
                  disabled={!canEdit}
                  variant="outline"
                  className="w-full border-red-300 text-red-600 hover:bg-red-50 rounded-xl h-11"
                >
                  Sí, cancelar mi servicio
                </Button>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm text-center text-gray-600">¿Estás seguro? Esta acción es permanente.</p>
                  <Button
                    onClick={() => cancelMutation.mutate()}
                    disabled={cancelMutation.isPending}
                    className="w-full bg-red-600 hover:bg-red-700 text-white rounded-xl h-11"
                  >
                    {cancelMutation.isPending ? "Cancelando..." : "Confirmar cancelación"}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => setCancelConfirm(false)}
                    className="w-full rounded-xl h-11"
                  >
                    Volver
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}