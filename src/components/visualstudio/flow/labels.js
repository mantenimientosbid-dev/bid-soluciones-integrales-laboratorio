export const PROVIDER_LABELS = {
  base44_native: "Base44",
  replicate_api: "Replicate",
  comfyui_self_hosted: "ComfyUI",
};

// Estados del flujo, en el orden en que los vive el usuario.
export const FLOW_STATUS = {
  propuesta: { label: "Propuesta lista", color: "#1D4ED8", bg: "#DBEAFE" },
  preparando: { label: "Preparando etapas", color: "#1D4ED8", bg: "#DBEAFE" },
  disponibles: { label: "Etapas disponibles", color: "#047857", bg: "#D1FAE5" },
  revision: { label: "Revisión necesaria", color: "#B45309", bg: "#FEF3C7" },
  listo: { label: "Listo para generar", color: "#047857", bg: "#D1FAE5" },
  pendiente: { label: "Pendiente", color: "#6B7280", bg: "#F3F4F6" },
};

// Origen de cada etapa: imagen heredada o plan del motor estructurado.
export const STAGE_ORIGIN = {
  plan: { label: "Motor estructurado", color: "#1D4ED8", bg: "#DBEAFE" },
  heredada: { label: "Imagen heredada", color: "#B45309", bg: "#FEF3C7" },
  pendiente: { label: "Sin imagen", color: "#6B7280", bg: "#F3F4F6" },
};

export function stageOrigin(stage, plan) {
  if (plan) return "plan";
  if (stage?.image_uri || stage?.image_url) return "heredada";
  return "pendiente";
}