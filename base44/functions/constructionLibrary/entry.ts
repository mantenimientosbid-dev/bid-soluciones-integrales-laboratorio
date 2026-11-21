import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { loadAccessProfile, sanitizeMessage } from '../../shared/visualStudioAccess.js';
import { validateStageGraph, validateSystemElements } from '../../shared/sceneEngine/dependencies.js';
import { RELATION_TYPES } from '../../shared/sceneEngine/relations.js';

// BID Construction Engine — biblioteca de sistemas constructivos versionada.
//
// Acciones (escritura solo administradores):
//   list            → sistemas con sus versiones + biblioteca heredada.
//   detail          → sistema con sus etapas y elementos.
//   save_system     → crea o edita un BORRADOR (con etapas y elementos).
//   publish_system  → publica un borrador válido (inmutable desde ahí).
//   duplicate_system→ nueva versión borrador a partir de una versión existente.
//   archive_system  → archiva sin borrar.
//   validate_system → reporte de dependencias y reglas de estado.
//
// Una versión publicada nunca se modifica: los cambios crean otra versión. Las
// secuencias existentes guardan el id de la versión con la que se planearon.

const ELEMENT_TYPES = [
  'muro', 'perfil_metalico', 'panel_yeso', 'columna', 'viga', 'cubierta',
  'piso', 'recubrimiento', 'puerta', 'ventana', 'demolicion', 'otro',
];
const OPERATIONS = ['construct', 'finish', 'repair'];

function asList(rows) {
  if (Array.isArray(rows)) return rows;
  if (rows && Array.isArray(rows.items)) return rows.items;
  return [];
}

function slugKey(value, fallback = 'etapa') {
  const base = String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || fallback;
}

async function loadSystem(sr, systemId) {
  return await sr.entities.ConstructionSystem
    .get(systemId)
    .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
}

async function loadParts(sr, systemId) {
  const stageRows = await sr.entities.ConstructionStageTemplate
    .filter({ system_id: systemId }, { sort: 'stage_order', limit: 100 })
    .catch(() => []);
  const elementRows = await sr.entities.ConstructionSystemElement
    .filter({ system_id: systemId }, { sort: 'element_key', limit: 200 })
    .catch(() => []);
  return { stages: asList(stageRows), elements: asList(elementRows) };
}

function normalizeStageInput(stage, index) {
  return {
    stage_key: slugKey(stage?.stage_key || stage?.stage_name, `etapa_${index + 1}`),
    stage_name: String(stage?.stage_name || `Etapa ${index + 1}`).slice(0, 120),
    stage_description: String(stage?.stage_description || '').slice(0, 800),
    operation: OPERATIONS.includes(stage?.operation) ? stage.operation : 'construct',
    prompt_hint: String(stage?.prompt_hint || '').slice(0, 600),
    optional: !!stage?.optional,
    requires: Array.isArray(stage?.requires) ? stage.requires.filter(Boolean).slice(0, 20) : [],
    optional_requires: Array.isArray(stage?.optional_requires) ? stage.optional_requires.filter(Boolean).slice(0, 20) : [],
  };
}

function normalizeElementInput(element) {
  return {
    element_key: slugKey(element?.element_key || element?.label, 'elemento'),
    element_type: ELEMENT_TYPES.includes(element?.element_type) ? element.element_type : 'otro',
    label: String(element?.label || element?.element_key || 'Elemento').slice(0, 120),
    appears_stage_key: String(element?.appears_stage_key || '').slice(0, 60),
    partial_stage_key: String(element?.partial_stage_key || '').slice(0, 60),
    closes_stage_key: String(element?.closes_stage_key || '').slice(0, 60),
    removed_stage_key: String(element?.removed_stage_key || '').slice(0, 60),
    relations: Array.isArray(element?.relations)
      ? element.relations
        .filter((r) => r && RELATION_TYPES.includes(r.type) && r.target_key)
        .slice(0, 30)
        .map((r) => ({ type: r.type, target_key: String(r.target_key).slice(0, 60) }))
      : [],
    material_default: String(element?.material_default || '').slice(0, 120),
    notes: String(element?.notes || '').slice(0, 400),
  };
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = String(body?.action || 'list');
    const sr = base44.asServiceRole;
    const profile = await loadAccessProfile(base44, user);

    // ── list: cualquier miembro del equipo puede consultar la biblioteca ────
    if (action === 'list') {
      const rows = await sr.entities.ConstructionSystem
        .filter({}, { sort: '-created_date', limit: 200 })
        .catch(() => []);
      const systems = asList(rows);

      const legacyRows = await sr.entities.ConstructionStageTemplate
        .filter({ active: true }, { sort: 'stage_order', limit: 300 })
        .catch(() => []);
      const legacyMap = new Map();
      asList(legacyRows)
        .filter((t) => !t.system_id)
        .forEach((t) => {
          const key = t.system_key || 'sin_sistema';
          if (!legacyMap.has(key)) {
            legacyMap.set(key, { system_key: key, system_label: t.system_label || key, stages: 0 });
          }
          legacyMap.get(key).stages += 1;
        });

      // Relación entre la biblioteca heredada y las versiones nuevas: una
      // plantilla plana no se duplica ni se publica sola. Solo se informa si ya
      // existe una versión publicada con la misma clave de sistema.
      const publishedByKey = new Map(
        systems.filter((s) => s.status === 'publicado').map((s) => [s.system_key, s]),
      );

      return Response.json({
        systems: systems
          .sort((a, b) => String(a.family_key).localeCompare(String(b.family_key)) || Number(b.version) - Number(a.version)),
        legacy: [...legacyMap.values()].map((item) => {
          const versioned = publishedByKey.get(item.system_key);
          return {
            ...item,
            versioned_system: versioned
              ? { id: versioned.id, name: versioned.name, version: Number(versioned.version) || 1 }
              : null,
          };
        }),
        can_manage: profile.isAdmin,
      });
    }

    // ── detail ──────────────────────────────────────────────────────────────
    if (action === 'detail') {
      const system = await loadSystem(sr, body?.system_id || '');
      if (!system) return Response.json({ error: 'Sistema no encontrado' }, { status: 404 });
      const parts = await loadParts(sr, system.id);
      const validation = {
        stages: validateStageGraph(parts.stages),
        elements: validateSystemElements(parts.elements, parts.stages),
      };
      return Response.json({
        system,
        stages: parts.stages,
        elements: parts.elements,
        validation: {
          ok: validation.stages.ok && validation.elements.length === 0,
          stage_errors: validation.stages.errors,
          element_errors: validation.elements,
        },
        can_manage: profile.isAdmin,
      });
    }

    // ── de aquí en adelante solo administradores ────────────────────────────
    if (!profile.isAdmin) return Response.json({ error: 'Forbidden' }, { status: 403 });

    // ── save_system ─────────────────────────────────────────────────────────
    if (action === 'save_system') {
      const input = body?.system || {};
      const name = String(input?.name || '').trim();
      if (!name) return Response.json({ error: 'El sistema necesita un nombre' }, { status: 400 });

      const stageInputs = (Array.isArray(body?.stages) ? body.stages : []).map(normalizeStageInput);
      const elementInputs = (Array.isArray(body?.elements) ? body.elements : []).map(normalizeElementInput);

      let system = null;
      if (body?.system_id) {
        system = await loadSystem(sr, body.system_id);
        if (!system) return Response.json({ error: 'Sistema no encontrado' }, { status: 404 });
        if (system.status !== 'borrador') {
          return Response.json(
            { error: 'Esta versión ya está publicada y no se puede modificar. Duplícala para crear una revisión.' },
            { status: 409 },
          );
        }

        // Control optimista: quien edita declara la revisión que vio. Si otro
        // administrador ya guardó, se devuelve el conflicto con el estado actual
        // para revisar diferencias, en lugar de sobrescribir en silencio.
        const currentRevision = Number(system.edit_revision) || 0;
        const hasExpectation = body?.expected_revision !== undefined && body?.expected_revision !== null;
        if (hasExpectation && Number(body.expected_revision) !== currentRevision) {
          return Response.json(
            {
              error: 'Otro administrador guardó este borrador. Revisa las diferencias antes de volver a guardar.',
              code: 'conflicto_revision',
              conflict: {
                expected_revision: Number(body.expected_revision),
                current_revision: currentRevision,
                last_edit_by_name: system.last_edit_by_name || '',
                last_edit_at: system.last_edit_at || '',
                current: {
                  name: system.name,
                  stages_count: Number(system.stages_count) || 0,
                  elements_count: Number(system.elements_count) || 0,
                },
                incoming: {
                  name,
                  stages_count: stageInputs.length,
                  elements_count: elementInputs.length,
                },
              },
            },
            { status: 409 },
          );
        }
      }

      const familyKey = String(input?.family_key || system?.family_key || input?.system_key || slugKey(name, 'sistema')).slice(0, 80);
      const systemKey = String(input?.system_key || system?.system_key || familyKey).slice(0, 80);

      if (!system) {
        const familyRows = await sr.entities.ConstructionSystem
          .filter({ family_key: familyKey }, { sort: '-created_date', limit: 50 })
          .catch(() => []);
        const family = asList(familyRows);
        const nextVersion = family.reduce((max, item) => Math.max(max, Number(item.version) || 0), 0) + 1;
        const latest = family[0] || null;

        system = await sr.entities.ConstructionSystem.create({
          family_key: familyKey,
          system_key: systemKey,
          name,
          description: String(input?.description || '').slice(0, 800),
          version: nextVersion,
          status: 'borrador',
          based_on_id: latest?.id || '',
          stages_count: 0,
          elements_count: 0,
          created_by_name: user.full_name || user.email || '',
          notes: String(input?.notes || '').slice(0, 600),
        });
      } else {
        // Reclamo de la revisión antes de tocar las etapas. La actualización de
        // la plataforma NO es condicional-atómica: entre este reclamo y la
        // escritura de etapas existe una ventana mínima. Se reduce con una
        // verificación inmediata posterior y con la revisión esperada del
        // cliente; la protección definitiva sigue siendo que una versión
        // publicada es inmutable. Riesgo documentado: dos guardados simultáneos
        // pueden dejar las etapas del último en ganar el reclamo.
        const claimedRevision = (Number(system.edit_revision) || 0) + 1;
        await sr.entities.ConstructionSystem.update(system.id, {
          name,
          description: String(input?.description || '').slice(0, 800),
          notes: String(input?.notes || '').slice(0, 600),
          edit_revision: claimedRevision,
          last_edit_by_name: user.full_name || user.email || '',
          last_edit_at: new Date().toISOString(),
        });

        const verified = await loadSystem(sr, system.id);
        if ((Number(verified?.edit_revision) || 0) !== claimedRevision) {
          return Response.json(
            {
              error: 'Otro administrador guardó este borrador al mismo tiempo. No se modificaron las etapas: recarga y revisa las diferencias.',
              code: 'conflicto_revision',
              conflict: {
                expected_revision: Number(body?.expected_revision) || 0,
                current_revision: Number(verified?.edit_revision) || 0,
                last_edit_by_name: verified?.last_edit_by_name || '',
                last_edit_at: verified?.last_edit_at || '',
                current: {
                  name: verified?.name || '',
                  stages_count: Number(verified?.stages_count) || 0,
                  elements_count: Number(verified?.elements_count) || 0,
                },
                incoming: { name, stages_count: stageInputs.length, elements_count: elementInputs.length },
              },
            },
            { status: 409 },
          );
        }
        system = verified;
      }

      // Reemplazo completo del borrador: borrador es editable por definición.
      await sr.entities.ConstructionStageTemplate.deleteMany({ system_id: system.id });
      await sr.entities.ConstructionSystemElement.deleteMany({ system_id: system.id });

      const stages = [];
      for (let index = 0; index < stageInputs.length; index += 1) {
        const stage = stageInputs[index];
        const created = await sr.entities.ConstructionStageTemplate.create({
          system_id: system.id,
          system_version: Number(system.version) || 1,
          stage_key: stage.stage_key,
          stage_name: stage.stage_name,
          stage_description: stage.stage_description,
          stage_order: index + 1,
          operation: stage.operation,
          prompt_hint: stage.prompt_hint,
          optional: stage.optional,
          requires: stage.requires,
          optional_requires: stage.optional_requires,
          system_key: system.system_key,
          system_label: system.name,
          active: true,
        });
        stages.push(created);
      }

      const elements = [];
      for (const element of elementInputs) {
        const created = await sr.entities.ConstructionSystemElement.create({
          system_id: system.id,
          family_key: system.family_key,
          system_version: Number(system.version) || 1,
          element_key: element.element_key,
          element_type: element.element_type,
          label: element.label,
          appears_stage_key: element.appears_stage_key,
          partial_stage_key: element.partial_stage_key,
          closes_stage_key: element.closes_stage_key,
          removed_stage_key: element.removed_stage_key,
          relations: element.relations,
          material_default: element.material_default,
          notes: element.notes,
        });
        elements.push(created);
      }

      const graph = validateStageGraph(stages);
      const elementErrors = validateSystemElements(elements, stages);

      const updated = await sr.entities.ConstructionSystem.update(system.id, {
        stages_count: stages.length,
        elements_count: elements.length,
      });

      return Response.json({
        system: updated,
        stages,
        elements,
        validation: {
          ok: graph.ok && elementErrors.length === 0,
          stage_errors: graph.errors,
          element_errors: elementErrors,
        },
      });
    }

    // ── validate_system ─────────────────────────────────────────────────────
    if (action === 'validate_system') {
      const system = await loadSystem(sr, body?.system_id || '');
      if (!system) return Response.json({ error: 'Sistema no encontrado' }, { status: 404 });
      const parts = await loadParts(sr, system.id);
      const graph = validateStageGraph(parts.stages);
      const elementErrors = validateSystemElements(parts.elements, parts.stages);
      return Response.json({
        system_id: system.id,
        ok: graph.ok && elementErrors.length === 0,
        stage_errors: graph.errors,
        element_errors: elementErrors,
      });
    }

    // ── publish_system ──────────────────────────────────────────────────────
    if (action === 'publish_system') {
      const system = await loadSystem(sr, body?.system_id || '');
      if (!system) return Response.json({ error: 'Sistema no encontrado' }, { status: 404 });
      if (system.status === 'publicado') {
        return Response.json({ error: 'Esta versión ya está publicada' }, { status: 409 });
      }
      if (system.status === 'archivado') {
        return Response.json({ error: 'Un sistema archivado no se publica: duplícalo' }, { status: 409 });
      }

      const parts = await loadParts(sr, system.id);
      const graph = validateStageGraph(parts.stages);
      const elementErrors = validateSystemElements(parts.elements, parts.stages);
      if (!graph.ok || elementErrors.length) {
        return Response.json(
          {
            error: 'No se puede publicar: revisa las dependencias y las reglas de estado',
            validation: { stage_errors: graph.errors, element_errors: elementErrors },
          },
          { status: 400 },
        );
      }
      if (!parts.stages.length) {
        return Response.json({ error: 'El sistema necesita al menos una etapa' }, { status: 400 });
      }

      // La versión anterior de la familia deja de estar vigente (no se borra).
      const familyRows = await sr.entities.ConstructionSystem
        .filter({ family_key: system.family_key, status: 'publicado' }, { limit: 50 })
        .catch(() => []);
      for (const previous of asList(familyRows)) {
        if (previous.id === system.id) continue;
        await sr.entities.ConstructionSystem.update(previous.id, {
          status: 'archivado',
          notes: `Reemplazado por la versión ${system.version} el ${new Date().toISOString().slice(0, 10)}.`,
        });
      }

      const published = await sr.entities.ConstructionSystem.update(system.id, {
        status: 'publicado',
        published_at: new Date().toISOString(),
        published_by_name: user.full_name || user.email || '',
      });

      return Response.json({ system: published });
    }

    // ── duplicate_system ────────────────────────────────────────────────────
    if (action === 'duplicate_system') {
      const source = await loadSystem(sr, body?.system_id || '');
      if (!source) return Response.json({ error: 'Sistema no encontrado' }, { status: 404 });

      const familyRows = await sr.entities.ConstructionSystem
        .filter({ family_key: source.family_key }, { limit: 50 })
        .catch(() => []);
      const family = asList(familyRows);
      const nextVersion = family.reduce((max, item) => Math.max(max, Number(item.version) || 0), 0) + 1;

      const draft = await sr.entities.ConstructionSystem.create({
        family_key: source.family_key,
        system_key: source.system_key,
        name: source.name,
        description: source.description || '',
        version: nextVersion,
        status: 'borrador',
        based_on_id: source.id,
        stages_count: 0,
        elements_count: 0,
        created_by_name: user.full_name || user.email || '',
        notes: `Copia de la versión ${source.version}.`,
      });

      const parts = await loadParts(sr, source.id);
      for (const stage of parts.stages) {
        await sr.entities.ConstructionStageTemplate.create({
          system_id: draft.id,
          system_version: nextVersion,
          stage_key: stage.stage_key || '',
          stage_name: stage.stage_name,
          stage_description: stage.stage_description || '',
          stage_order: Number(stage.stage_order) || 1,
          operation: OPERATIONS.includes(stage.operation) ? stage.operation : 'construct',
          prompt_hint: stage.prompt_hint || '',
          optional: !!stage.optional,
          requires: stage.requires || [],
          optional_requires: stage.optional_requires || [],
          system_key: draft.system_key,
          system_label: draft.name,
          active: true,
        });
      }
      for (const element of parts.elements) {
        await sr.entities.ConstructionSystemElement.create({
          system_id: draft.id,
          family_key: draft.family_key,
          system_version: nextVersion,
          element_key: element.element_key,
          element_type: element.element_type,
          label: element.label,
          appears_stage_key: element.appears_stage_key || '',
          partial_stage_key: element.partial_stage_key || '',
          closes_stage_key: element.closes_stage_key || '',
          removed_stage_key: element.removed_stage_key || '',
          relations: element.relations || [],
          material_default: element.material_default || '',
          notes: element.notes || '',
        });
      }

      const updated = await sr.entities.ConstructionSystem.update(draft.id, {
        stages_count: parts.stages.length,
        elements_count: parts.elements.length,
      });

      return Response.json({ system: updated });
    }

    // ── archive_system ──────────────────────────────────────────────────────
    if (action === 'archive_system') {
      const system = await loadSystem(sr, body?.system_id || '');
      if (!system) return Response.json({ error: 'Sistema no encontrado' }, { status: 404 });
      const archived = await sr.entities.ConstructionSystem.update(system.id, {
        status: 'archivado',
        notes: String(body?.reason || system.notes || 'Archivado desde la biblioteca.').slice(0, 600),
      });
      return Response.json({ system: archived });
    }

    return Response.json({ error: 'Acción no reconocida' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: sanitizeMessage(error?.message || error, 400) }, { status: 500 });
  }
}