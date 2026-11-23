import React,{useState} from "react";
import { RotateCcw, Plus } from "lucide-react";
import TypologyPicker from "./configurador/TypologyPicker";
import {isObjectRegion,objectTypologyFromRegion} from "@/lib/visualObjectPlacement";

// La lista de tipologías procede de ConstructionTypology vía TypologyPicker.
export default function ObjectPlacementToolbar({selectedRegion,onAdd,onTransform,onConfigure,configuring=false}){
 const [key,setKey]=useState("");
 const selected=isObjectRegion(selectedRegion);
 const button="px-2 py-2 rounded-lg border border-gray-200 bg-white text-[11px] font-semibold text-[#013144] disabled:opacity-40";
 return <section id="bid-photo-object-tools" className="bg-white rounded-2xl border border-[#A4CDD8] p-3 space-y-3">
 <div><p className="text-sm font-extrabold text-[#013144]">Diseña directamente sobre tu foto</p>
 <p className="text-xs text-gray-600 mt-1">1. Elige lo que vas a construir. 2. Colócalo en la foto. 3. Muévelo y guárdalo. <strong>No necesitas medidas para comenzar.</strong></p></div>
 <TypologyPicker value={key} onChange={setKey}/>
 <button type="button" disabled={!key} onClick={()=>onAdd(key)} className="w-full flex items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-bold bg-[#013144] text-white disabled:opacity-40"><Plus className="w-4 h-4"/>Colocar sobre la foto</button>
 {selected&&<>
 <p className="text-[11px] font-semibold text-gray-700">Objeto seleccionado: {objectTypologyFromRegion(selectedRegion)}</p>
 <p className="text-xs text-gray-600">Arrástralo en la foto; las esquinas cambian su tamaño y el punto superior permite girarlo.</p>
 <div className="grid grid-cols-3 gap-1.5">
 <button type="button" className={button} onClick={()=>onTransform({scaleX:.85})} aria-label="Reducir ancho">Ancho −</button>
 <button type="button" className={button} onClick={()=>onTransform({scaleX:1.15})} aria-label="Aumentar ancho">Ancho +</button>
 <button type="button" className={button} onClick={()=>onTransform({degrees:15})}><RotateCcw className="w-3.5 h-3.5 inline"/> Girar</button>
 <button type="button" className={button} onClick={()=>onTransform({scaleY:.85})} aria-label="Reducir alto">Alto −</button>
 <button type="button" className={button} onClick={()=>onTransform({scaleY:1.15})} aria-label="Aumentar alto">Alto +</button>
 <button type="button" className={button} onClick={()=>onTransform({degrees:-15})}>Girar ↶</button>
 </div>
 <button type="button" disabled={configuring} onClick={onConfigure} className="w-full rounded-xl bg-[#E8F1F5] text-[#013144] px-3 py-2 text-xs font-bold disabled:opacity-50">{configuring?"Guardando…":"Guardar elemento y elegir etapas (medidas opcionales)"}</button>
 </>}
 </section>;
}
