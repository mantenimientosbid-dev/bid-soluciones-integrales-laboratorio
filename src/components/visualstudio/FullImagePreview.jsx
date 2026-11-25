import React, { useState } from "react";
import { ZoomIn, ZoomOut } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export default function FullImagePreview({ image, onClose }) {
  const [zoomed, setZoomed] = useState(false);

  return (
    <Dialog open={!!image} onOpenChange={(open) => {
      if (!open) {
        setZoomed(false);
        onClose();
      }
    }}>
      <DialogContent className="max-h-[calc(100dvh-1rem)] w-[calc(100%-1rem)] max-w-5xl gap-3 overflow-y-auto p-3 sm:p-5">
        <DialogHeader className="pr-9">
          <DialogTitle>{image?.title || "Imagen completa"}</DialogTitle>
          <DialogDescription className="sr-only">Vista del encuadre completo con control de ampliación.</DialogDescription>
        </DialogHeader>
        {image && (
          <div className="space-y-2">
            <div className="max-h-[70dvh] overflow-auto rounded-md bg-[#e9eeef]" tabIndex={zoomed ? 0 : undefined}
              aria-label={zoomed ? "Imagen ampliada, usa el desplazamiento para recorrerla" : undefined}>
              <img src={image.url} alt={image.title}
                className={zoomed ? "w-[180%] max-w-none" : "mx-auto max-h-[70dvh] w-full object-contain"} />
            </div>
            <button type="button" onClick={() => setZoomed((value) => !value)} aria-pressed={zoomed}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-slate-300 px-3 text-sm font-semibold text-[#013144]">
              {zoomed ? <ZoomOut className="size-4" /> : <ZoomIn className="size-4" />}
              {zoomed ? "Ajustar a la pantalla" : "Ampliar imagen"}
            </button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
