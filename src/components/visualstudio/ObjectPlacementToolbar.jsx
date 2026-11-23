import React,{useState} from "react";
import {Move,RotateCcw,StretchHorizontal,StretchVertical,Plus} from "lucide-react";
import TypologyPicker from "./configurador/TypologyPicker";
import {isObjectRegion,objectTypologyFromRegion} from "@/lib/visualObjectPlacement";

// La lista de tipologías procede de ConstructionTypology vía TypologyPicker.
export default function ObjectPlacementToolbar({selectedRegion,onAdd,onTransform,onConfigure,configuring=false}){
 const [key,setKey]=useState("");
 const selected=isObjectRegion(selectedRegion);
 const button="px-2 py-2 rounded-lg border border-gray-200 bg-white text-[11px] font-semibold text-[#013144] disabled:opacity-40";
 return <section className="bg-white rounded-2xl border border-gray-200 p-3 space-y-2">
 <div><p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Elementos sobre fotografía</p>
 <p className="text-[10px] text-gray-500">Elige una tipología, colócala y ajústala. La figura es conceptual, no está a escala.</p></div>
 <TypologyPicker value={key} onChange={setKey}/>
 <button type="button" disabled={!key} onClick={()=>onAdd(key)} className="w-full flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-bold bg-[#013144] text-white disabled:opacity-40"><Plus className="w-4 h-4"/>Colocar elemento en fotografía</button>
 {selected&&<>
 <p className="text-[11px] font-semibold text-gray-700">Objeto seleccionado: {objectTypologyFromRegion(selectedRegion)}</p>
 <p className="text-[10px] text-gray-500">Arrástralo sobre la foto. Usa las esquinas para cambiar su tamaño y el punto superior para girarlo.</p>
 <div className="grid grid-cols-3 gap-1.5">
 <button type="button" className={button} onClick={()=>onTransform({scaleX:.85})} aria-label="Reducir ancho">Ancho −</button>
 <button type="button" className={button} onClick={()=>onTransform({scaleX:1.15})} aria-label="Aumentar ancho">Ancho +</button>
 <button type="button" className={button} onClick={()=>onTransform({degrees:15})}><RotateCcw className="w-3.5 h-3.5 inline"/> Girar</button>
 <button type="button" className={button} onClick={()=>onTransform({scaleY:.85})} aria-label="Reducir alto">Alto −</button>
 <button type="button" className={button} onClick={()=>onTransform({scaleY:1.15})} aria-label="Aumentar alto">Alto +</button>
 <button type="button" className={button} onClick={()=>onTransform({degrees:-15})}>Girar ↶</button>
 </div>
 <button type="button" disabled={configuring} onClick={onConfigure} className="w-full rounded-xl bg-[#E8F1F5] text-[#013144] px-3 py-2 text-xs font-bold disabled:opacity-50">{configuring?"Guardando zona…":"Guardar zona y configurar medidas / etapas"}</button>
 </>}
 </section>;
}
