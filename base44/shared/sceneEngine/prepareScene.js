// BID Scene Engine — escritura de la preparación constructiva.
//
// Es el ÚNICO camino que crea escena, versión, elementos y relaciones a partir
// de una propuesta automática. Lo usan el flujo real (auto_prepare) y la
// preparación administrativa de prueba (prepare_test), para que ambos escriban
// exactamente lo mismo y no existan dos implementaciones que puedan divergir.
//
// No decide permisos: cada acción aplica sus guards antes de llamarla. Por eso
// no puede saltarse el guard `sistema_de_prueba` de auto_prepare.
//
// Idempotente: nunca duplica un elemento cuya clave automática ya exista.
// No genera imágenes ni consume cuota.

import { geometrySummary } from './geometry.js';
import { autoKey } from './autoScene.js';

export async function prepareSceneFromProposal({
  base44, sr, user, session, sourceImage, system, systemKey,
  regions, templates, proposal, scene, siblings, sync, systemPayload,
  // Helpers de escena que viven en la función que llama.
  ensureScene, bumpScene, recordVersion, elementPayload, sceneSummary,
}) {
  const targetScene = scene || await ensureScene(base44, user, session, sourceImage);
  const globalByKey = new Map(siblings.filter((e) => e.element_key && e.technical_meta?.region_index == null)
    .map((e) => [String(e.element_key), e.id]));
  const idByKey = new Map(siblings.filter((e) => e.element_key && e.technical_meta?.region_index != null)
    .map((e) => [autoKey(e.element_key, e.technical_meta.region_index), e.id]));
  const createdRows = [];
  let reused = 0;

  for (const item of proposal.proposals) {
    const key = autoKey(item.element_key, item.region_index);
    const already = siblings.find((e) => String(e?.technical_meta?.auto_key || '') === key);
    if (already) { reused += 1; continue; }

    const region = regions.intervention[item.region_index];
    if (!region) continue;

    const summary = geometrySummary({
      shape: region.shape,
      points: region.points,
      imageWidth: targetScene.image_width,
      imageHeight: targetScene.image_height,
      pixelsPerMeter: targetScene?.scale?.pixels_per_meter,
    });

    const payload = elementPayload({
      scene: targetScene,
      session,
      user,
      element: {
        element_type: item.element_type,
        element_key: item.element_key,
        label: item.label,
        system_key: systemKey,
        system_label: system?.name || '',
        geometry: { shape: region.shape, points: region.points },
        material: item.material,
        appears_stage: item.appears_stage,
        partial_stage: item.partial_stage,
        closes_stage: item.closes_stage,
        removed_stage: item.removed_stage,
        region_index: item.region_index,
        technical_meta: {
          auto_key: key,
          auto_created: true,
          system_version: Number(system?.version) || 0,
        },
      },
      summary,
    });

    const count = await sr.entities.BuildingElement
      .count({ visual_scene_id: targetScene.id, is_deleted: { $ne: true } })
      .catch(() => 0);
    const saved = await base44.entities.BuildingElement.create({
      ...payload,
      element_code: `EL-${String((Number(count) || 0) + 1).padStart(2, '0')}`,
      status: 'propuesto',
      version: 1,
      is_deleted: false,
    });
    createdRows.push({ saved, item });
    idByKey.set(autoKey(item.element_key, item.region_index), saved.id);
  }

  // Relaciones: solo en los elementos recién creados y solo hacia elementos que
  // existen en la escena. Nada se reescribe en los elementos manuales.
  for (const { saved, item } of createdRows) {
    const relations = (item.relations || [])
      .map((relation) => ({
        type: relation.type,
        target_id: idByKey.get(autoKey(relation.target_key, item.region_index)) || globalByKey.get(relation.target_key),
      }))
      .filter((relation) => relation.target_id && relation.target_id !== saved.id);
    if (!relations.length) continue;
    await base44.entities.BuildingElement.update(saved.id, { relations });
  }

  const updatedScene = createdRows.length
    ? await bumpScene(
      base44, sr, targetScene, user, 'escena_automatica',
      `Preparación automática: ${createdRows.length} elemento(s) desde ${system?.name || 'la zona marcada'}`,
    )
    : targetScene;

  if (createdRows.length) {
    await recordVersion(base44, user, {
      scene: updatedScene,
      changeType: 'elemento_agregado',
      reason: 'Escena preparada desde la fotografía y las regiones',
      elementsAffected: createdRows.map((row) => row.saved.id),
    });
  }

  return {
    prepared: true,
    scene: sceneSummary(updatedScene),
    system: systemPayload,
    stages_count: templates.length,
    created: createdRows.length,
    reused: reused + proposal.skipped.filter((item) => item.reason === 'existente').length,
    manual_kept: proposal.skipped.filter((item) => item.reason === 'manual').length,
    elements: createdRows.map((row) => ({
      id: row.saved.id,
      code: row.saved.element_code,
      label: row.saved.label,
      element_type: row.saved.element_type,
      appears_stage: row.saved.appears_stage,
    })),
    ambiguities: proposal.ambiguities,
    sync,
    note: createdRows.length
      ? 'Escena preparada. No se generó ninguna imagen ni se consumió cuota.'
      : 'La escena ya estaba preparada: no se duplicó nada.',
  };
}
