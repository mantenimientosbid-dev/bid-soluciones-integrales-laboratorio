import React, { useEffect, useRef, useState } from "react";
import { Minus, Plus, Maximize2, Check } from "lucide-react";
import { drawRegions, regionAtPoint, translateRegion } from "@/lib/visualStudio";
import {isObjectRegion,moveObjectRegion,transformObjectRegion,objectCenter,hitObjectHandle,drawObjectHandles} from "@/lib/visualObjectPlacement";

// Lienzo interactivo del editor visual. Todas las regiones viven en coordenadas
// normalizadas (0-1) sobre la imagen original, de modo que el zoom, el tamaño de
// pantalla y la rotación del dispositivo no alteran la máscara.
export default function CanvasEditor({
  imageUrl, regions, tool, regionType, selectedIndex, onSelect, onChange, onBeginDrag, className = "",
}) {
  const canvasRef = useRef(null);
  const wrapRef = useRef(null);
  const dragRef = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [draft, setDraft] = useState(null);
  const [polygonPts, setPolygonPts] = useState([]);

  useEffect(() => {
    setDraft(null);
    setPolygonPts([]);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setSize({ w: 0, h: 0 });
  }, [imageUrl]);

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
    if(tool==="objeto" && selectedIndex>=0)drawObjectHandles(ctx,regions[selectedIndex],size.w,size.h);
  }, [regions, draft, polygonPts, selectedIndex, size, tool]);

  const handleImageLoad = (e) => {
    const img = e.target;
    const max = 1800;
    const ratio = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    setSize({
      w: Math.round(img.naturalWidth * ratio),
      h: Math.round(img.naturalHeight * ratio),
    });
  };

  const pointFromEvent = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const commitRegion = (region) => {
    if (!region || (region.points || []).length < 2) return;
    onChange([...regions, { label: "", ...region }]);
  };

  const handlePointerDown = (e) => {
    if (!size.w) return;
    const p = pointFromEvent(e);

    if (tool === "objeto") {
      const selected=regions[selectedIndex];
      const hit=selected&&hitObjectHandle(selected,p,canvasRef.current.clientWidth,canvasRef.current.clientHeight);
      if(hit){
        onBeginDrag?.();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        dragRef.current={...hit,idx:selectedIndex,original:selected,start:p};
        return;
      }
      const idx=regionAtPoint(regions,p);
      onSelect(idx);
      if(idx>=0 && isObjectRegion(regions[idx])){
        onBeginDrag?.();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        dragRef.current={mode:"object-move",idx,last:p};
      }
      return;
    }
    if (tool === "mover") {
      dragRef.current = { mode: "pan", clientX: e.clientX, clientY: e.clientY, startPan: pan };
      return;
    }
    if (tool === "seleccionar") {
      const idx = regionAtPoint(regions, p);
      onSelect(idx);
      if (idx >= 0) {
        onBeginDrag?.();
        dragRef.current = { mode: "move", idx, last: p };
      }
      return;
    }
    if (tool === "borrar") {
      const idx = regionAtPoint(regions, p);
      if (idx >= 0) onChange(regions.filter((_, i) => i !== idx));
      return;
    }
    if (tool === "poligono") {
      setPolygonPts((prev) => [...prev, p]);
      return;
    }

    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { mode: "draw", start: p };
    setDraft({ type: regionType, shape: tool, points: [p, p] });
  };

  const handlePointerMove = (e) => {
    const drag = dragRef.current;
    if (!drag) return;
    const p = pointFromEvent(e);

    if(drag.mode==="object-move"){
      dragRef.current={...drag,last:p};
      onChange(regions.map((r,i)=>i===drag.idx?moveObjectRegion(r,p.x-drag.last.x,p.y-drag.last.y):r),true);
      return;
    }
    if(drag.mode==="object-resize"){
      const c=objectCenter(drag.original);
      const from=Math.hypot((drag.start.x-c.x)*size.w,(drag.start.y-c.y)*size.h);
      const to=Math.hypot((p.x-c.x)*size.w,(p.y-c.y)*size.h);
      const scale=from>0.001?to/from:1;
      onChange(regions.map((r,i)=>i===drag.idx?transformObjectRegion(drag.original,{scaleX:scale,scaleY:scale}):r),true);
      return;
    }
    if(drag.mode==="object-rotate"){
      const c=objectCenter(drag.original);
      const angle=(pt)=>Math.atan2((pt.y-c.y)*size.h,(pt.x-c.x)*size.w);
      const degrees=(angle(p)-angle(drag.start))*180/Math.PI;
      onChange(regions.map((r,i)=>i===drag.idx?transformObjectRegion(drag.original,{degrees}):r),true);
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
      onChange(regions.map((r, i) => (i === drag.idx ? translateRegion(r, dx, dy) : r)), true);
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

  const handlePointerUp = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.mode === "draw" && draft) {
      commitRegion(draft);
      setDraft(null);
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
          className="relative origin-center transition-transform duration-150"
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
            onPointerLeave={handlePointerUp}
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