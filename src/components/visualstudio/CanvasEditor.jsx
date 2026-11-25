import React, { useEffect, useRef, useState } from "react";
import { Minus, Plus, Maximize2, Check } from "lucide-react";
import { drawRegions } from "@/lib/visualStudio";
import { drawObjectGuide, editableRegionAtPoint, hitRegionVertex, isEditablePolygon, moveRegion, moveRegionVertex } from "@/lib/visualObjectPlacement";

const ARROW_MOVES = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const boundPoint = ({ x, y }) => ({ x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) });
function canvasSize(img) {
  if (!img?.naturalWidth || !img.naturalHeight) return { w: 0, h: 0 };
  const scale = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
  return { w: Math.round(img.naturalWidth * scale), h: Math.round(img.naturalHeight * scale) };
}

// Lienzo interactivo del editor visual. Todas las regiones viven en coordenadas
// normalizadas (0-1) sobre la imagen original, de modo que el zoom, el tamaño de
// pantalla y la rotación del dispositivo no alteran la máscara.
export default function CanvasEditor({
  imageUrl, regions, tool, regionType, selectedIndex, onSelect, onChange, className = "",
}) {
  const canvasRef = useRef(null);
  const imageRef = useRef(null);
  const dragRef = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [draft, setDraft] = useState(null);
  const [preview, setPreview] = useState(null);
  const [polygonPts, setPolygonPts] = useState([]);

  useEffect(() => {
    dragRef.current = null;
    setDraft(null);
    setPreview(null);
    setPolygonPts([]);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setSize(imageRef.current?.complete ? canvasSize(imageRef.current) : { w: 0, h: 0 });
  }, [imageUrl]);

  useEffect(() => {
    if (tool !== "poligono") setPolygonPts([]);
  }, [tool]);

  const editVertices = tool === "vertices" || tool === "objeto";
  const selectMode = editVertices || tool === "seleccionar";
  const selected = preview?.idx === selectedIndex ? preview.region : regions[selectedIndex];
  const vertices = editVertices && isEditablePolygon(selected) ? selected.points : [];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size.w) return;
    const ctx = canvas.getContext("2d");
    const displayRegions = preview ? regions.map((region, index) => index === preview.idx ? preview.region : region) : regions;
    const polygonDraft = polygonPts.length ? { type: regionType, shape: "polygon", points: polygonPts } : null;
    drawRegions(ctx, displayRegions, size.w, size.h, {
      draft: draft || polygonDraft,
      selectedIndex,
    });
    displayRegions.forEach((region) => drawObjectGuide(ctx, region, size.w, size.h));
  }, [regions, draft, polygonPts, preview, regionType, selectedIndex, size]);

  const handleImageLoad = (event) => setSize(canvasSize(event.currentTarget));

  const pointFromEvent = (e, rect) => {
    return {
      x: (e.clientX - rect.left) / rect.width,
      y: (e.clientY - rect.top) / rect.height,
    };
  };

  const commitRegion = (region) => {
    if (!region || region.points.length < 2) return;
    onChange([...regions, { label: "", ...region }]);
    onSelect(regions.length);
  };

  const changeRegion = (index, next) => {
    if (next === regions[index]) return;
    onChange(regions.map((region, i) => i === index ? next : region));
    onSelect(index);
  };

  const handlePointerDown = (e) => {
    if (!size.w || dragRef.current || e.button !== 0) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const p = pointFromEvent(e, rect);
    const startDrag = (details) => {
      e.currentTarget.setPointerCapture?.(e.pointerId);
      dragRef.current = { ...details, pointerId: e.pointerId, rect, start: p, clientX: e.clientX, clientY: e.clientY };
    };

    if (selectMode) {
      const hitRadius = e.pointerType === "touch" ? 22 : 11;
      const vertex = editVertices ? hitRegionVertex(selected, p, rect.width, rect.height, hitRadius) : -1;
      const idx = vertex >= 0 ? selectedIndex : editableRegionAtPoint(regions, p);
      onSelect(idx);
      if (idx >= 0) startDrag({ mode: "edit", idx, vertex, original: regions[idx] });
    } else if (tool === "mover") {
      startDrag({ mode: "pan", startPan: pan });
    } else if (tool === "poligono") {
      setPolygonPts((prev) => [...prev, boundPoint(p)]);
    } else {
      const point = boundPoint(p);
      const region = { type: regionType, shape: tool === "pincel" ? "brush" : tool, points: [point, point] };
      startDrag({ mode: "draw", region });
      setDraft(region);
    }
  };

  const updateRegion = (drag, event) => {
    if (Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY) < 3) return drag.original;
    const point = pointFromEvent(event, drag.rect);
    const dx = point.x - drag.start.x;
    const dy = point.y - drag.start.y;
    if (drag.vertex < 0) return moveRegion(drag.original, dx, dy);
    const original = drag.original.points[drag.vertex];
    return moveRegionVertex(drag.original, drag.vertex, { x: original.x + dx, y: original.y + dy });
  };

  const updateDrawing = (drag, event) => {
    const p = boundPoint(pointFromEvent(event, drag.rect));
    const { points, shape } = drag.region;
    if (shape !== "brush") return { ...drag.region, points: [points[0], p] };
    const last = points[points.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) < 0.004) return drag.region;
    return { ...drag.region, points: [...points, p] };
  };

  const handlePointerMove = (e) => {
    const drag = dragRef.current;
    if (drag?.pointerId !== e.pointerId) return;
    if (drag.mode === "pan") {
      setPan({
        x: drag.startPan.x + (e.clientX - drag.clientX),
        y: drag.startPan.y + (e.clientY - drag.clientY),
      });
    } else if (drag.mode === "edit") {
      setPreview({ idx: drag.idx, region: updateRegion(drag, e) });
    } else if (drag.mode === "draw") {
      drag.region = updateDrawing(drag, e);
      setDraft(drag.region);
    }
  };

  const handlePointerUp = (e) => {
    const drag = dragRef.current;
    if (drag?.pointerId !== e.pointerId) return;
    dragRef.current = null;
    if (drag.mode === "draw") {
      commitRegion(updateDrawing(drag, e));
      setDraft(null);
    } else if (drag.mode === "edit") {
      setPreview(null);
      if (regions[drag.idx] === drag.original) changeRegion(drag.idx, updateRegion(drag, e));
    }
  };

  const handlePointerCancel = (e) => {
    if (dragRef.current?.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDraft(null);
    setPreview(null);
  };

  const handleVertexKey = (event, index) => {
    const direction = ARROW_MOVES[event.key];
    if (!direction) return;
    event.preventDefault();
    const [dx, dy] = direction;
    const step = event.shiftKey ? 0.02 : 0.005;
    const point = vertices[index];
    changeRegion(selectedIndex, moveRegionVertex(selected, index, { x: point.x + dx * step, y: point.y + dy * step }));
  };

  const closePolygon = (removeDoubleClickPoint = false) => {
    const last = polygonPts[polygonPts.length - 1];
    const previous = polygonPts[polygonPts.length - 2];
    const duplicate = removeDoubleClickPoint && previous && Math.hypot(last.x - previous.x, last.y - previous.y) < 0.01;
    const points = duplicate ? polygonPts.slice(0, -1) : polygonPts;
    if (points.length < 3) return;
    commitRegion({ type: regionType, shape: "polygon", points });
    setPolygonPts([]);
  };

  return (
    <div className={`relative ${className}`}>
      <div
        className="relative overflow-hidden rounded-2xl bg-[#0A1628] select-none flex items-center justify-center"
        style={{ touchAction: "pan-y" }}
      >
        <div
          className="relative max-w-full origin-center"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
        >
          <img
            src={imageUrl}
            ref={imageRef}
            key={imageUrl}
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
            onPointerCancel={handlePointerCancel}
            onLostPointerCapture={handlePointerCancel}
            onDoubleClick={() => { if (tool === "poligono") closePolygon(true); }}
            className="absolute inset-0 w-full h-full"
            style={{
              touchAction: "none",
              cursor: tool === "mover" ? "grab" : selectMode ? "move" : "crosshair",
            }}
          />
          {vertices.map((point, index) => (
            <button
              key={index}
              type="button"
              aria-label={`Vértice ${index + 1}`}
              onKeyDown={(event) => handleVertexKey(event, index)}
              className="pointer-events-none absolute h-4 w-4 rounded-full border-2 border-white bg-[#013144] shadow focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%`, transform: `translate(-50%, -50%) scale(${1 / zoom})` }}
            />
          ))}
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
          onClick={() => closePolygon()}
          disabled={polygonPts.length < 3}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 flex min-h-11 items-center gap-2 px-4 py-2 rounded-full text-sm font-bold text-white shadow-lg disabled:opacity-50"
          style={{ backgroundColor: "#013144" }}
        >
          <Check className="w-4 h-4" />
          Cerrar zona ({polygonPts.length} puntos)
        </button>
      )}
    </div>
  );
}
