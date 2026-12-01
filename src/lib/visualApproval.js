export function proposalMatchesPhoto(variant, photo, singlePhoto) {
  if (!photo?.id) return false;
  if (variant.source_image_id) return variant.source_image_id === photo.id;
  if (variant.source_image_uri) return variant.source_image_uri === photo.file_uri;
  return singlePhoto;
}

export function approvedProposalForPhoto(variants, photo, singlePhoto) {
  const eligible = variants.filter((variant) => variant.status === "aprobada" && !variant.is_deleted
    && proposalMatchesPhoto(variant, photo, singlePhoto));
  return eligible.reduce((latest, variant) => (
    !latest || (variant.approved_at || "") > (latest.approved_at || "") ? variant : latest
  ), null);
}

export async function saveProposalApproval({ entities, variant, sessionId, project, user }) {
  const current = await entities.VisualVariant.get(variant.id);
  if (!current || current.is_deleted || current.visual_session_id !== sessionId) {
    throw new Error("La propuesta ya no pertenece a esta sesión.");
  }
  if (project && current.visual_project_id !== project.id) {
    throw new Error("La propuesta ya no pertenece a este proyecto.");
  }
  if (!current.image_uri && !current.image_url) throw new Error("La propuesta todavía no tiene una imagen disponible para aprobar.");
  if (!["pendiente", "aprobada"].includes(current.status)) throw new Error("Esta propuesta ya no está disponible para aprobar.");
  const visualProject = project || (current.visual_project_id
    ? await entities.VisualProject.get(current.visual_project_id)
    : null);
  if (current.visual_project_id && !visualProject) throw new Error("El proyecto ya no está disponible.");

  const history = await entities.VisualApproval.filter({ visual_variant_id: current.id, decision: "aprobada" });
  const recorded = history.find((item) => item.decided_at && (current.status === "aprobada"
    ? item.decided_at === current.approved_at
    : (!current.approved_at || item.decided_at > current.approved_at)));
  const decidedAt = recorded?.decided_at || (current.status === "aprobada" && current.approved_at) || new Date().toISOString();
  const author = recorded?.approved_by_name || user.full_name || user.email || "";
  const patch = { status: "aprobada", approved_at: decidedAt, approved_by_name: author };
  if (!recorded) {
    await entities.VisualApproval.create({
      visual_variant_id: current.id,
      visual_project_id: current.visual_project_id || "",
      client_email: current.client_email || "",
      decision: "aprobada",
      approved_by_name: author,
      approved_by_email: user.email || "",
      approved_by_role: user.role || "user",
      decided_at: decidedAt,
    });
  }
  if (visualProject) {
    await entities.VisualProject.update(visualProject.id, {
      status: "aprobado",
      approved_variant_uri: current.image_uri || "",
      cover_image_uri: visualProject.cover_image_uri || current.source_image_uri || "",
    });
  }
  await entities.VisualSession.update(sessionId, {
    status: "aprobada",
    ...(current.source_image_id ? { active_source_image_id: current.source_image_id } : {}),
  });
  if (current.status !== "aprobada" || !current.approved_at) {
    await entities.VisualVariant.update(current.id, patch);
  }
  return { ...current, ...patch };
}
