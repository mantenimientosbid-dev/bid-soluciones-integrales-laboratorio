import React from "react";
import { Camera, PencilRuler, Images, Layers, CheckCircle2, ChevronLeft, ChevronRight } from "lucide-react";

// Un solo recorrido; navegar entre pasos no desmonta formularios ni borra cambios.
export const WORKFLOW_STEPS = [
  { key: "foto", label: "Foto", title: "1. Tu fotografía", hint: "Toma o elige la fotografía del espacio que quieres transformar.", Icon: Camera },
  { key: "disenar", label: "Diseñar", title: "2. Diseña sobre la foto", hint: "Marca zonas, agrega objetos y acomódalos. Puedes continuar sin medidas.", Icon: PencilRuler },
  { key: "visualizar", label: "Visualizar", title: "3. Visualiza y aprueba", hint: "Revisa las zonas elegidas y compara la propuesta con la fotografía original.", Icon: Images },
  { key: "etapas", label: "Etapas", title: "4. Proceso constructivo", hint: "Prepara y revisa las etapas de trabajo; generar imágenes requiere confirmación.", Icon: Layers },
  { key: "resultado", label: "Resultado", title: "5. Resultado", hint: "Consulta la propuesta aprobada y el seguimiento cuando la obra esté confirmada.", Icon: CheckCircle2 },
];
export default function VisualWorkflowNav({active,onChange,hasPhoto,hasRegions,hasVariants,hasApproved}){
  const i=Math.max(0,WORKFLOW_STEPS.findIndex(s=>s.key===active));
  const current=WORKFLOW_STEPS[i];
  const states={foto:hasPhoto,disenar:hasRegions,visualizar:hasVariants,etapas:false,resultado:hasApproved};
  return <div className="space-y-3">
    <nav aria-label="Pasos de la propuesta" className="rounded-2xl bg-white border border-gray-200 p-2">
      <div role="tablist" aria-label="Navegación de Visual Studio" className="grid grid-cols-5 gap-1">
        {WORKFLOW_STEPS.map((step,index)=>{
          const chosen=active===step.key,done=!!states[step.key];
          return <button key={step.key} id={`bid-tab-${step.key}`} role="tab" type="button"
            aria-controls={`bid-panel-${step.key}`} aria-selected={chosen}
            onClick={()=>onChange(step.key)}
            className={`relative min-w-0 rounded-xl px-1 py-2 min-h-[65px] flex flex-col items-center justify-center gap-1 border focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F59E0B] ${chosen ? "bg-[#013144] text-white border-[#013144]" : "border-transparent text-gray-600 hover:bg-gray-100"}`}>
            <step.Icon className="w-4 h-4" aria-hidden="true"/>
            <span className="text-[9px] sm:text-[11px] font-bold truncate max-w-full">{step.label}</span>
            {done&&!chosen&&<CheckCircle2 className="absolute right-0.5 top-0.5 w-3 h-3 text-emerald-600" aria-hidden="true"/>}
          </button>;
        })}
      </div>
    </nav>
    <div className="bg-white border border-gray-200 rounded-xl px-3 py-3">
      <h2 className="text-sm font-extrabold text-[#013144]">{current.title}</h2>
      <p className="text-xs text-gray-600 mt-1">{current.hint}</p>
    </div>
    <div className="flex items-center justify-between gap-2">
      <button type="button" disabled={i===0} onClick={()=>onChange(WORKFLOW_STEPS[i-1].key)}
        className="inline-flex items-center gap-1 rounded-lg px-3 py-2 border border-gray-200 bg-white text-xs font-bold text-gray-700 disabled:opacity-40"><ChevronLeft className="w-4 h-4"/>Anterior</button>
      <span className="text-[11px] text-gray-500">{i+1} de {WORKFLOW_STEPS.length}</span>
      <button type="button" disabled={i===WORKFLOW_STEPS.length-1||(active==="foto"&&!hasPhoto)}
        onClick={()=>onChange(WORKFLOW_STEPS[i+1].key)}
        className="inline-flex items-center gap-1 rounded-lg px-3 py-2 bg-[#013144] text-white text-xs font-bold disabled:opacity-40">
        Siguiente{ i<WORKFLOW_STEPS.length-1 ? `: ${WORKFLOW_STEPS[i+1].label}` : "" }<ChevronRight className="w-4 h-4"/>
      </button>
    </div>
    {active==="foto"&&!hasPhoto&&<p className="text-xs text-amber-700">Toma o sube una fotografía para continuar.</p>}
  </div>;
}
