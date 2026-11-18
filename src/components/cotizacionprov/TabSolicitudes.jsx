import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useQueryClient } from "@tanstack/react-query";
import { MessageCircle, CheckCircle2, Mail, Phone, Tag, AlertTriangle, Boxes } from "lucide-react";
import { Button } from "@/components/ui/button";
import { abrirWhatsApp } from "@/lib/compartirWhatsApp";
import { useToast } from "@/components/ui/use-toast";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const money = (n) => `$${Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 })}`;

function buildMensaje(s) {
  const lines = (s.materials || []).map(m => `• ${m.material_name} — ${m.quantity} ${m.unit || ""}`).join("\n");
  const rd = s.materials?.[0]?.required_date || "(a definir)";
  return `Hola ${s.supplier_contact_name || ""}, soy de BID Soluciones Integrales. 🏗️\n\nSolicitud de cotización de materiales · Folio ${s.folio}\n\nNecesito para el ${rd}:\n${lines}\n\nMe puedes dar: precio unitario de costo, disponibilidad y tiempo de entrega?\n\nGracias!`;
}

const STATUS_STYLE = {
  pendiente: { bg: "#F1F5F9", color: "#475569", label: "Pendiente" },
  enviada: { bg: "#DBEAFE", color: "#1E40AF", label: "Enviada" },
  respondida: { bg: "#DCFCE7", color: "#15803D", label: "Respondida" },
  elegida: { bg: "#FEF3C7", color: "#92400E", label: "Elegida" },
  sin_respuesta: { bg: "#FEE2E2", color: "#B91C1C", label: "Sin respuesta" },
};

export default function TabSolicitudes({ solicitudes, sinProveedor, onRefresh, modoPrueba }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [marking, setMarking] = useState(null);

  // REGLA: en móvil window.open devuelve null aunque WhatsApp sí abra. No usar su
  // retorno para decidir el estado. Marcamos en el mismo toque; si me equivoqué,
  // hay botón "Desmarcar" para revertir.
  const enviarWhatsApp = async (s) => {
    const phone = s.supplier_phone || "";
    const msg = buildMensaje(s);
    abrirWhatsApp(phone, msg); // síncrono, abre la app de WhatsApp
    try {
      setMarking(s.id);
      await base44.entities.SolicitudCotizacionProveedor.update(s.id, { whatsapp_sent: true });
      onRefresh();
      toast({ title: "WhatsApp abierto", description: `Marcado como enviado a ${s.supplier_name}.` });
    } finally { setMarking(null); }
  };

  const desmarcarWhatsApp = async (s) => {
    try {
      setMarking(s.id);
      await base44.entities.SolicitudCotizacionProveedor.update(s.id, { whatsapp_sent: false });
      onRefresh();
      toast({ title: "Desmarcado", description: "Quedó como no enviada por WhatsApp." });
    } finally { setMarking(null); }
  };

  return (
    <div className="space-y-4">
      {modoPrueba && (
        <div className="rounded-lg p-3 text-xs flex items-start gap-2" style={{ backgroundColor: "#FEE2E2", color: "#991B1B", border: "1px solid #F87171" }}>
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <b>MODO PRUEBA ACTIVO.</b> Los correos de solicitud se están enviando a tu correo, no a los proveedores. Apágalo en Configuración cuando estés listo para escribirles de verdad.
          </div>
        </div>
      )}
      <div className="rounded-lg p-3 text-xs" style={{ backgroundColor: "#E0E7FF", color: BID_NAVY, border: "1px solid #C7D2FE" }}>
        <MessageCircle className="w-3.5 h-3.5 inline -mt-0.5 mr-1" />
        Cada renglón es una solicitud a un proveedor, <b>solo con los materiales que ese proveedor vende</b>. El correo salió automático; el WhatsApp ábrelo tú (sin API de WhatsApp Business). Marca los enviados para no repetir.
      </div>

      {sinProveedor.length > 0 && (
        <div className="rounded-xl p-4" style={{ backgroundColor: "#FFF8E6", border: "1px solid #FFCC16" }}>
          <p className="text-sm font-bold flex items-center gap-2" style={{ color: "#946800" }}>
            <AlertTriangle className="w-4 h-4" /> {sinProveedor.length} material(es) sin proveedor identificado
          </p>
          <p className="text-xs text-gray-600 mt-1 mb-2">Ningún proveedor los vende (según su categoría o lista de precios). Elige tú a quién preguntarles.</p>
          <div className="flex flex-wrap gap-1.5">
            {sinProveedor.map((m, i) => (
              <span key={i} className="text-xs px-2 py-1 rounded-lg bg-white" style={{ border: "1px solid #FFCC16", color: "#946800" }}>
                {m.material_name} · {m.quantity} {m.unit || ""}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        {solicitudes.length === 0 && (
          <p className="text-center text-gray-400 py-8 text-sm">Sin solicitudes todavía. Pulsa "Cotizar materiales con proveedores" para generarlas.</p>
        )}
        {solicitudes.map(s => {
          const st = STATUS_STYLE[s.status] || STATUS_STYLE.pendiente;
          return (
            <div key={s.id} className="rounded-xl bg-white p-3" style={{ border: "1px solid #E5E7EB" }}>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-bold text-sm" style={{ color: BID_NAVY }}>{s.supplier_name}</p>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full" style={{ backgroundColor: st.bg, color: st.color }}>{st.label}</span>
                    <span className="text-[10px] text-gray-400">· {s.folio}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-gray-500 mt-1 flex-wrap">
                    <span className="inline-flex items-center gap-1"><Tag className="w-3 h-3" />{s.supplier_category || "—"}</span>
                    {s.supplier_email && <span className="inline-flex items-center gap-1"><Mail className="w-3 h-3" />{s.supplier_email}</span>}
                    {s.supplier_phone && <span className="inline-flex items-center gap-1"><Phone className="w-3 h-3" />{s.supplier_phone}</span>}
                    <span className="inline-flex items-center gap-1"><Boxes className="w-3 h-3" />{s.materials?.length || 0} materiales</span>
                    {s.email_sent && <span className="inline-flex items-center gap-1 text-green-600"><CheckCircle2 className="w-3 h-3" />Correo enviado</span>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    onClick={() => enviarWhatsApp(s)}
                    disabled={marking === s.id}
                    size="sm"
                    style={s.whatsapp_sent ? { backgroundColor: "#DCFCE7", color: "#15803D", border: "1px solid #86EFAC" } : { backgroundColor: "#25D366", color: "white" }}
                  >
                    {s.whatsapp_sent ? <CheckCircle2 className="w-4 h-4 mr-1" /> : <MessageCircle className="w-4 h-4 mr-1" />}
                    {s.whatsapp_sent ? "Enviado" : "WhatsApp"}
                  </Button>
                  {s.whatsapp_sent && (
                    <button onClick={() => desmarcarWhatsApp(s)} disabled={marking === s.id} className="text-[11px] text-gray-500 hover:text-red-600 underline" title="Marcar como no enviada">
                      Desmarcar
                    </button>
                  )}
                </div>
              </div>
              {s.total_cotizado > 0 && (
                <p className="text-xs text-gray-500 mt-2">Total cotizado: <b style={{ color: BID_NAVY }}>{money(s.total_cotizado)}</b> · Estimado BIDAI: {money(s.total_estimado)}</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}