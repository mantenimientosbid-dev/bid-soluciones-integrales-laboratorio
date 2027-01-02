import React, { useEffect, useRef, useState } from "react";
import { Minus, Plus, Maximize2, Check } from "lucide-react";
import { drawRegions, regionAtPoint, translateRegion } from "@/lib/visualStudio";
import {
  isObjectRegion, moveObjectRegion, resizeObjectFromCorner, transformObjectRegion,
  objectCenter, objectRegionAtPoint, hitObjectHandle, drawObjectHandles,
} from "@/lib/visualObjectPlacement";

// Lienzo interactivo del editor visual. Todas las regiones viven en coordenadas
// normalizadas (0-1) sobre la imagen original, de modo que el zoom, el tamaño de
// pantalla y la rotación del dispositivo no alteran la máscara.
export default function CanvasEditor({
  imageUrl, regions, tool, regionType, selectedIndex, onSelect, onChange, onBeginDrag,
  disabled = false, className = "",
}) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const dragRef = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [displaySize, setDisplaySize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [draft, setDraft] = useState(null);
  const [polygonPts, setPolygonPts] = useState([]);

  useEffect(() => {
    dragRef.current = null;
    setDraft(null);
    setPolygonPts([]);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setSize({ w: 0, h: 0 });
  }, [imageUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const observer = new ResizeObserver(() => {
      setDisplaySize({ width: canvas.clientWidth, height: canvas.clientHeight });
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  const polygonDraft = polygonPts.length
    ? { type: regionType, shape: "polygon", points: polygonPts }
    : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size.w) return;
    const ctx = canvas.getContext("2d");
    drawRegions(ctx, regions, size.w, size.h, {
      draft: draft || polygonDraft,
      selectedIndex,
    });
    if (tool === "objeto" && selectedIndex >= 0) {
      drawObjectHandles(ctx, regions[selectedIndex], size.w, size.h, displaySize.width * zoom, displaySize.height * zoom);
    }
  }, [regions, draft, polygonPts, selectedIndex, size, tool, displaySize, zoom]);

  const handleImageLoad = (e) => {
    const img = e.target;
    const max = 1800;
    const ratio = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    setSize({
      w: Math.round(img.naturalWidth * ratio),
      h: Math.round(img.naturalHeight * ratio),
    });
  };

  const pointFromEvent = (e, clampToPhoto = true) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    return clampToPhoto ? { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) } : { x, y };
  };

  const commitRegion = (region) => {
    if (!region || (region.points || []).length < 2) return;
    onChange([...regions, { label: "", ...region }]);
  };

  const handlePointerDown = (e) => {
    if (!size.w || disabled || dragRef.current || !e.isPrimary || e.button !== 0) return;
    const p = pointFromEvent(e);

    if (tool === "objeto") {
      const rect = canvasRef.current.getBoundingClientRect();
      const hit = hitObjectHandle(regions[selectedIndex], p, rect.width, rect.height);
      const idx = hit ? selectedIndex : objectRegionAtPoint(regions, p);
      onSelect(idx);
      if (idx >= 0) {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        dragRef.current = {
          mode: "object-move", ...hit, idx, original: regions[idx], start: p, pointerId: e.pointerId,
        };
      }
      return;
    }
    if (tool === "mover") {
      dragRef.current = { mode: "pan", clientX: e.clientX, clientY: e.clientY, startPan: pan, pointerId: e.pointerId };
      return;
    }
    if (tool === "seleccionar") {
      const idx = regionAtPoint(regions, p);
      onSelect(idx);
      if (idx >= 0) {
        onBeginDrag?.();
        dragRef.current = { mode: "move", idx, last: p, pointerId: e.pointerId };
      }
      return;
    }
    if (tool === "borrar") {
      const idx = regionAtPoint(regions, p);
      if (idx >= 0 && !regions[idx].elementId) onChange(regions.filter((_, i) => i !== idx));
      return;
    }
    if (tool === "poligono") {
      setPolygonPts((prev) => [...prev, p]);
      return;
    }

    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { mode: "draw", start: p, pointerId: e.pointerId };
    setDraft({ type: regionType, shape: tool, points: [p, p] });
  };

  const handlePointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId || disabled) return;
    const p = pointFromEvent(e);

    if (drag.mode.startsWith("object-")) {
      const pointer = pointFromEvent(e, false);
      const photo = { width: size.w, height: size.h };
      let next;
      if (drag.mode === "object-resize") {
        const corner = drag.original.points[drag.index];
        const target = { x: corner.x + pointer.x - drag.start.x, y: corner.y + pointer.y - drag.start.y };
        const display = canvasRef.current.getBoundingClientRect();
        next = resizeObjectFromCorner(drag.original, drag.index, target, photo, 16 * size.w / display.width);
      } else if (drag.mode === "object-rotate") {
        const center = objectCenter(drag.original);
        const angle = (pos) => Math.atan2((pos.y - center.y) * size.h, (pos.x - center.x) * size.w);
        const degrees = (angle(pointer) - angle(drag.start)) * 180 / Math.PI;
        next = transformObjectRegion(drag.original, { degrees }, photo);
      } else {
        next = moveObjectRegion(drag.original, pointer.x - drag.start.x, pointer.y - drag.start.y);
      }
      if (!drag.changed && Math.hypot(pointer.x - drag.start.x, pointer.y - drag.start.y) < 0.001) return;
      if (!drag.changed) {
        onBeginDrag?.();
        drag.changed = true;
      }
      onChange(regions.map((region, index) => index === drag.idx ? next : region), true);
      return;
    }
    if (drag.mode === "pan") {
      setPan({
        x: drag.startPan.x + (e.clientX - drag.clientX),
        y: drag.startPan.y + (e.clientY - drag.clientY),
      });
      return;
    }
    if (drag.mode === "move") {
      const dx = p.x - drag.last.x;
      const dy = p.y - drag.last.y;
      dragRef.current = { ...drag, last: p };
      onChange(regions.map((region, index) => {
        if (index !== drag.idx) return region;
        return isObjectRegion(region) ? moveObjectRegion(region, dx, dy) : translateRegion(region, dx, dy);
      }), true);
      return;
    }
    if (drag.mode === "draw") {
      if (tool === "pincel") {
        setDraft((prev) => {
          const pts = prev?.points || [];
          const last = pts[pts.length - 1];
          if (last && Math.hypot(p.x - last.x, p.y - last.y) < 0.004) return prev;
          return { type: regionType, shape: "brush", points: [...pts, p] };
        });
      } else {
        setDraft({ type: regionType, shape: tool, points: [drag.start, p] });
      }
    }
  };

  const handlePointerUp = (e) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (drag?.mode === "draw" && draft) {
      commitRegion(draft);
      setDraft(null);
    }
  };

  const handlePointerCancel = (e) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDraft(null);
    if (drag.changed) {
      onChange(regions.map((region, index) => index === drag.idx ? drag.original : region), true);
    }
  };

  const closePolygon = () => {
    if (polygonPts.length < 3) return;
    commitRegion({ type: regionType, shape: "polygon", points: polygonPts });
    setPolygonPts([]);
  };

  return (
    <div className={`relative ${className}`}>
      <div
        ref={wrapRef}
        className="relative overflow-hidden rounded-2xl bg-[#0A1628] select-none flex items-center justify-center"
        style={{ touchAction: "pan-y" }}
      >
        <div
          className="relative min-w-0 max-w-full origin-center transition-transform duration-150"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          <img
            src={imageUrl}
            alt="Fotografía del inmueble"
            onLoad={handleImageLoad}
            draggable={false}
            className="block w-auto max-w-full h-auto max-h-[46vh] md:max-h-[70vh]"
          />
          <canvas
            ref={canvasRef}
            width={size.w || 1}
            height={size.h || 1}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={(event) => {
              if (!event.currentTarget.hasPointerCapture?.(event.pointerId)) handlePointerUp(event);
            }}
            onPointerCancel={handlePointerCancel}
            onLostPointerCapture={handlePointerCancel}
            onDoubleClick={() => { if (tool === "poligono") closePolygon(); }}
            className="absolute inset-0 w-full h-full"
            style={{
              touchAction: "none",
              cursor: tool === "mover" ? "grab" : tool === "objeto" ? "move" : tool === "borrar" ? "not-allowed" : "crosshair",
            }}
          />
        </div>
      </div>

      {/* Zoom y cierre de polígono */}
      <div className="absolute top-2 right-2 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}
          className="w-8 h-8 rounded-lg bg-white/90 text-[#013144] flex items-center justify-center shadow"
          aria-label="Acercar"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))}
          className="w-8 h-8 rounded-lg bg-white/90 text-[#013144] flex items-center justify-center shadow"
          aria-label="Alejar"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
          className="w-8 h-8 rounded-lg bg-white/90 text-[#013144] flex items-center justify-center shadow"
          aria-label="Restablecer vista"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>

      {tool === "poligono" && polygonPts.length > 0 && (
        <button
          type="button"
          onClick={closePolygon}
          disabled={polygonPts.length < 3}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-4 py-2 rounded-full text-sm font-bold text-white shadow-lg disabled:opacity-50"
          style={{ backgroundColor: "#013144" }}
        >
          <Check className="w-4 h-4" />
          Cerrar zona ({polygonPts.length} puntos)
        </button>
      )}
    </div>
  );
}
