import React, { useEffect, useRef, useState } from "react";
import { Minus, Plus, Maximize2, Check, RotateCw } from "lucide-react";
import { drawRegions } from "@/lib/visualStudio";
import {
  drawObjectGuide, editableRegionAtPoint, hitRegionVertex, isEditablePolygon, isObjectRegion,
  moveRegion, moveRegionVertex, objectCenter, objectRotationHandle, transformObjectRegion,
} from "@/lib/visualObjectPlacement";

const ARROW_MOVES = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const boundPoint = ({ x, y }) => ({ x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) });
const viewButton = "flex h-11 w-11 items-center justify-center rounded-lg text-[#013144] hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#126C79] disabled:opacity-40";
const pointerMoved = (drag, event) => Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY) >= 3;

function canvasSize(img) {
  if (!img?.naturalWidth || !img.naturalHeight) return { w: 0, h: 0 };
  const scale = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
  return { w: Math.round(img.naturalWidth * scale), h: Math.round(img.naturalHeight * scale) };
}

// Lienzo interactivo del editor visual. Todas las regiones viven en coordenadas
// normalizadas (0-1) sobre la imagen original, de modo que el zoom, el tamaño de
// pantalla y la rotación del dispositivo no alteran la máscara.
export default function CanvasEditor({
  imageUrl, regions, tool, regionType, selectedIndex, onSelect, onChange, getRegionStorage, className = "",
}) {
  const canvasRef = useRef(null);
  const imageRef = useRef(null);
  const dragRef = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [viewSize, setViewSize] = useState({ width: 0, height: 0 });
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const measure = () => setViewSize({ width: canvas.clientWidth, height: canvas.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  const selectMode = tool === "vertices" || tool === "objeto" || tool === "seleccionar";
  const selected = preview?.idx === selectedIndex ? preview.region : regions[selectedIndex];
  const selectedObject = selectMode && isObjectRegion(selected);
  const editVertices = selectedObject || tool === "vertices" || tool === "objeto";
  const vertices = editVertices && isEditablePolygon(selected) ? selected.points : [];
  const rotationHandle = selectedObject && objectRotationHandle(selected, viewSize.width * zoom, viewSize.height * zoom);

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
    displayRegions.forEach((region) => drawObjectGuide(ctx, region, size.w, size.h, getRegionStorage?.(region)));
  }, [regions, draft, polygonPts, preview, regionType, selectedIndex, size, getRegionStorage]);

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

  const startDrag = (event, rect, details) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    dragRef.current = {
      ...details, pointerId: event.pointerId, rect, start: pointFromEvent(event, rect),
      clientX: event.clientX, clientY: event.clientY,
    };
  };

  const handlePointerDown = (e) => {
    if (!size.w || dragRef.current || e.button !== 0) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const p = pointFromEvent(e, rect);

    if (selectMode) {
      const hitRadius = e.pointerType === "touch" ? 22 : 11;
      const vertex = editVertices ? hitRegionVertex(selected, p, rect.width, rect.height, hitRadius) : -1;
      const idx = vertex >= 0 ? selectedIndex : editableRegionAtPoint(regions, p);
      onSelect(idx);
      if (idx >= 0) startDrag(e, rect, { mode: "edit", idx, vertex, original: regions[idx] });
    } else if (tool === "mover") {
      startDrag(e, rect, { mode: "pan", startPan: pan });
    } else if (tool === "poligono") {
      setPolygonPts((prev) => [...prev, boundPoint(p)]);
    } else {
      const point = boundPoint(p);
      const region = { type: regionType, shape: tool === "pincel" ? "brush" : tool, points: [point, point] };
      startDrag(e, rect, { mode: "draw", region });
      setDraft(region);
    }
  };

  const startRotation = (event) => {
    if (dragRef.current || event.button !== 0) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const original = regions[selectedIndex];
    startDrag(event, rect, { mode: "rotate", idx: selectedIndex, original, center: objectCenter(original) });
  };

  const rotateBy = (region, rect, degrees) => transformObjectRegion(region, { degrees, aspectRatio: rect.width / rect.height });
  const updateRotation = (drag, event) => {
    const point = pointFromEvent(event, drag.rect);
    const angleAt = ({ x, y }) => Math.atan2((y - drag.center.y) * drag.rect.height, (x - drag.center.x) * drag.rect.width);
    return rotateBy(drag.original, drag.rect, (angleAt(point) - angleAt(drag.start)) * 180 / Math.PI);
  };

  const updateRegion = (drag, event) => {
    if (!pointerMoved(drag, event)) return drag.original;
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
    } else if (drag.mode === "rotate" && (drag.moved || pointerMoved(drag, e))) {
      drag.moved = true;
      setPreview({ idx: drag.idx, region: updateRotation(drag, e) });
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
    } else if (drag.mode === "rotate") {
      setPreview(null);
      if (regions[drag.idx] === drag.original) {
        const region = drag.moved || pointerMoved(drag, e)
          ? updateRotation(drag, e) : rotateBy(drag.original, drag.rect, e.shiftKey ? -15 : 15);
        changeRegion(drag.idx, region);
      }
    }
  };

  const handleRotationClick = (event) => {
    if (event.detail !== 0 || dragRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    changeRegion(selectedIndex, rotateBy(selected, rect, event.shiftKey ? -15 : 15));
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
              style={{
                left: `clamp(${8 / zoom}px, ${point.x * 100}%, calc(100% - ${8 / zoom}px))`,
                top: `clamp(${8 / zoom}px, ${point.y * 100}%, calc(100% - ${8 / zoom}px))`,
                transform: `translate(-50%, -50%) scale(${1 / zoom})`,
              }}
            />
          ))}
          {rotationHandle && (
            <button
              type="button"
              aria-label="Girar objeto"
              title="Toca para girar 15° o arrastra para ajustar"
              onClick={handleRotationClick}
              onPointerDown={startRotation}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerCancel}
              onLostPointerCapture={handlePointerCancel}
              className="absolute flex h-11 w-11 cursor-grab items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-white active:cursor-grabbing"
              style={{
                left: `${rotationHandle.x * 100}%`,
                top: `${rotationHandle.y * 100}%`,
                transform: `translate(-50%, -50%) scale(${1 / zoom})`,
                touchAction: "none",
              }}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#013144] text-white shadow">
                <RotateCw className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="mt-1 flex flex-wrap items-center justify-end gap-x-2">
        {selectedObject && (
          <p className="min-w-0 flex-1 text-xs text-slate-600">
            Arrastra la figura o sus esquinas. Toca el control circular para girar.
          </p>
        )}
        {tool === "poligono" && polygonPts.length > 0 && (
          <button
            type="button"
            onClick={() => closePolygon()}
            disabled={polygonPts.length < 3}
            className="mr-auto flex min-h-11 items-center gap-2 rounded-lg bg-[#013144] px-3 text-xs font-bold text-white disabled:opacity-50"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            Cerrar zona ({polygonPts.length} puntos)
          </button>
        )}
        <div role="group" aria-label="Vista de la fotografía" className="flex">
          <button type="button" disabled={zoom >= 4}
            onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}
            className={viewButton} aria-label="Acercar">
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" disabled={zoom <= 1}
            onClick={() => setZoom((z) => Math.max(1, +(z - 0.25).toFixed(2)))}
            className={viewButton} aria-label="Alejar">
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
            onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}
            className={viewButton} aria-label="Restablecer vista">
            <Maximize2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
