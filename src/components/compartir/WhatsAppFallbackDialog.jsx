// Diálogo de fallback reutilizable: se muestra cuando el navegador bloqueó la
// apertura automática de WhatsApp (window.open devolvió null).
// El usuario abre manualmente (tap en <a> = siempre permitido) y entonces sí
// se marca lo que haya que marcar (via onConfirm). Se cierra tocando fuera o la X.
import React from "react";
import { MessageCircle, Copy } from "lucide-react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";

export default function WhatsAppFallbackDialog({ open, mensaje, waUrl, onClose, onConfirm }) {
  if (!open) return null;
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose?.(); }}>
      <DialogContent className="w-full max-w-md mx-auto rounded-2xl p-0">
        <DialogHeader>
          <DialogTitle className="text-lg font-extrabold flex items-center gap-2">
            <MessageCircle className="w-5 h-5 text-green-600" /> Compartir por WhatsApp
          </DialogTitle>
        </DialogHeader>
        <div className="px-6 pb-6 space-y-3">
          <p className="text-sm text-gray-600">
            Tu navegador bloqueó la apertura automática. Toca <strong>Abrir WhatsApp</strong> para enviar el mensaje con el link:
          </p>
          <div className="rounded-xl bg-gray-50 border border-gray-200 p-3 text-xs text-gray-700 whitespace-pre-wrap max-h-40 overflow-y-auto">
            {mensaje}
          </div>
          <div className="flex flex-col gap-2">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onConfirm}
              className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white"
              style={{ backgroundColor: "#16a34a", minHeight: 48 }}
            >
              <MessageCircle className="w-4 h-4" /> Abrir WhatsApp
            </a>
            <button
              onClick={() => { try { navigator.clipboard?.writeText(mensaje); } catch (_) {} }}
              className="flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold border border-gray-300 text-gray-700 hover:bg-gray-50"
              style={{ minHeight: 48 }}
            >
              <Copy className="w-4 h-4" /> Copiar mensaje
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}