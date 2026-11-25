import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { proposalStageSequence } from "@/lib/visualProcess";
import StageTimeline from "./StageTimeline";

export default function ApprovedVisualResult({ variant, sessionId, sourceId, imageUrl, onViewImage, onCompare }) {
  const { data: sequences = [] } = useQuery({
    queryKey: ["stage-sequences", sessionId],
    queryFn: () => base44.entities.StageSequence.filter({ visual_session_id: sessionId }, "-created_date"),
  });
  const sequence = proposalStageSequence(sequences, sourceId, variant.id);
  const { data: stages = [] } = useQuery({
    queryKey: ["visual-stages", sequence?.id],
    enabled: !!sequence?.id,
    queryFn: async () => {
      const result = await base44.functions.invoke("visualStudioEtapas", { action: "estado", sequence_id: sequence.id });
      const data = result?.data ?? result;
      if (data?.error) throw Error(data.error);
      return data?.stages || [];
    },
  });
  const rendered = stages.filter((stage) => stage.image_uri || stage.image_url);
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div>
        <h3 className="text-base font-semibold text-[#013144]">{variant.variant_label || "Propuesta aprobada"}</h3>
        <p className="text-sm text-slate-600">Propuesta aprobada</p>
      </div>
      {imageUrl && <button type="button" onClick={() => onViewImage({ url: imageUrl, title: variant.variant_label })}
        className="block w-full overflow-hidden rounded-md bg-slate-100">
        <img src={imageUrl} alt="Ampliar propuesta aprobada" className="mx-auto max-h-[55dvh] w-full object-contain" />
      </button>}
      {!!rendered.length && <StageTimeline stages={rendered} showTechnical={false}
        onOpen={(stage, url) => onViewImage({ url, title: stage.stage_name })}
        onCompareFinal={(stage, url) => onCompare({ beforeUrl: imageUrl, afterUrl: url, beforeLabel: variant.variant_label, afterLabel: stage.stage_name })} />}
    </div>
  );
}
