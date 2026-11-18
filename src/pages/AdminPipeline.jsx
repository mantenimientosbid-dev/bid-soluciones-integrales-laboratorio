import React, { useState, useMemo, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Phone, MapPin, User, ChevronRight, Calendar, XCircle, CheckCircle, Zap, FileText, Pencil, LayoutList, Kanban, MessageCircle, Navigation, Mic, Sparkles, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import AdminSidebar from "../components/AdminSidebar";
import CotizacionModal from "../components/pipeline/CotizacionModal";
import CotizacionVozModal from "../components/cotizacion/CotizacionVozModal";
import AddressAutocomplete from "@/components/AddressAutocomplete";
import FichaEnviarModal from "../components/pipeline/FichaEnviarModal";
import { useObraAccess } from "@/hooks/useObraAccess";
import VistaResumen from "../components/pipeline/VistaResumen";
import UnifiedCard from "../components/pipeline/UnifiedCard";
import OrderDetailModal from "../components/pipeline/OrderDetailModal";
import {
  ALL_COLUMNS, LEAD_MOVABLE_STAGES, mapLeadStage, reverseMapLeadStage,
  buildUnifiedItems, SERVICE_TYPES, SOURCES, serviceLabel, sourceLabel, formatDate,
  leadRegressionCleanup,
} from "@/lib/pipelineMapper";

// ── Config ────────────────────────────────────────────────────────────────────
const SEGMENTOS = [
  { value: "condominio", label: "Condominio" },
  { value: "poliza_mantenimiento", label: "Póliza de mantenimiento" },
  { value: "negocio", label: "Negocio" },
  { value: "individual", label: "Individual (hogar)" },
];
const segmentoLabel = (v) => SEGMENTOS.find(s => s.value === v)?.label || v || "";

const LOST_REASONS = [
  { value: "precio",        label: "Precio" },
  { value: "sin_respuesta", label: "Sin respuesta" },
  { value: "otra_empresa",  label: "Eligió otra empresa" },
  { value: "otro",          label: "Otro" },
];

function generateFolio(existingLeads) {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const prefix = `BID-${yy}${mm}-`;
  const existing = existingLeads
    .filter(l => l.folio?.startsWith(prefix))
    .map(l => parseInt(l.folio?.slice(prefix.length) || "0", 10))
    .filter(n => !isNaN(n));
  const next = existing.length ? Math.max(...existing) + 1 : 1;
  return `${prefix}${String(next).padStart(2, "0")}`;
}

function nowISO() {
  return new Date().toISOString();
}

// ── Move Stage Select (leads only, unified stages) ───────────────────────────
function MoveStageRow({ current, onMove }) {
  return (
    <div className="flex items-center gap-2">
      <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
      <Select value={current} onValueChange={onMove}>
        <SelectTrigger className="rounded-xl flex-1">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {LEAD_MOVABLE_STAGES.map(s => (
            <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// ── Lead Detail Modal ─────────────────────────────────────────────────────────
function LeadDetailModal({ lead, onClose, onMove, onDelete, onCotizar, onEnviarFicha, isArq }) {
  if (!lead) return null;
  const unifiedStage = mapLeadStage(lead.stage) || "revisar";
  return (
    <Dialog open={!!lead} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="text-sm font-bold text-gray-400">{lead.folio}</span>
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 mt-1">
          {/* Cotizar con BIDAI por voz — abre el mismo flujo de CotizacionModal */}
          {onCotizar && (
            <button
              type="button"
              onClick={() => { onCotizar(lead); onClose(); }}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-all"
              style={{ backgroundColor: "#FFCC16", color: "#013144", border: "1px solid #013144" }}
            >
              <Mic className="w-4 h-4" /> Cotizar con BIDAI (voz)
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#013144", color: "#FFCC16" }}>
                <Sparkles className="w-3 h-3 inline -mt-0.5" /> IA
              </span>
            </button>
          )}
          {onEnviarFicha && (
            <button
              type="button"
              onClick={() => { onEnviarFicha(lead); onClose(); }}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition-all border"
              style={{ backgroundColor: "#FFF6D6", color: "#013144", borderColor: "#FFCC16" }}
            >
              <FileText className="w-4 h-4" /> Enviar ficha informativa
              {lead.ficha_enviada_at && <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#10B981", color: "#fff" }}>Enviada</span>}
            </button>
          )}
          <div>
            <p className="text-xl font-extrabold text-gray-900">{lead.client_name}</p>
            {lead.client_phone && (
              <a href={`tel:${lead.client_phone}`} className="flex items-center gap-1 text-sm text-blue-600 mt-0.5">
                <Phone className="w-3.5 h-3.5" />{lead.client_phone}
              </a>
            )}
            {lead.client_email && (
              <a href={`mailto:${lead.client_email}`} className="flex items-center gap-1 text-sm text-blue-600 mt-0.5">
                <span className="text-gray-400 text-xs">✉</span>{lead.client_email}
              </a>
            )}
          </div>
          {lead.address && (
            <div className="space-y-1.5">
              <div className="flex items-start gap-2 text-sm text-gray-600">
                <MapPin className="w-4 h-4 mt-0.5 shrink-0 text-gray-400" />
                <span>{lead.address}{lead.address_interior ? ` · Int. ${lead.address_interior}` : ""}</span>
              </div>
              <a
                href={lead.lat && lead.lng
                  ? `https://www.google.com/maps/dir/?api=1&destination=${lead.lat},${lead.lng}`
                  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lead.address)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-white px-3 py-1.5 rounded-lg"
                style={{ backgroundColor: "#013144" }}
              >
                <Navigation className="w-3.5 h-3.5" /> Cómo llegar (GPS)
              </a>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400 mb-0.5">Servicio</p>
              <p className="font-semibold text-gray-800">{serviceLabel(lead.service_type)}</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400 mb-0.5">Fuente</p>
              <p className="font-semibold text-gray-800">{sourceLabel(lead.source)}</p>
            </div>
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400 mb-0.5">Segmento</p>
              <p className="font-semibold text-gray-800">{segmentoLabel(lead.segmento) || "—"}</p>
            </div>
            {lead.estimated_amount > 0 && (
              <div className="bg-gray-50 rounded-xl p-3 col-span-2">
                <p className="text-xs text-gray-400 mb-0.5">Monto estimado</p>
                <p className="font-extrabold text-lg" style={{ color: "#013144" }}>
                  ${(lead.estimated_amount || 0).toLocaleString()} MXN
                </p>
              </div>
            )}
          </div>
          {lead.assigned_bider && (
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <User className="w-4 h-4 text-gray-400" /> <span className="font-medium">{lead.assigned_bider}</span>
            </div>
          )}
          {lead.notes && (
            <div className="bg-amber-50 border border-amber-100 rounded-xl p-3 text-sm text-gray-700">
              {lead.notes}
            </div>
          )}
          <div>
            <p className="text-xs text-gray-400 mb-1.5 font-medium uppercase tracking-wide">Mover a etapa</p>
            <MoveStageRow current={unifiedStage} onMove={(val) => {
              const leadStage = reverseMapLeadStage(val);
              if (leadStage) onMove(lead.id, leadStage, leadRegressionCleanup(lead.stage, leadStage));
              onClose();
            }} />
          </div>
          {!isArq && (
            <button
              onClick={() => { onDelete(lead.id); onClose(); }}
              className="w-full py-2 rounded-xl text-sm font-semibold text-red-500 border border-red-200 hover:bg-red-50 transition-all">
              Eliminar lead
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Programar Modal ───────────────────────────────────────────────────────────
function ProgramarModal({ open, lead, onClose, onConfirm, isPending, mode = "programar" }) {
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("");
  const [biderId, setBiderId] = useState("");
  const isReagendar = mode === "reagendar";

  // Pre-llenar al abrir: para reagendar, carga la fecha/hora/bider existente.
  useEffect(() => {
    if (open && lead) {
      setFecha(lead.service_date || "");
      setHora(lead.service_time || "");
      setBiderId(lead.technician_id || "");
    }
  }, [open, lead?.id]);

  const { data: tecnicos = [] } = useQuery({
    queryKey: ["pipeline-tecnicos"],
    queryFn: () => base44.entities.Technician.filter({ active: true }, "name", 200),
    enabled: open,
  });

  const selectedTech = tecnicos.find(t => t.id === biderId) || null;
  const waPhone = (selectedTech?.whatsapp || selectedTech?.phone || "").replace(/\D/g, "");

  const handleClose = () => { setFecha(""); setHora(""); setBiderId(""); onClose(); };
  const valid = fecha && hora;

  const buildWaMessage = () => {
    const servicio = lead?.service_type
      ? (SERVICE_TYPES.find(s => s.value === lead.service_type)?.label || lead.service_type)
      : "Servicio";
    return `Hola ${selectedTech?.name || ""}, soy de BID Soluciones Integrales. Se te asignó un trabajo:\n\n• Servicio: ${servicio}\n• Cliente: ${lead?.client_name || ""}\n• Fecha: ${fecha || "Por confirmar"}\n• Hora: ${hora || "Por confirmar"}\n• Dirección: ${lead?.address || "Por confirmar"}\n\nMíralo en tu app de BID: https://bid.base44.app/bider/dashboard`;
  };
  const waUrl = waPhone ? `https://wa.me/${waPhone}?text=${encodeURIComponent(buildWaMessage())}` : "";

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-extrabold">{isReagendar ? "📅 Reagendar Servicio" : "📅 Programar Servicio"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          <div>
            <Label className="text-sm font-semibold text-gray-700">Fecha del servicio <span className="text-red-500">*</span></Label>
            <Input type="date" className="mt-1 rounded-xl" value={fecha} onChange={e => setFecha(e.target.value)} />
          </div>
          <div>
            <Label className="text-sm font-semibold text-gray-700">Hora del servicio <span className="text-red-500">*</span></Label>
            <Input type="time" className="mt-1 rounded-xl" value={hora} onChange={e => setHora(e.target.value)} />
          </div>
          <div>
            <Label className="text-sm font-semibold text-gray-700">Bider asignado</Label>
            <Select value={biderId} onValueChange={setBiderId}>
              <SelectTrigger className="mt-1 rounded-xl w-full"><SelectValue placeholder="Seleccionar técnico" /></SelectTrigger>
              <SelectContent>
                {tecnicos.map(t => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {selectedTech && !waPhone && (
            <p className="text-xs text-amber-600">Este técnico no tiene teléfono/WhatsApp registrado.</p>
          )}
          <button
            onClick={async () => {
              const servicio = lead?.service_type
                ? (SERVICE_TYPES.find(s => s.value === lead.service_type)?.label || lead.service_type)
                : "Servicio";
              // 1) Abrir WhatsApp al bider (envío manual) — primero para preservar el gesto del usuario
              if (waUrl) window.open(waUrl, "_blank");
              // 2) Enviar correo al cliente con los detalles del servicio
              if (lead?.client_email) {
                try {
                  await base44.integrations.Core.SendEmail({
                    to: lead.client_email,
                    subject: `Confirmación de tu servicio · ${servicio}`,
                    body: `Hola ${lead.client_name || ""},\n\nTu servicio ha sido programado con BID Soluciones Integrales:\n\n• Servicio: ${servicio}\n• Fecha: ${fecha}\n• Hora: ${hora}\n• Dirección: ${lead.address || "Por confirmar"}\n• Técnico asignado: ${selectedTech?.name || "Por asignar"}\n\nGracias por confiar en BID.\n\nMíralo en la app: https://bid.base44.app`,
                  });
                } catch (e) {
                  console.error("No se pudo enviar correo al cliente:", e);
                }
              }
              // 3) Guardar programación (avanza el lead a Programados y dispara las notificaciones existentes al bider)
              onConfirm({ service_date: fecha, service_time: hora, assigned_bider: selectedTech?.name || "", technician_id: biderId, scheduled_at: nowISO() });
              handleClose();
            }}
            disabled={!valid || isPending}
            className="w-full py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-40"
            style={{ backgroundColor: "#013144" }}
          >
            {isPending ? "Guardando..." : isReagendar ? "Confirmar Reagenda" : "Confirmar Programación"}
          </button>
          <p className="text-[11px] text-gray-400 text-center -mt-1">
            Al confirmar se abre WhatsApp del bider y se envía correo al cliente.
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Perdido Modal ─────────────────────────────────────────────────────────────
function PerdidoModal({ open, onClose, onConfirm, isPending }) {
  const [razon, setRazon] = useState("");
  const handleClose = () => { setRazon(""); onClose(); };
  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-extrabold">❌ Marcar como Perdido</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          <div>
            <Label className="text-sm font-semibold text-gray-700">Razón de pérdida <span className="text-red-500">*</span></Label>
            <Select value={razon} onValueChange={setRazon}>
              <SelectTrigger className="mt-1 rounded-xl w-full">
                <SelectValue placeholder="Seleccionar razón" />
              </SelectTrigger>
              <SelectContent>
                {LOST_REASONS.map(r => (
                  <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <button
            onClick={() => { onConfirm({ lost_reason: razon, lost_at: nowISO() }); handleClose(); }}
            disabled={!razon || isPending}
            className="w-full py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-40 bg-red-600"
          >
            {isPending ? "Guardando..." : "Confirmar"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Edit Lead Modal ───────────────────────────────────────────────────────────
function EditLeadModal({ lead, onClose, onSave, isPending }) {
  const [amount, setAmount] = useState(lead?.estimated_amount ?? "");
  const [notes, setNotes] = useState(lead?.notes ?? "");
  const [segmento, setSegmento] = useState(lead?.segmento ?? "");
  if (!lead) return null;
  return (
    <Dialog open={!!lead} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-extrabold">✏️ Editar Lead</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 mt-2">
          <p className="text-sm font-semibold text-gray-700">{lead.client_name} · <span className="text-gray-400 font-normal">{lead.folio}</span></p>
          <div>
            <Label className="text-sm font-semibold text-gray-700">Segmento</Label>
            <Select value={segmento} onValueChange={setSegmento}>
              <SelectTrigger className="mt-1 rounded-xl w-full"><SelectValue placeholder="¿Qué tipo de cliente es?" /></SelectTrigger>
              <SelectContent>
                {SEGMENTOS.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-sm font-semibold text-gray-700">Monto estimado (MXN)</Label>
            <div className="relative mt-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-semibold text-sm">$</span>
              <Input type="number" className="rounded-xl pl-7" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0" min={0} />
            </div>
          </div>
          <div>
            <Label className="text-sm font-semibold text-gray-700">Notas</Label>
            <Textarea className="mt-1 rounded-xl" value={notes} onChange={e => setNotes(e.target.value)} rows={4} placeholder="Detalles adicionales..." />
          </div>
          <button
            onClick={() => onSave({ estimated_amount: amount !== "" ? Number(amount) : 0, notes, segmento })}
            disabled={isPending}
            className="w-full py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-40"
            style={{ backgroundColor: "#013144" }}
          >
            {isPending ? "Guardando..." : "Guardar cambios"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── New Lead Modal ────────────────────────────────────────────────────────────
// Extrae CP y colonia de un Place de Google Maps (México) para confirmar la dirección.
function parsePlaceMX(place) {
  const comps = place?.address_components || [];
  const get = (...types) => {
    for (const t of types) {
      const c = comps.find(x => Array.isArray(x.types) && x.types.includes(t));
      if (c) return c.long_name || c.short_name || "";
    }
    return "";
  };
  return {
    cp: get("postal_code"),
    colonia: get("sublocality_level_1", "neighborhood", "sublocality", "locality"),
  };
}

const emptyForm = {
  client_name: "", client_phone: "", client_email: "", address: "",
  address_interior: "", lat: null, lng: null, cp: "", colonia: "",
  service_type: "", source: "", segmento: "", estimated_amount: "", notes: "",
};

function NewLeadModal({ open, onClose, onSave, isPending }) {
  const [form, setForm] = useState(emptyForm);
  const f = (k) => (e) => setForm(p => ({ ...p, [k]: e.target.value }));
  const fv = (k) => (v) => setForm(p => ({ ...p, [k]: v }));
  const handleClose = () => { setForm(emptyForm); onClose(); };
  const handleSave = () => {
    onSave({
      ...form,
      estimated_amount: form.estimated_amount !== "" ? Number(form.estimated_amount) : 0,
      lat: form.lat === null ? undefined : form.lat,
      lng: form.lng === null ? undefined : form.lng,
      stage: "leads",
    });
    setForm(emptyForm);
  };
  const valid = form.client_name.trim() && form.client_phone.trim() && form.service_type && form.source;

  return (
    <Dialog open={open} onOpenChange={handleClose} modal={false}>
      <DialogContent
        className="w-full max-w-lg mx-auto max-h-[92vh] overflow-y-auto rounded-2xl"
        onPointerDownOutside={(e) => { if (e.target && e.target.closest && e.target.closest('.pac-container')) e.preventDefault(); }}
        onInteractOutside={(e) => { if (e.target && e.target.closest && e.target.closest('.pac-container')) e.preventDefault(); }}
      >
        <DialogHeader>
          <DialogTitle className="text-lg font-extrabold text-gray-900">Nuevo Lead</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 mt-2 pb-2">
          <div>
            <Label className="text-sm font-semibold text-gray-700">Nombre completo <span className="text-red-500">*</span></Label>
            <Input className="mt-1 rounded-xl" value={form.client_name} onChange={f("client_name")} placeholder="Ej. Juan García" />
          </div>
          <div>
            <Label className="text-sm font-semibold text-gray-700">Teléfono <span className="text-red-500">*</span></Label>
            <Input className="mt-1 rounded-xl" value={form.client_phone} onChange={f("client_phone")} placeholder="55 1234 5678" type="tel" />
          </div>
          <div>
            <Label className="text-sm font-semibold text-gray-700">Email del cliente</Label>
            <Input className="mt-1 rounded-xl" value={form.client_email} onChange={f("client_email")} placeholder="correo@ejemplo.com" type="email" />
          </div>
          <div>
            <Label className="text-sm font-semibold text-gray-700">Dirección (Google Maps) <span className="text-gray-400 font-normal">· para GPS del técnico</span></Label>
            <AddressAutocomplete
              value={form.address}
              onChange={(v) => setForm(p => ({ ...p, address: v, cp: "", colonia: "", lat: null, lng: null }))}
              onPlaceSelected={(place) => {
                const loc = place?.geometry?.location;
                const { cp, colonia } = parsePlaceMX(place);
                setForm(p => ({
                  ...p,
                  lat: loc ? (typeof loc.lat === "function" ? loc.lat() : loc.lat) : p.lat,
                  lng: loc ? (typeof loc.lng === "function" ? loc.lng() : loc.lng) : p.lng,
                  cp,
                  colonia,
                }));
              }}
              placeholder="Busca la dirección exacta en Google Maps"
              className="h-10"
            />
            {(form.lat && form.lng) ? (
              <div className="mt-2 flex items-start gap-2 rounded-xl p-2.5 text-xs" style={{ background: "#E8F5E9", border: "1px solid #C8E6C9" }}>
                <MapPin className="w-4 h-4 shrink-0 mt-0.5" style={{ color: "#2E7D32" }} />
                <div>
                  <p className="font-bold" style={{ color: "#2E7D32" }}>Dirección confirmada por Google ✓</p>
                  <p className="text-gray-700">
                    {form.colonia && <>Colonia <b>{form.colonia}</b>{form.cp && " · "}</>}
                    {form.cp && <>CP <b>{form.cp}</b></>}
                    {(form.colonia || form.cp) ? " · " : ""}
                    GPS ✓
                  </p>
                </div>
              </div>
            ) : form.address ? (
              <p className="mt-2 text-xs text-amber-600 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> No se detectó la selección. Pulsa una sugerencia del listado (no solo Enter) para validarla.
              </p>
            ) : null}
          </div>
          <div>
            <Label className="text-sm font-semibold text-gray-700">Interior / N° de departamento</Label>
            <Input className="mt-1 rounded-xl" value={form.address_interior} onChange={f("address_interior")} placeholder="Ej. Depto 204, Int 3" />
          </div>
          <div>
            <Label className="text-sm font-semibold text-gray-700">Tipo de servicio <span className="text-red-500">*</span></Label>
            <Select value={form.service_type} onValueChange={fv("service_type")}>
              <SelectTrigger className="mt-1 rounded-xl w-full"><SelectValue placeholder="Seleccionar servicio" /></SelectTrigger>
              <SelectContent>
                {SERVICE_TYPES.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-sm font-semibold text-gray-700">Fuente <span className="text-red-500">*</span></Label>
            <Select value={form.source} onValueChange={fv("source")}>
              <SelectTrigger className="mt-1 rounded-xl w-full"><SelectValue placeholder="¿Cómo llegó este lead?" /></SelectTrigger>
              <SelectContent>
                {SOURCES.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-sm font-semibold text-gray-700">Segmento de cliente</Label>
            <Select value={form.segmento} onValueChange={fv("segmento")}>
              <SelectTrigger className="mt-1 rounded-xl w-full"><SelectValue placeholder="¿Qué tipo de cliente es?" /></SelectTrigger>
              <SelectContent>
                {SEGMENTOS.map(s => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-sm font-semibold text-gray-700">Monto estimado (MXN)</Label>
            <div className="relative mt-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-semibold text-sm">$</span>
              <Input type="number" className="rounded-xl pl-7" value={form.estimated_amount} onChange={f("estimated_amount")} placeholder="0" min={0} />
            </div>
          </div>
          <div>
            <Label className="text-sm font-semibold text-gray-700">Notas</Label>
            <Textarea className="mt-1 rounded-xl" value={form.notes} onChange={f("notes")} rows={3} placeholder="Detalles adicionales del lead..." />
          </div>
          <button
            onClick={handleSave}
            disabled={!valid || isPending}
            className="w-full py-3 rounded-xl text-sm font-bold text-white disabled:opacity-40 transition-all"
            style={{ backgroundColor: "#013144" }}
          >
            {isPending ? "Creando..." : "✓ Crear Lead"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function AdminPipeline() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [showNew, setShowNew] = useState(false);
  const [selected, setSelected] = useState(null);
  const [editLead, setEditLead] = useState(null);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [view, setView] = useState("kanban");
  const [actionModal, setActionModal] = useState(null);
  const [fichaLead, setFichaLead] = useState(null);
  const [repetidaWarn, setRepetidaWarn] = useState(null);
  const [continuarVoz, setContinuarVoz] = useState(null);

  const { data: access } = useObraAccess();
  const isArq = !!access?.canAccess && access?.role === "arquitecto";

  // Cargar PipelineLeads, ServiceOrders y OpProjects
  const { data: leads = [], isLoading: leadsLoading } = useQuery({
    queryKey: ["pipeline-leads"],
    queryFn: () => base44.entities.PipelineLead.list("-created_date", 500),
  });

  const { data: orders = [], isLoading: ordersLoading } = useQuery({
    queryKey: ["pipeline-orders"],
    queryFn: () => base44.entities.ServiceOrder.filter({}, "-created_date", 500),
  });

  const { data: opProjects = [] } = useQuery({
    queryKey: ["pipeline-projects"],
    queryFn: () => base44.entities.OpProject.filter({}, "-created_date", 500),
  });

  // Cotizaciones del pipeline (admin y arquitecto vía service-role). Se usan para
  // etiqueta de borrador, conteo y cotización vigente en las tarjetas.
  const { data: cotizaciones = [] } = useQuery({
    queryKey: ["pipeline-cotizaciones"],
    queryFn: async () => { const r = await base44.functions.invoke("getPipelineCotizaciones", {}); return r?.data ?? r; },
  });
  const cotizacionesByLead = useMemo(() => {
    const m = {};
    (cotizaciones || []).forEach(c => { if (c.lead_id) { (m[c.lead_id] = m[c.lead_id] || []).push(c); } });
    return m;
  }, [cotizaciones]);

  const isLoading = leadsLoading || ordersLoading;

  // Mutations para PipelineLead
  const createMutation = useMutation({
    mutationFn: async (data) => {
      const folio = generateFolio(leads);
      return base44.entities.PipelineLead.create({ ...data, folio });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["pipeline-leads"] });
      setShowNew(false);
      // Arquitecto: abre el lead recién creado para cotizar con BIDAI de inmediato.
      // Admin: abre la ficha informativa (comportamiento existente).
      if (isArq) setSelected(data);
      else setFichaLead(data);
    },
    onError: (err) => {
      // Mostrar el error real (RLS, validación, red) — nunca un botón mudo.
      const msg = err?.message || err?.error || "No se pudo crear el lead. Reintenta en un momento.";
      console.error("[PipelineLead.create] falló:", err);
      alert(msg);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.PipelineLead.update(id, data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pipeline-leads"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.PipelineLead.delete(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["pipeline-leads"] }),
  });

  // Mutation para ServiceOrder
  const orderUpdateMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.ServiceOrder.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["pipeline-orders"] });
      queryClient.invalidateQueries({ queryKey: ["service-orders"] });
    },
  });

  // Items unificados (mapeo solo display, no toca datos guardados)
  const items = useMemo(() => buildUnifiedItems(leads, orders, opProjects, cotizacionesByLead), [leads, orders, opProjects, cotizacionesByLead]);

  const byStage = useMemo(() => {
    const map = {};
    ALL_COLUMNS.forEach(c => { map[c.key] = []; });
    items.forEach(item => {
      const key = map[item.unifiedStage] ? item.unifiedStage : "revisar";
      map[key].push(item);
    });
    // En "Cotizado": las cotizaciones ya firmadas/aprobadas se muestran hasta arriba.
    if (map.cotizado) {
      map.cotizado.sort((a, b) => (b.cotizacionAceptada ? 1 : 0) - (a.cotizacionAceptada ? 1 : 0));
    }
    return map;
  }, [items]);

  const totalValue = useMemo(() =>
    items.reduce((sum, item) => sum + (item.amount || 0), 0),
  [items]);

  // Abrir cotización (manual): si el lead ya tiene una cotización ACTIVA, avisa
  // antes de crear otra (no bloquea; deja claro cuál queda vigente).
  const abrirCotizar = (lead) => {
    const cots = cotizacionesByLead[lead.id] || [];
    const activa = cots.find(c => c.status === "activa");
    if (activa) {
      setRepetidaWarn({ lead, activaCot: activa });
    } else {
      setActionModal({ type: "cotizar", lead });
    }
  };

  // Descartar un borrador (cancela la cotización; el lead vuelve a estar sin borrador).
  const descartarBorrador = async (item) => {
    const cot = item.borradorCot;
    if (!cot) return;
    if (!window.confirm("¿Descartar este borrador? Se cancelará y el lead volverá a estar sin cotización en curso.")) return;
    try {
      await base44.functions.invoke("actualizarCotizacion", { cotizacion_id: cot.id, status: "cancelada" });
      queryClient.invalidateQueries({ queryKey: ["pipeline-cotizaciones"] });
    } catch (e) { console.error("Error al descartar borrador:", e); }
  };

  // Handle acciones de tarjetas (leads y órdenes)
  const handleAction = (action, item) => {
    if (item.type === "lead") {
      if (action === "cotizar") {
        abrirCotizar(item.raw);
      } else if (action === "continuar") {
        // Borrador de voz → abre CotizacionVozModal; borrador manual → CotizacionModal.
        const cot = item.borradorCot;
        const isVoz = !!(cot && (cot.voz_transcripcion || (cot.voz_conceptos && cot.voz_conceptos.length)));
        if (isVoz) setContinuarVoz({ lead: item.raw, draft: cot });
        else setActionModal({ type: "cotizar", lead: item.raw, draft: cot });
      } else if (action === "descartar_borrador") {
        descartarBorrador(item);
      } else if (action === "iniciar") {
        updateMutation.mutate({ id: item.recordId, data: { stage: "en_ejecucion", stage_entered_at: nowISO() } });
      } else if (action === "completar") {
        updateMutation.mutate({ id: item.recordId, data: { stage: "completados", stage_entered_at: nowISO() } });
      } else if (action === "programar") {
        setActionModal({ type: "programar", lead: item.raw });
      } else if (action === "reprogramar") {
        setActionModal({ type: "reprogramar", lead: item.raw });
      } else if (action === "perder") {
        setActionModal({ type: "perder", lead: item.raw });
      }
    } else {
      if (action === "confirmar") {
        orderUpdateMutation.mutate({ id: item.recordId, data: { status: "confirmado" } });
      } else if (action === "en_camino") {
        orderUpdateMutation.mutate({ id: item.recordId, data: { status: "tecnico_en_camino" } });
      } else if (action === "iniciar_servicio") {
        orderUpdateMutation.mutate({ id: item.recordId, data: { status: "en_proceso" } });
      } else if (action === "completar") {
        orderUpdateMutation.mutate({ id: item.recordId, data: { status: "completado" } });
      } else if (action === "cobrar") {
        orderUpdateMutation.mutate({ id: item.recordId, data: { payment_status: "pagado" } });
      } else if (action === "cancelar") {
        orderUpdateMutation.mutate({ id: item.recordId, data: { status: "cancelado" } });
      }
    }
  };

  // Abrir el proyecto operativo existente; crearlo solo si no existe (idempotente)
  const handleVerOperacion = async (item) => {
    if (item.opProjectId) {
      navigate(`/OpsProjectDetail?id=${item.opProjectId}`);
      return;
    }
    try {
      // Buscar por recordId (lead.id u order.id)
      let existing = await base44.entities.OpProject.filter({ order_id: item.recordId });
      let existingProject = Array.isArray(existing) ? existing[0] : existing;
      // Si es orden y no se encontró, buscar por el lead original vinculado
      if (!existingProject && item.leadId) {
        existing = await base44.entities.OpProject.filter({ order_id: item.leadId });
        existingProject = Array.isArray(existing) ? existing[0] : existing;
      }
      let projectId;
      if (existingProject) {
        projectId = existingProject.id;
      } else {
        const created = await base44.entities.OpProject.create({
          order_id: item.recordId,
          is_manual: false,
          title: `Proyecto ${item.clientName || item.recordId.slice(-6)}`,
          client_name: item.clientName || "",
          address: item.address || "",
          service_type: item.serviceType || "",
          coordinator: item.assignedTo || "",
          revenue: item.amount || 0,
          created_from: "pipeline",
          progress: 0,
        });
        projectId = created.id;
        // Materializar la propuesta de BIDAI/cotización (idempotente) y consolidar
        // duplicados si los hubiera. Así el proyecto no sale vacío al abrirlo.
        try {
          const r = await base44.functions.invoke("aplicarAnalisisBidaiProyecto", { project_id: projectId });
          const d = r?.data ?? r;
          if (d?.canonical_project_id) projectId = d.canonical_project_id;
        } catch (_) {}
      }
      queryClient.invalidateQueries({ queryKey: ["pipeline-projects"] });
      navigate(`/OpsProjectDetail?id=${projectId}`);
    } catch (error) {
      console.error("Error al abrir operación:", error);
    }
  };

  // Abrir pantalla de captura de evidencia (WorkProof) del trabajo en servicio
  const handleRegistrarEvidencia = (item) => {
    const orderId = item.type === "order"
      ? item.recordId
      : (item.raw?.linked_order_id || item.recordId);
    navigate(`/bider/work-proof?order_id=${orderId}`);
  };

  // Iniciar servicio: abrir captura de foto ANTES
  const handleIniciarServicio = (item) => {
    const orderId = item.type === "order"
      ? item.recordId
      : (item.raw?.linked_order_id || item.recordId);
    navigate(`/bider/work-proof?order_id=${orderId}&mode=before`);
  };

  const leadCount = leads.filter(l => !l.linked_order_id).length;

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />

      <div className="flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0">
        {/* Header */}
        <div className="px-3 md:px-6 pt-4 md:pt-6 pb-3 md:pb-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between border-b border-gray-200 bg-white">
          <div>
            <h1 className="text-xl md:text-2xl font-extrabold text-gray-900">Pipeline de Operación</h1>
            <p className="text-sm text-gray-400 mt-0.5">
              {items.length} trabajos · {leadCount} leads · {orders.length} órdenes{" "}
              <span className="font-semibold" style={{ color: "#013144" }}>· ${totalValue.toLocaleString()} MXN</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center bg-gray-100 rounded-xl p-1 gap-1">
              <button
                onClick={() => setView("kanban")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${view === "kanban" ? "bg-white text-[#013144] shadow-sm" : "text-gray-400 hover:text-gray-600"}`}
              >
                <Kanban className="w-3.5 h-3.5" /> Kanban
              </button>
              <button
                onClick={() => setView("resumen")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${view === "resumen" ? "bg-white text-[#013144] shadow-sm" : "text-gray-400 hover:text-gray-600"}`}
              >
                <LayoutList className="w-3.5 h-3.5" /> Resumen semana
              </button>
            </div>
            <button
              onClick={() => setShowNew(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white shrink-0 self-start sm:self-auto"
              style={{ backgroundColor: "#013144" }}>
              <Plus className="w-4 h-4" /> Nuevo Lead
            </button>
          </div>
        </div>

        {/* Board / Resumen */}
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center text-gray-400">Cargando pipeline...</div>
        ) : view === "resumen" ? (
          <div className="flex-1 overflow-y-auto">
            <VistaResumen leads={leads} />
          </div>
        ) : (
          /* Kanban unificado: 7 etapas + Cancelado + Revisar */
          <div className="flex-1 overflow-hidden">
            <div className="h-full overflow-x-auto overflow-y-hidden">
              <div className="flex gap-2 md:gap-3 items-start p-2 md:p-4 pb-4 h-full" style={{ width: "max-content" }}>
                {ALL_COLUMNS.map(col => {
                  const colItems = byStage[col.key] || [];
                  const isMainFlow = !["cancelado", "revisar"].includes(col.key);
                  return (
                    <div
                      key={col.key}
                      className="flex flex-col rounded-xl md:rounded-2xl overflow-hidden flex-shrink-0"
                      style={{
                        borderLeft: `4px solid ${col.borderColor}`,
                        backgroundColor: "#FFFFFF",
                        width: "clamp(210px, 72vw, 290px)",
                      }}
                    >
                      {/* Column header */}
                      <div className="px-3 py-2.5 md:px-4 md:py-3 flex items-center gap-1.5 border-b border-gray-100">
                        {isMainFlow && (
                          <span
                            className="flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-bold"
                            style={{ backgroundColor: "#013144", color: "#FFCC16" }}
                          >
                            {col.num}
                          </span>
                        )}
                        <span className="font-bold text-xs md:text-sm" style={{ color: "#013144" }}>{col.label}</span>
                        <span
                          className="ml-auto text-xs font-bold px-2 py-0.5 rounded-full"
                          style={{ backgroundColor: "#FFCC16", color: "#013144" }}>
                          {colItems.length}
                        </span>
                      </div>

                      {/* Cards */}
                      <div className="px-2 pb-2 md:px-3 md:pb-3 space-y-1.5 md:space-y-2 overflow-y-auto"
                        style={{ maxHeight: "calc(100vh - 200px)" }}>
                        {colItems.length === 0 && (
                          <p className="text-xs text-center py-6 text-gray-300">Vacío</p>
                        )}
                        {colItems.map(item => (
                          <UnifiedCard
                            key={item.id}
                            item={item}
                            onClick={(it) => it.type === "lead" ? setSelected(it.raw) : setSelectedOrder(it.raw)}
                            onAction={handleAction}
                            onEdit={(l) => setEditLead(l)}
                            onVerOperacion={handleVerOperacion}
                            onRegistrarEvidencia={handleRegistrarEvidencia}
                            onIniciarServicio={handleIniciarServicio}
                            />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <NewLeadModal
        open={showNew}
        onClose={() => setShowNew(false)}
        onSave={(data) => createMutation.mutate(data)}
        isPending={createMutation.isPending}
      />
      <LeadDetailModal
        lead={selected}
        onClose={() => setSelected(null)}
        onMove={(id, stage, extra) => updateMutation.mutate({ id, data: { stage, stage_entered_at: nowISO(), ...extra } })}
        onDelete={(id) => deleteMutation.mutate(id)}
        onCotizar={(lead) => abrirCotizar(lead)}
        onEnviarFicha={(lead) => setFichaLead(lead)}
        isArq={isArq}
      />
      <ProgramarModal
        open={actionModal?.type === "programar" || actionModal?.type === "reprogramar"}
        lead={actionModal?.lead || null}
        mode={actionModal?.type === "reprogramar" ? "reagendar" : "programar"}
        onClose={() => setActionModal(null)}
        isPending={updateMutation.isPending}
        onConfirm={(extra) => {
          if (actionModal.type === "reprogramar") {
            // Reagendar: actualizar fecha/hora/bider en el lead Y en la orden ligada
            // (para que el bider vea la nueva fecha en su dashboard).
            updateMutation.mutate({ id: actionModal.lead.id, data: { service_date: extra.service_date, service_time: extra.service_time, assigned_bider: extra.assigned_bider, technician_id: extra.technician_id } });
            if (actionModal.lead.linked_order_id) {
              orderUpdateMutation.mutate({ id: actionModal.lead.linked_order_id, data: { service_date: extra.service_date, service_time: extra.service_time, technician_id: extra.technician_id, technician_name: extra.assigned_bider } });
            }
          } else {
            updateMutation.mutate({ id: actionModal.lead.id, data: { stage: "programados", stage_entered_at: nowISO(), ...extra } });
          }
          setActionModal(null);
        }}
      />
      <PerdidoModal
        open={actionModal?.type === "perder"}
        onClose={() => setActionModal(null)}
        isPending={updateMutation.isPending}
        onConfirm={(extra) => {
          updateMutation.mutate({ id: actionModal.lead.id, data: { stage: "perdidos", stage_entered_at: nowISO(), ...extra } });
          setActionModal(null);
        }}
      />
      <CotizacionModal
        open={actionModal?.type === "cotizar"}
        lead={actionModal?.lead || null}
        draft={actionModal?.draft || null}
        onClose={() => setActionModal(null)}
        onMoved={() => {
          queryClient.invalidateQueries({ queryKey: ["pipeline-leads"] });
          queryClient.invalidateQueries({ queryKey: ["pipeline-cotizaciones"] });
        }}
      />
      {selectedOrder && (
        <OrderDetailModal
          key={selectedOrder.id}
          order={selectedOrder}
          onClose={() => setSelectedOrder(null)}
          onMove={(id, status, extra = {}) => orderUpdateMutation.mutate({ id, data: { status, ...extra } })}
          onEditPrice={(id, price) => orderUpdateMutation.mutate({ id, data: { total_price: price } })}
          onAssignTech={(id, tid, name, shift) => orderUpdateMutation.mutate({ id, data: { technician_id: tid, technician_name: name, shift: shift || "jornada_completa" } })}
          onSchedule={(id, data) => orderUpdateMutation.mutate({ id, data })}
          isPending={orderUpdateMutation.isPending}
        />
      )}
      <EditLeadModal
        lead={editLead}
        onClose={() => setEditLead(null)}
        isPending={updateMutation.isPending}
        onSave={(data) => {
          updateMutation.mutate({ id: editLead.id, data });
          setEditLead(null);
        }}
      />
      <FichaEnviarModal
        open={!!fichaLead}
        lead={fichaLead}
        onClose={() => setFichaLead(null)}
        onSent={() => {
          queryClient.invalidateQueries({ queryKey: ["pipeline-leads"] });
        }}
      />

      {/* Aviso de cotización repetida: el lead ya tiene una cotización enviada */}
      <Dialog open={!!repetidaWarn} onOpenChange={() => setRepetidaWarn(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-extrabold flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-500" /> Este lead ya tiene cotización enviada</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 mt-2 text-sm">
            <p className="text-gray-600">
              Cotización <strong>{repetidaWarn?.activaCot?.folio}</strong> enviada el{" "}
              <strong>{formatDate(repetidaWarn?.activaCot?.quote_date)}</strong>. ¿Qué quieres hacer?
            </p>
            <div className="space-y-2">
              <button
                onClick={() => { const lead = repetidaWarn.lead; setRepetidaWarn(null); setActionModal({ type: "cotizar", lead }); }}
                className="w-full py-2.5 rounded-xl text-sm font-bold text-white" style={{ backgroundColor: "#013144" }}
              >Crear una nueva versión (reemplaza la anterior)</button>
              <button
                onClick={() => { window.open(`/cotizacion?token=${encodeURIComponent(repetidaWarn?.activaCot?.token || "")}`, "_blank"); setRepetidaWarn(null); }}
                className="w-full py-2.5 rounded-xl text-sm font-bold text-[#013144] border border-[#013144]"
              >Ver la cotización existente</button>
              <button
                onClick={() => setRepetidaWarn(null)}
                className="w-full py-2.5 rounded-xl text-sm font-semibold text-gray-500 border border-gray-200"
              >Cancelar</button>
            </div>
            <p className="text-[11px] text-gray-400">La anterior queda como <strong>reemplazada</strong> en el historial; no se borra.</p>
          </div>
        </DialogContent>
      </Dialog>

      {/* Continuar borrador por voz — reusa CotizacionVozModal con el borrador cargado */}
      <CotizacionVozModal
        open={!!continuarVoz}
        lead={continuarVoz?.lead}
        draft={continuarVoz?.draft}
        onClose={() => setContinuarVoz(null)}
        onCreated={() => {
          queryClient.invalidateQueries({ queryKey: ["pipeline-leads"] });
          queryClient.invalidateQueries({ queryKey: ["pipeline-cotizaciones"] });
        }}
      />
    </div>
  );
}