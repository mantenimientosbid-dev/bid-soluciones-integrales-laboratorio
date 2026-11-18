// Diálogo ÚNICO de confirmación de envío por WhatsApp.
// Se muestra SIEMPRE después de abrir WhatsApp (no confiamos en el retorno de
// window.open: en móvil devuelve null aunque WhatsApp sí abra). El usuario
// confirma manualmente "Sí, ya la envié" → onConfirm. Si cierra o dice
// "Todavía no" → onClose (no se marca nada como enviado).
import React from "react";
import { MessageCircle, CheckCircle2, Copy } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

export default function WhatsAppConfirmDialog({ open, mensaje, waUrl, onClose, onConfirm, titulo }) {
  if (!open) return null;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent className="w-full max-w-md mx-auto rounded-2xl p-0">
        <DialogHeader>
          <DialogTitle className="text-lg font-extrabold flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-green-600" /> {titulo || "¿Ya enviaste la cotización?"}
          </DialogTitle>
        </DialogHeader>
        <div className="px-6 pb-6 space-y-3">
          <p className="text-sm text-gray-600">
            Abrimos WhatsApp con el mensaje y el link. Cuando ya lo hayas enviado, confírmalo para que la cotización quede <strong>vigente</strong> y el cliente pueda abrirla.
          </p>
          <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 text-xs text-gray-700 whitespace-pre-wrap max-h-40 overflow-y-auto">
            {mensaje}
          </div>
          <div className="flex flex-col gap-2">
            <button
              onClick={onConfirm}
              className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white"
              style={{ backgroundColor: "#16a34a", minHeight: 48 }}
            >
              <CheckCircle2 className="w-4 h-4" /> Sí, ya la envié
            </button>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-[#013144] border border-[#013144] hover:bg-blue-50"
              style={{ minHeight: 48 }}
            >
              <MessageCircle className="w-4 h-4" /> Re-abrir WhatsApp
            </a>
            <button
              onClick={() => { try { navigator.clipboard?.writeText(mensaje); } catch (_) {} }}
              className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold border border-gray-300 text-gray-700 hover:bg-gray-50"
              style={{ minHeight: 48 }}
            >
              <Copy className="w-4 h-4" /> Copiar mensaje
            </button>
            <button
              onClick={onClose}
              className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-semibold text-gray-500"
              style={{ minHeight: 48 }}
            >
              Todavía no
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}