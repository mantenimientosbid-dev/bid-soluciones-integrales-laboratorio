import React, { useState } from "react";
import { Loader2 } from "lucide-react";
import { ELEMENT_TYPES, MEASUREMENT_SOURCES } from "@/lib/buildingElements";
import { REGION_TYPES } from "@/lib/visualStudio";

const REGION_LABEL = REGION_TYPES.reduce((acc, t) => ({ ...acc, [t.key]: t.label }), {});

const fieldCls = "w-full px-2.5 py-2 rounded-lg border border-gray-200 text-xs text-gray-800 bg-white";
const labelCls = "block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1";

// Formulario de un elemento constructivo. No deduce medidas: lo que el usuario
// declara se guarda como medida declarada y se marca como tal.
export default function ElementForm({ regions = [], systems = [], defaultRegion = 0, busy, onCancel, onSubmit }) {
  const [regionIndex, setRegionIndex] = useState(Math.max(0, defaultRegion));
  const [elementType, setElementType] = useState("muro");
  const [label, setLabel] = useState("");
  const [systemKey, setSystemKey] = useState("");
  const [appearsStage, setAppearsStage] = useState(1);
  const [closesStage, setClosesStage] = useState(0);
  const [material, setMaterial] = useState("");
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [measurementSource, setMeasurementSource] = useState("sin_escala");

  const submit = (event) => {
    event.preventDefault();
    const system = systems.find((s) => s.key === systemKey);
    onSubmit({
      regionIndex: Number(regionIndex) || 0,
      elementType,
      label,
      systemKey,
      systemLabel: system?.label || "",
      appearsStage: Number(appearsStage) || 1,
      closesStage: Number(closesStage) || 0,
      material,
      dimensions: { width_m: Number(width) || 0, height_m: Number(height) || 0 },
      measurementSource,
    });
  };

  return (
    <form onSubmit={submit} className="space-y-2 rounded-xl border border-gray-200 bg-[#F8FAFC] p-2.5">
      <div>
        <label className={labelCls} htmlFor="el-region">Marca de la fotografía</label>
        <select
          id="el-region"
          value={regionIndex}
          onChange={(e) => setRegionIndex(e.target.value)}
          className={fieldCls}
        >
          {regions.map((r, i) => (
            <option key={i} value={i}>
              Marca {i + 1} · {REGION_LABEL[r.type] || r.type}{r.label ? ` · ${r.label}` : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={labelCls} htmlFor="el-type">Tipo de elemento</label>
          <select id="el-type" value={elementType} onChange={(e) => setElementType(e.target.value)} className={fieldCls}>
            {ELEMENT_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls} htmlFor="el-system">Sistema</label>
          <select id="el-system" value={systemKey} onChange={(e) => setSystemKey(e.target.value)} className={fieldCls}>
            <option value="">Sin sistema</option>
            {systems.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label className={labelCls} htmlFor="el-label">Nombre (opcional)</label>
        <input
          id="el-label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Muro divisorio de la recámara"
          className={fieldCls}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={labelCls} htmlFor="el-appears">Aparece en etapa</label>
          <input
            id="el-appears"
            type="number"
            min="1"
            max="20"
            value={appearsStage}
            onChange={(e) => setAppearsStage(e.target.value)}
            className={fieldCls}
          />
        </div>
        <div>
          <label className={labelCls} htmlFor="el-closes">Se oculta en etapa</label>
          <input
            id="el-closes"
            type="number"
            min="0"
            max="20"
            value={closesStage}
            onChange={(e) => setClosesStage(e.target.value)}
            className={fieldCls}
          />
          <p className="text-[9px] text-gray-400 mt-0.5">0 = permanece hasta el final</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={labelCls} htmlFor="el-width">Ancho (m)</label>
          <input id="el-width" type="number" min="0" step="0.01" value={width} onChange={(e) => setWidth(e.target.value)} className={fieldCls} />
        </div>
        <div>
          <label className={labelCls} htmlFor="el-height">Alto (m)</label>
          <input id="el-height" type="number" min="0" step="0.01" value={height} onChange={(e) => setHeight(e.target.value)} className={fieldCls} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={labelCls} htmlFor="el-material">Material</label>
          <input id="el-material" value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="Tablaroca lisa" className={fieldCls} />
        </div>
        <div>
          <label className={labelCls} htmlFor="el-measure">Origen de medidas</label>
          <select id="el-measure" value={measurementSource} onChange={(e) => setMeasurementSource(e.target.value)} className={fieldCls}>
            {MEASUREMENT_SOURCES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </div>
      </div>

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="flex-1 py-2 rounded-lg border border-gray-200 bg-white text-xs font-semibold text-gray-600 disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={busy}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold text-white disabled:opacity-50"
          style={{ backgroundColor: "#013144" }}
        >
          {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Guardar elemento
        </button>
      </div>
    </form>
  );
}