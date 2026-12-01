const WORK_OPERATIONS = new Set(["construct", "remove", "repair", "finish"]);
const DIMENSIONS = ["width_m", "height_m", "depth_m"];

export function designFields(work = {}) {
  return {
    ...(WORK_OPERATIONS.has(work.operation) ? { operation: work.operation } : {}),
    ...(typeof work.instructions === "string" ? { instructions: work.instructions.trim() } : {}),
    ...(typeof work.preserve === "string" ? { preserve: work.preserve.trim() } : {}),
    ...(Array.isArray(work.materials) ? { materials: work.materials.filter((item) => item?.name).map(({ name, finish, color_hex }) => ({
      name, ...(finish ? { finish } : {}), ...(color_hex ? { color_hex } : {}),
    })) } : {}),
    ...(work.measurements ? { measurements: Object.fromEntries(DIMENSIONS.filter((key) => (
      Number.isFinite(Number(work.measurements[key])) && Number(work.measurements[key]) > 0
    )).map((key) => [key, Number(work.measurements[key])])) } : {}),
  };
}

export function proposalTargetRegions(regions, type, selectedKey) {
  if (!type) return [];
  const targets = regions.filter((region) => region.type === type
    && (!selectedKey || (region.localKey || region.id) === selectedKey));
  return targets.length ? [...targets, ...regions.filter((region) => region.type === "conservar")] : [];
}

export function scrollOnPhaseChange(viewport, previous, next) {
  if (previous !== next) viewport.scrollTo(0, 0);
  return next;
}

export async function loadPhotoDesign(entity, scope, saving) {
  if (saving && saving.scope.visual_session_id === scope.visual_session_id && saving.scope.source_image_id === scope.source_image_id) {
    // The save reports its own error. Reload whatever was persisted if it failed.
    await saving.regionsReady.catch(() => undefined);
  }
  return entity.filter(scope, "order_index");
}

export async function updateDesignRegions(entity, scope, regions, workForRegion, clientEmail = "", loadedIds = []) {
  const known = await entity.filter(scope, "order_index");
  const matched = new Set();
  const ownedSnapshot = new Set(loadedIds);
  const saved = [];
  for (const [index, region] of regions.entries()) {
    const localKey = region.localKey || region.id;
    const previous = known.find((record) => record.id === region.id || record.editor_key === localKey);
    const work = workForRegion(region);
    const fields = {
      ...scope, client_email: clientEmail,
      editor_key: localKey, type: region.type, shape: region.shape,
      points: region.points, label: region.label || "", order_index: index,
      ...(region.elementId ? { element_id: region.elementId } : {}),
      ...(work ? { visual_work: designFields(work) } : {}),
    };
    const record = previous
      ? (await entity.update(previous.id, fields)) || previous
      : await entity.create(fields);
    if (!record?.id) throw new Error("No se pudo guardar una de las zonas.");
    matched.add(record.id);
    saved.push({ ...region, id: record.id, localKey });
  }
  for (const old of known) {
    if (ownedSnapshot.has(old.id) && !matched.has(old.id)) await entity.delete(old.id);
  }
  return saved;
}

export async function savePhotoDesign({ entity, scope, regions, workForRegion, clientEmail, loadedIds, uploadMask }) {
  const idsAtSave = [...loadedIds];
  const upload = await uploadMask();
  const saved = await updateDesignRegions(entity, scope, regions, workForRegion, clientEmail, idsAtSave);
  return { maskUri: upload.file_uri, regions: saved };
}

