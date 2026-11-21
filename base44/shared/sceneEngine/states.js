// BID Scene Engine — estados constructivos.
//
// Cada etapa es un estado de la escena, no solo un prompt: el motor calcula qué
// elementos constructivos se ven en cada etapa a partir de su etapa de aparición
// y de su etapa de cierre. Así el orden de visualización queda separado de las
// dependencias constructivas y del estado real de ejecución.
//
// Regla: un elemento con `closes_stage = 0` permanece visible hasta el final
// (por ejemplo, el muro terminado). Un elemento con `closes_stage = N` deja de
// verse desde la etapa N (por ejemplo, la estructura metálica queda oculta tras
// el panel).

export function stageRange(element) {
  const appears = Math.max(1, Number(element?.appears_stage) || 1);
  const closes = Math.max(0, Number(element?.closes_stage) || 0);
  return { appears, closes };
}

export function elementVisibleAtStage(element, stageOrder) {
  const order = Number(stageOrder) || 0;
  const { appears, closes } = stageRange(element);
  if (order < appears) return false;
  if (closes > 0 && order >= closes) return false;
  return true;
}

function brief(element) {
  return {
    id: element?.id || "",
    label: element?.label || element?.element_code || element?.element_type || "",
    element_type: element?.element_type || "",
  };
}

// Estados de la escena para una secuencia de etapas.
export function resolveStageStates(elements = [], stages = []) {
  const active = (elements || []).filter((e) => e && e.status !== "archivado" && !e.is_deleted);

  return (stages || [])
    .slice()
    .sort((a, b) => Number(a.stage_order || 0) - Number(b.stage_order || 0))
    .map((stage) => {
      const order = Number(stage.stage_order) || 0;
      const visible = active.filter((e) => elementVisibleAtStage(e, order));
      const hidden = active.filter((e) => !elementVisibleAtStage(e, order));
      const appearing = visible.filter((e) => stageRange(e).appears === order);
      const closing = hidden.filter((e) => {
        const { closes } = stageRange(e);
        return closes > 0 && closes === order;
      });

      return {
        stage_id: stage.id || "",
        stage_order: order,
        stage_name: stage.stage_name || `Etapa ${order}`,
        visible: visible.map(brief),
        hidden: hidden.map(brief),
        appearing: appearing.map((e) => e.label || e.element_code || e.element_type),
        closing: closing.map((e) => e.label || e.element_code || e.element_type),
      };
    });
}