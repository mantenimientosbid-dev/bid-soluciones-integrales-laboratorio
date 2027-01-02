import { regionSignature } from "./sync.js";

const OBJECT_PREFIX = "Elemento · ";
export const isPhotoObjectId = (id) => typeof id === "string"
  && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);

export const objectRegionLabel = (typology) => `${OBJECT_PREFIX}${typology}`;
export const objectTypologyFromRegion = (region) => {
  const label = region?.label || "";
  return label.startsWith(OBJECT_PREFIX) ? label.slice(OBJECT_PREFIX.length) : "";
};

export function isObjectRegion(region) {
  return region?.type === "construccion" && region.shape === "polygon"
    && !!objectTypologyFromRegion(region) && region.points?.length === 4
    && region.points.every((point) => Number.isFinite(point?.x) && Number.isFinite(point?.y));
}

export function photoObjectTarget(elements, photoObjectId, elementId, legacyRegionId) {
  if (!isPhotoObjectId(photoObjectId)) throw new Error("Identificador de objeto inválido.");
  const byObject = elements.find((element) => element.technical_meta?.photo_object_id === photoObjectId);
  const byLegacy = legacyRegionId && elements.find((element) => element.technical_meta?.photo_object_legacy_region_id === legacyRegionId);
  if (byLegacy && byObject && byObject.id !== byLegacy.id) {
    throw new Error("El identificador ya está vinculado a otro objeto.");
  }
  if (!elementId) return byObject || byLegacy || null;
  const byElement = elements.find((element) => element.id === elementId);
  if (!byElement) throw new Error("El elemento no pertenece a esta fotografía.");
  const storedId = byElement.technical_meta?.photo_object_id;
  if ((storedId && storedId !== photoObjectId && byLegacy?.id !== elementId)
    || (byObject && byObject.id !== elementId) || (byLegacy && byLegacy.id !== elementId)) {
    throw new Error("El identificador ya está vinculado a otro objeto.");
  }
  return byElement;
}

export function matchesLegacyPhotoObject(region, element) {
  return isObjectRegion(region) && objectTypologyFromRegion(region) === element?.typology_key
    && regionSignature(region) === regionSignature(element.geometry);
}

export function asPhotoMaskZone(region) {
  return {
    id: region.id, type: region.type, shape: region.shape,
    points: region.maskPoints || region.points,
    label: objectTypologyFromRegion(region),
  };
}

export function hasUnsavedPhotoGeometry(region) {
  return !!region.savedPoints && region.points.some((point, index) => (
    point.x !== region.savedPoints[index]?.x || point.y !== region.savedPoints[index]?.y
  ));
}

export function mergePhotoRegions(regions, elements) {
  const managed = elements.filter((element) => isPhotoObjectId(element.technical_meta?.photo_object_id));
  const unmanaged = elements.filter((element) => !element.is_deleted && !element.technical_meta?.photo_object_id);
  const consumed = new Set();
  const project = (element, anchor) => {
    if (element.is_deleted) return anchor ? [asPhotoMaskZone(anchor)] : [];
    const region = {
      ...(anchor ? { id: anchor.id, maskPoints: anchor.points } : {}),
      type: "construccion",
      shape: element.geometry?.shape,
      points: element.geometry?.points,
      savedPoints: element.geometry?.points,
      label: objectRegionLabel(element.typology_key || ""),
      objectLabel: element.label,
      elementId: element.id,
      photoObjectId: element.technical_meta.photo_object_id,
    };
    return isObjectRegion(region) ? [region] : [];
  };

  const merged = regions.flatMap((region, index) => {
    if (!isObjectRegion(region)) return [region];
    const draftId = isPhotoObjectId(region.photo_object_id) ? region.photo_object_id : "";
    const owner = managed.find((element) => (
      (draftId && element.technical_meta.photo_object_id === draftId)
      || (region.id && element.technical_meta.photo_object_legacy_region_id === region.id)
    ));
    if (owner) {
      if (consumed.has(owner.id)) return [];
      consumed.add(owner.id);
      return project(owner, region);
    }
    if (draftId) return [{ ...region, photoObjectId: draftId }];

    const matches = unmanaged.filter((element) => matchesLegacyPhotoObject(region, element));
    const indexed = matches.filter((element) => element.technical_meta?.region_index === index);
    const target = indexed.length === 1 ? indexed[0] : matches.length === 1 ? matches[0] : null;
    // Un único elemento sin índice tampoco debe enlazarse a dos marcas idénticas.
    const duplicate = target && indexed.length !== 1
      && regions.some((candidate, at) => at !== index && matchesLegacyPhotoObject(candidate, target));
    if (target && !duplicate) return [{
      ...region, elementId: target.id, objectLabel: target.label, savedPoints: target.geometry.points, maskPoints: region.points,
    }];

    const typology = objectTypologyFromRegion(region);
    const sameTypology = unmanaged.filter((element) => element.typology_key === typology);
    const indexedLegacy = sameTypology.length === 1 && sameTypology[0].technical_meta?.region_index === index
      && regions.filter((candidate) => objectTypologyFromRegion(candidate) === typology).length === 1
      ? sameTypology[0] : null;
    return indexedLegacy ? [{
      ...region, elementId: indexedLegacy.id, objectLabel: indexedLegacy.label,
      savedPoints: indexedLegacy.geometry?.points, maskPoints: region.points,
    }] : [region];
  });
  return [...merged, ...managed.filter((element) => !consumed.has(element.id)).flatMap((element) => project(element))];
}
