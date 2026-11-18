import { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";

// Hook de notificaciones en vivo para el admin.
// - Mantiene un contador de no leídas (para la campana).
// - Al llegar una notificación nueva de tipo "new_order" (cotización aceptada/firmada)
//   muestra un toast y, si el admin concedió permiso, una notificación del navegador.
//
// NOTA: Base44 NO soporta Web Push real (push de dispositivo en segundo plano).
// La Notification API del navegador se usa como respaldo mientras el admin está en la app.
export function useAdminLiveNotifications(enabled = true) {
  const [unread, setUnread] = useState(0);
  const seen = useRef(new Set());
  const { toast } = useToast();

  useEffect(() => {
    if (!enabled) return;
    let unsub = () => {};
    let alive = true;

    (async () => {
      // Carga inicial para marcar las existentes como "vistas" (no disparar toast al abrir).
      try {
        const list = await base44.entities.AdminNotification.list("-created_date", 50);
        if (!alive) return;
        list.forEach(n => seen.current.add(n.id));
        setUnread(list.filter(n => !n.read).length);
      } catch (_) {}

      // Suscripción en vivo: avisa apenas se cree una nueva notificación.
      try {
        unsub = base44.entities.AdminNotification.subscribe((event) => {
          if (event.type === "create") {
            const n = event.data;
            if (!n || seen.current.has(n.id)) return;
            seen.current.add(n.id);
            if (!n.read) setUnread(u => u + 1);

            if (n.type === "new_order") {
              toast({
                title: n.title || "Cotización aceptada y firmada",
                description: n.message || "Requiere asignar técnico.",
              });
              try {
                if ("Notification" in window && Notification.permission === "granted") {
                  new Notification(n.title || "BID — Cotización aceptada", {
                    body: n.message || "",
                    tag: n.id,
                  });
                }
              } catch (_) {}
            }
          } else if (event.type === "update" || event.type === "delete") {
            base44.entities.AdminNotification.list("-created_date", 50)
              .then(list => { if (alive) setUnread(list.filter(n => !n.read).length); })
              .catch(() => {});
          }
        });
      } catch (_) {}
    })();

    return () => { alive = false; unsub && unsub(); };
  }, [enabled]);

  return { unread };
}