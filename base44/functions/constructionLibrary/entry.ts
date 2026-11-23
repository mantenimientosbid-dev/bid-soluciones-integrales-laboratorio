import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { loadAccessProfile, sanitizeMessage } from '../../shared/visualStudioAccess.js';
import { validateStageGraph, validateSystemElements } from '../../shared/sceneEngine/dependencies.js';
import { RELATION_TYPES } from '../../shared/sceneEngine/relations.js';
import {
  COMPONENT_KINDS,
  SOURCE_STATUS,
  VERIFICATION_STATUS,
  unitError,
  validateSourceInput,
  validateRuleInput,
  componentGraphErrors,
  measurementErrors,
  publishBlockers,
} from '../../shared/constructionCore.js';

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
  'muro', 'perfil_metalico', 'panel_yeso', 'panel_cementicio', 'columna', 'viga', 'cubierta',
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
    component_key: String(element?.component_key || '').slice(0, 80),
    unit: String(element?.unit || '').slice(0, 20),
    dimension_template: element?.dimension_template && typeof element.dimension_template === 'object'
      ? {
        width_m: Number(element.dimension_template.width_m) || null,
        height_m: Number(element.dimension_template.height_m) || null,
        thickness_m: Number(element.dimension_template.thickness_m) || null,
      }
      : {},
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
      const allSystems = asList(rows);
      // Un sistema de prueba (is_test) nunca entra a la selección operativa:
      // solo se devuelve aparte, y solo a quien administra la biblioteca.
      const includeTest = body?.include_test === true && profile.isAdmin;
      const systems = includeTest ? allSystems : allSystems.filter((s) => s.is_test !== true);
      const testSystems = includeTest ? [] : allSystems.filter((s) => s.is_test === true);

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
        test_systems: testSystems.map((s) => ({
          id: s.id,
          name: s.name,
          system_key: s.system_key,
          version: Number(s.version) || 1,
          status: s.status,
          stages_count: Number(s.stages_count) || 0,
          elements_count: Number(s.elements_count) || 0,
        })),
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

    // ── configurator_catalog: sistemas y componentes de una tipología ────────
    //
    // Lectura para el configurador constructivo. La compatibilidad se DECLARA,
    // no se adivina: relación explícita por `typology_key` del sistema o por la
    // familia sugerida de la tipología. Un sistema sin relación declarada no se
    // ofrece como compatible: se devuelve aparte como «no determinada».
    // Los fixtures `is_test` nunca entran a la selección operativa.
    if (action === 'configurator_catalog') {
      const typologyKey = String(body?.typology_key || '').trim().slice(0, 60);
      if (!typologyKey) return Response.json({ error: 'Falta la tipología' }, { status: 400 });
      const useScope = String(body?.use_scope || '').trim();

      const typologyRows = await sr.entities.ConstructionTypology
        .filter({ key: typologyKey }, { limit: 1 })
        .catch(() => []);
      const typology = asList(typologyRows)[0] || null;
      if (!typology || typology.active === false) {
        return Response.json({ error: 'La tipología no está disponible' }, { status: 400 });
      }

      const allRows = asList(await sr.entities.ConstructionSystem
        .filter({}, { sort: '-created_date', limit: 200 })
        .catch(() => []));
      const operational = allRows.filter((s) => s.is_test !== true);
      const excludedTest = allRows.length - operational.length;
      const live = operational.filter((s) => s.status === 'publicado' || s.status === 'borrador');

      const family = String(typology.default_system_family || '');
      const relationOf = (system) => {
        if (String(system.typology_key || '') === typologyKey) return 'tipologia';
        if (family && String(system.family_key || '') === family) return 'familia_sugerida';
        return '';
      };

      // Ámbito de uso: solo se descarta cuando el sistema lo declara y no
      // coincide. Un sistema sin ámbito declarado no se excluye por eso.
      const SCOPE_OK = {
        interior: ['interior', 'ambos'],
        exterior: ['exterior', 'ambos'],
        humedo: ['humedo', 'ambos'],
      };
      const scopeOk = (system) => {
        if (!useScope || !SCOPE_OK[useScope]) return true;
        const scope = String(system.use_scope || '');
        if (!scope) return true;
        return SCOPE_OK[useScope].includes(scope);
      };

      const shape = (system, relation) => ({
        id: system.id,
        key: system.system_key || '',
        name: system.name || '',
        family_key: system.family_key || '',
        version: Number(system.version) || 1,
        status: system.status,
        use_scope: system.use_scope || '',
        stages_count: Number(system.stages_count) || 0,
        elements_count: Number(system.elements_count) || 0,
        relation,
      });

      const related = live.filter((s) => relationOf(s) && scopeOk(s));
      const compatible = {
        published: related.filter((s) => s.status === 'publicado').map((s) => shape(s, relationOf(s))),
        draft: related.filter((s) => s.status === 'borrador').map((s) => shape(s, relationOf(s))),
      };
      const undetermined = live
        .filter((s) => !relationOf(s) && scopeOk(s))
        .map((s) => shape(s, ''));
      const outOfScope = live
        .filter((s) => relationOf(s) && !scopeOk(s))
        .map((s) => shape(s, relationOf(s)));

      // Componentes por sistema: solo la relación explícita que declara
      // ConstructionSystemElement.component_key.
      const systemIds = [...compatible.published, ...compatible.draft].map((s) => s.id);
      const componentsBySystem = {};
      if (systemIds.length) {
        const linkRows = asList(await sr.entities.ConstructionSystemElement
          .filter({ system_id: { $in: systemIds } }, { limit: 300 })
          .catch(() => []));
        const componentKeys = [...new Set(
          linkRows.map((link) => String(link.component_key || '')).filter(Boolean),
        )];
        const componentRows = componentKeys.length
          ? asList(await sr.entities.ConstructionComponent
            .filter({ key: { $in: componentKeys } }, { limit: 100 })
            .catch(() => []))
          : [];
        const byKey = new Map(componentRows.map((c) => [c.key, c]));

        systemIds.forEach((id) => {
          componentsBySystem[id] = linkRows
            .filter((link) => link.system_id === id)
            .map((link) => {
              const component = byKey.get(link.component_key);
              if (!component || component.active === false) return null;
              return {
                component_key: component.key,
                label: component.label || component.key,
                component_kind: component.component_kind || 'otro',
                unit: component.unit || '',
                layer_order: Number(component.layer_order) || 0,
                element_key: link.element_key || '',
                element_type: link.element_type || '',
                // La biblioteca no declara obligatoriedad: no se inventa.
                required: null,
              };
            })
            .filter(Boolean);
        });
      }

      const hasCompatible = compatible.published.length + compatible.draft.length > 0;

      return Response.json({
        typology: {
          key: typology.key,
          label: typology.label,
          applies_to: typology.applies_to || 'ambos',
          default_system_family: family,
        },
        use_scope: useScope,
        compatible,
        undetermined,
        out_of_scope: outOfScope,
        excluded_test: excludedTest,
        components_by_system: componentsBySystem,
        has_compatible: hasCompatible,
        note: hasCompatible
          ? ''
          : 'No hay sistema compatible declarado para esta tipología. El diseño se puede guardar como borrador conceptual sin validación constructiva.',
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
          typology_key: String(input?.typology_key || '').slice(0, 80),
          use_scope: ['interior', 'exterior', 'humedo', 'ambos'].includes(input?.use_scope) ? input.use_scope : '',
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
          typology_key: String(input?.typology_key || system.typology_key || '').slice(0, 80),
          use_scope: ['interior', 'exterior', 'humedo', 'ambos'].includes(input?.use_scope)
            ? input.use_scope
            : (system.use_scope || ''),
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
          component_key: element.component_key,
          unit: element.unit,
          dimension_template: element.dimension_template,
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

      // Puerta técnica: un sistema con requisitos obligatorios sin verificar no
      // se publica. Una regla verificada solo acredita respaldo documental; no
      // declara cumplimiento normativo del proyecto.
      const [ruleRows, sourceRows] = await Promise.all([
        sr.entities.ConstructionRule.list({ limit: 500 }).catch(() => []),
        sr.entities.TechnicalSource.list({ limit: 500 }).catch(() => []),
      ]);
      const blockers = publishBlockers({
        system,
        rules: asList(ruleRows),
        sources: asList(sourceRows),
      });
      if (blockers.length) {
        return Response.json(
          {
            error: 'No se puede publicar: hay requisitos obligatorios sin verificar',
            code: 'requisitos_sin_verificar',
            blockers,
          },
          { status: 409 },
        );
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
        typology_key: source.typology_key || '',
        use_scope: source.use_scope || '',
        source_ids: Array.isArray(source.source_ids) ? source.source_ids : [],
        // La revisión técnica no se hereda: una versión nueva debe validarse.
        technical_status: 'sin_revision',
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
          component_key: element.component_key || '',
          unit: element.unit || '',
          dimension_template: element.dimension_template || {},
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

    // ── Núcleo constructivo: fuentes, reglas y componentes ──────────────────
    const audit = async ({ entity, entity_id, audit_action, field, old_value, new_value, description }) => {
      await sr.entities.OpAuditLog.create({
        entity,
        entity_id,
        action: audit_action,
        field: field || '',
        old_value: old_value === undefined || old_value === null ? '' : String(old_value).slice(0, 900),
        new_value: new_value === undefined || new_value === null ? '' : String(new_value).slice(0, 900),
        actor: user.full_name || user.email || '',
        timestamp: new Date().toISOString(),
        description: String(description || '').slice(0, 900),
      }).catch(() => {});
    };

    // ── classify_system: cambia solo la clasificación is_test (Test) ────────
    //
    // No toca versión, estado, fechas de publicación ni la definición. Es
    // idempotente: si el valor ya es el pedido no escribe nada. Queda auditado
    // con actor, fecha, motivo y valores anterior y nuevo.
    // El bloqueo de administrador de arriba ya cubre esta acción.
    if (action === 'classify_system') {
      const dataEnv = String(req.headers.get('X-Data-Env') || '').toLowerCase();
      const environment = dataEnv === 'dev'
        ? { code: 'test', label: 'TEST', verified: true }
        : dataEnv === 'prod'
          ? { code: 'production', label: 'PRODUCCIÓN', verified: true }
          : { code: 'unknown', label: 'Entorno no verificado', verified: false };

      if (environment.code !== 'test') {
        return Response.json(
          {
            error: 'La clasificación de fixtures solo se permite en Test.',
            code: 'clasificacion_solo_test',
            environment,
          },
          { status: 403 },
        );
      }

      const systemId = String(body?.system_id || '');
      const reason = String(body?.reason || '').trim();
      const requested = body?.is_test;

      if (!systemId) {
        return Response.json({ error: 'Falta el sistema', code: 'sistema_requerido' }, { status: 400 });
      }
      if (typeof requested !== 'boolean') {
        return Response.json(
          { error: 'Indica is_test como verdadero o falso', code: 'is_test_requerido' },
          { status: 400 },
        );
      }
      if (reason.length < 5) {
        return Response.json(
          { error: 'El motivo es obligatorio (mínimo 5 caracteres)', code: 'motivo_requerido' },
          { status: 400 },
        );
      }

      const system = await loadSystem(sr, systemId);
      if (!system) return Response.json({ error: 'Sistema no encontrado' }, { status: 404 });

      const previous = system.is_test === true;
      if (previous === requested) {
        return Response.json({
          system: {
            id: system.id,
            system_key: system.system_key,
            version: system.version,
            status: system.status,
            is_test: previous,
          },
          unchanged: true,
          environment,
          note: 'Ya tenía esa clasificación: no se escribió nada.',
        });
      }

      // Solo la clasificación.
      const updated = await sr.entities.ConstructionSystem.update(system.id, { is_test: requested });

      await audit({
        entity: 'ConstructionSystem',
        entity_id: system.id,
        audit_action: 'status_change',
        field: 'is_test',
        old_value: previous,
        new_value: requested,
        description: `${system.system_key} v${system.version} · ${reason}`,
      });

      return Response.json({
        system: {
          id: updated.id,
          system_key: updated.system_key,
          version: updated.version,
          status: updated.status,
          is_test: updated.is_test === true,
        },
        unchanged: false,
        environment,
      });
    }

    if (action === 'core_status') {
      const [ruleRows, sourceRows, componentRows] = await Promise.all([
        sr.entities.ConstructionRule.list({ limit: 500 }).catch(() => []),
        sr.entities.TechnicalSource.list({ limit: 500 }).catch(() => []),
        sr.entities.ConstructionComponent.list({ limit: 500 }).catch(() => []),
      ]);
      const rules = asList(ruleRows);
      const sources = asList(sourceRows);
      const components = asList(componentRows);
      const system = body?.system_id ? await loadSystem(sr, body.system_id) : null;
      return Response.json({
        counts: { rules: rules.length, sources: sources.length, components: components.length },
        component_errors: componentGraphErrors(components),
        blockers: system ? publishBlockers({ system, rules, sources }) : [],
      });
    }

    if (action === 'save_source') {
      const input = body?.source || {};
      const errors = validateSourceInput(input);
      if (errors.length) return Response.json({ error: errors[0], errors }, { status: 400 });

      const payload = {
        jurisdiction: String(input.jurisdiction || '').slice(0, 120),
        source_kind: input.source_kind,
        authority: String(input.authority || '').slice(0, 200),
        document_title: String(input.document_title || '').slice(0, 240),
        document_id: String(input.document_id || '').slice(0, 140),
        version: String(input.version || '').slice(0, 60),
        effective_from: input.effective_from || null,
        effective_to: input.effective_to || null,
        scope: String(input.scope || '').slice(0, 800),
        applicability: input.applicability && typeof input.applicability === 'object' ? input.applicability : {},
        file_uri: String(input.file_uri || ''),
        review_date: input.review_date || null,
        reviewed_by: String(input.reviewed_by || '').slice(0, 200),
        status: SOURCE_STATUS.includes(String(input.status)) ? input.status : 'en_revision',
        notes: String(input.notes || '').slice(0, 600),
      };

      let saved;
      if (body?.source_id) {
        const existing = await sr.entities.TechnicalSource.get(body.source_id).catch(() => null);
        if (!existing) return Response.json({ error: 'Fuente no encontrada' }, { status: 404 });
        saved = await sr.entities.TechnicalSource.update(body.source_id, payload);
        await audit({ entity: 'TechnicalSource', entity_id: saved.id, audit_action: 'update', description: `Fuente actualizada: ${payload.document_title}` });
      } else {
        saved = await sr.entities.TechnicalSource.create(payload);
        await audit({ entity: 'TechnicalSource', entity_id: saved.id, audit_action: 'create', description: `Fuente creada: ${payload.document_title}` });
      }
      return Response.json({ source: saved });
    }

    if (action === 'save_rule') {
      const input = body?.rule || {};
      let existing = null;
      if (body?.rule_id) {
        existing = await sr.entities.ConstructionRule.get(body.rule_id).catch(() => null);
        if (!existing) return Response.json({ error: 'Regla no encontrada' }, { status: 404 });
        if (existing.system_id) {
          const owner = await loadSystem(sr, existing.system_id);
          if (owner && owner.status === 'publicado') {
            return Response.json(
              { error: 'Esta regla pertenece a una versión publicada. Duplica el sistema para cambiarla.', code: 'version_publicada' },
              { status: 409 },
            );
          }
        }
      }

      const systemId = String(input.system_id || existing?.system_id || '').slice(0, 80);
      let familyKey = String(input.family_key || existing?.family_key || '').slice(0, 80);
      if (systemId && !familyKey) {
        const owner = await loadSystem(sr, systemId);
        if (!owner) return Response.json({ error: 'Sistema no encontrado' }, { status: 404 });
        if (owner.status === 'publicado') {
          return Response.json(
            { error: 'No se agregan reglas a una versión publicada. Duplica el sistema.', code: 'version_publicada' },
            { status: 409 },
          );
        }
        familyKey = owner.family_key;
      }

      const payload = {
        rule_key: String(input.rule_key || existing?.rule_key || '').slice(0, 100),
        label: String(input.label || existing?.label || '').slice(0, 200),
        source_id: String(input.source_id || '').slice(0, 80),
        system_id: systemId,
        family_key: familyKey,
        target_kind: String(input.target_kind || existing?.target_kind || 'sistema'),
        target_key: String(input.target_key || existing?.target_key || '').slice(0, 100),
        parameter: String(input.parameter || '').slice(0, 140),
        value_text: String(input.value_text || '').slice(0, 200),
        value_number: input.value_number !== '' && Number.isFinite(Number(input.value_number)) ? Number(input.value_number) : null,
        unit: String(input.unit || '').slice(0, 20),
        condition: String(input.condition || '').slice(0, 600),
        scope: String(input.scope || '').slice(0, 600),
        mandatory: !!input.mandatory,
        // Toda edición reinicia la verificación: si el valor cambió, debe volver
        // a acreditarse con evidencia.
        verification_status: 'sin_verificar',
        verified_by: '',
        verified_at: null,
        evidence: '',
        notes: String(input.notes || '').slice(0, 600),
      };

      if (!payload.rule_key) return Response.json({ error: 'La regla necesita una clave' }, { status: 400 });
      const errors = validateRuleInput({ ...payload, verification_status: 'sin_verificar' });
      if (errors.length) return Response.json({ error: errors[0], errors }, { status: 400 });

      const saved = existing
        ? await sr.entities.ConstructionRule.update(existing.id, payload)
        : await sr.entities.ConstructionRule.create(payload);
      await audit({
        entity: 'ConstructionRule',
        entity_id: saved.id,
        audit_action: existing ? 'update' : 'create',
        description: `Regla ${payload.rule_key}: ${payload.label}`,
      });
      return Response.json({ rule: saved });
    }

    if (action === 'verify_rule') {
      const rule = await sr.entities.ConstructionRule.get(body?.rule_id || '').catch(() => null);
      if (!rule) return Response.json({ error: 'Regla no encontrada' }, { status: 404 });
      if (rule.system_id) {
        const owner = await loadSystem(sr, rule.system_id);
        if (owner && owner.status === 'publicado') {
          return Response.json(
            { error: 'No se verifica una regla de una versión publicada. Duplica el sistema.', code: 'version_publicada' },
            { status: 409 },
          );
        }
      }

      const source = await sr.entities.TechnicalSource.get(rule.source_id || '').catch(() => null);
      if (!source) {
        return Response.json(
          { error: 'La regla necesita una fuente documental registrada antes de verificarse' },
          { status: 400 },
        );
      }

      const patch = {
        verification_status: 'verificada',
        evidence: String(body?.evidence || '').slice(0, 400),
        scope: String(body?.scope || '').slice(0, 600),
        verified_by: user.full_name || user.email || '',
        verified_at: new Date().toISOString(),
      };
      const errors = validateRuleInput({ ...rule, ...patch }, source);
      if (errors.length) return Response.json({ error: errors[0], errors }, { status: 400 });

      const saved = await sr.entities.ConstructionRule.update(rule.id, patch);
      await audit({
        entity: 'ConstructionRule',
        entity_id: rule.id,
        audit_action: 'status_change',
        field: 'verification_status',
        old_value: rule.verification_status,
        new_value: 'verificada',
        description: `Regla verificada: ${rule.label}`,
      });
      return Response.json({ rule: saved });
    }

    if (action === 'save_component') {
      const input = body?.component || {};
      const key = String(input.key || '').slice(0, 100);
      if (!key) return Response.json({ error: 'El componente necesita una clave' }, { status: 400 });
      if (!COMPONENT_KINDS.includes(String(input.component_kind))) {
        return Response.json({ error: 'Tipo de componente no válido' }, { status: 400 });
      }
      if (input.unit) {
        const unitIssue = unitError(input.unit);
        if (unitIssue) return Response.json({ error: unitIssue }, { status: 400 });
      }

      const existingRows = await sr.entities.ConstructionComponent.list({ limit: 500 }).catch(() => []);
      const others = asList(existingRows).filter((c) => c.id !== body?.component_id && c.key !== key);
      const candidate = {
        key,
        component_kind: input.component_kind,
        unit: String(input.unit || '').slice(0, 20),
        children: Array.isArray(input.children)
          ? input.children.slice(0, 40).map((child) => ({
            component_key: String(child?.component_key || '').slice(0, 100),
            quantity: Number(child?.quantity) || 0,
            unit: String(child?.unit || '').slice(0, 20),
          }))
          : [],
      };

      // El ensamble se valida contra la biblioteca completa: claves únicas,
      // hijos existentes y ningún ciclo, incluso a través de otros ensambles.
      const graphErrors = componentGraphErrors([...others, candidate]);
      if (graphErrors.length) return Response.json({ error: graphErrors[0], errors: graphErrors }, { status: 400 });

      const payload = {
        key,
        label: String(input.label || key).slice(0, 200),
        component_kind: candidate.component_kind,
        unit: candidate.unit,
        material_ref: String(input.material_ref || '').slice(0, 80),
        typology_keys: Array.isArray(input.typology_keys) ? input.typology_keys.filter(Boolean).slice(0, 20) : [],
        spec_parameters: Array.isArray(input.spec_parameters)
          ? input.spec_parameters.slice(0, 60).map((param) => ({
            parameter: String(param?.parameter || '').slice(0, 140),
            value_text: String(param?.value_text || '').slice(0, 200),
            value_number: param?.value_number !== '' && Number.isFinite(Number(param?.value_number)) ? Number(param.value_number) : null,
            unit: String(param?.unit || '').slice(0, 20),
            source_id: String(param?.source_id || '').slice(0, 80),
            verification_status: VERIFICATION_STATUS.includes(String(param?.verification_status))
              ? param.verification_status
              : 'sin_verificar',
          }))
          : [],
        children: candidate.children,
        layer_order: Number(input.layer_order) || 0,
        active: input.active !== false,
        notes: String(input.notes || '').slice(0, 600),
      };

      let saved;
      if (body?.component_id) {
        const existing = await sr.entities.ConstructionComponent.get(body.component_id).catch(() => null);
        if (!existing) return Response.json({ error: 'Componente no encontrado' }, { status: 404 });
        saved = await sr.entities.ConstructionComponent.update(body.component_id, {
          ...payload,
          version: (Number(existing.version) || 1) + 1,
        });
        await audit({ entity: 'ConstructionComponent', entity_id: saved.id, audit_action: 'update', description: `Componente actualizado: ${payload.key}` });
      } else {
        saved = await sr.entities.ConstructionComponent.create({ ...payload, version: 1 });
        await audit({ entity: 'ConstructionComponent', entity_id: saved.id, audit_action: 'create', description: `Componente creado: ${payload.key}` });
      }
      return Response.json({ component: saved });
    }

    if (action === 'validate_measurements') {
      const errors = measurementErrors(body?.measurements || []);
      return Response.json({ ok: errors.length === 0, errors });
    }

    // ── Autocomprobación del núcleo (solo lectura, sin base de datos) ───────
    // Ejecuta los validadores reales contra casos conocidos. No escribe nada:
    // sirve para acreditar las reglas del núcleo sin depender de datos.
    if (action === 'core_selfcheck') {
      const results = [];
      const check = (name, errors, expectedFragment) => {
        const hit = (errors || []).some((e) => String(e).includes(expectedFragment));
        results.push({ name, ok: hit, errors: errors || [] });
      };

      check('ensamblaje circular', componentGraphErrors([
        { key: 'a', children: [{ component_key: 'b', quantity: 1 }] },
        { key: 'b', children: [{ component_key: 'a', quantity: 1 }] },
      ]), 'circular');

      check('clave duplicada', componentGraphErrors([
        { key: 'a', children: [] },
        { key: 'a', children: [] },
      ]), 'repetida');

      check('hijo inexistente', componentGraphErrors([
        { key: 'a', children: [{ component_key: 'z', quantity: 1 }] },
      ]), 'inexistente');

      check('unidad no reconocida', validateRuleInput({
        target_kind: 'sistema', target_key: 'x', value_number: 10, unit: 'codo',
      }), 'Unidad no reconocida');

      check('medida sin unidad', validateRuleInput({
        target_kind: 'sistema', target_key: 'x', value_text: '10',
      }), 'Falta la unidad');

      check('verificada sin fuente', validateRuleInput({
        target_kind: 'sistema', target_key: 'x', verification_status: 'verificada',
      }), 'fuente documental');

      check('fuente no vigente', validateRuleInput(
        {
          target_kind: 'sistema', target_key: 'x', verification_status: 'verificada',
          source_id: 's1', evidence: 'p. 12', scope: 'interior',
          verified_by: 'responsable', verified_at: '2026-01-01',
        },
        { id: 's1', status: 'en_revision', document_title: 'Documento' },
      ), 'no está vigente');

      check('norma sin identificador', validateSourceInput({
        source_kind: 'norma_obligatoria', document_title: 'Documento',
      }), 'identificador');

      check('medida declarada no se verifica sola', measurementErrors([
        { key: 'ancho', value: 3, unit: 'm', source: 'declarada', verified: true },
      ]), 'no puede considerarse verificada');

      check('medida sin procedencia', measurementErrors([
        { key: 'alto', value: 2.4, unit: 'm', verified: false },
      ]), 'no declara procedencia');

      check('medida sin estado de verificación', measurementErrors([
        { key: 'largo', value: 4, unit: 'm', source: 'declarada' },
      ]), 'no declara estado de verificación');

      const cleanMeasures = measurementErrors([
        { key: 'alto', value: 2.4, unit: 'm', source: 'calibrada', verified: true },
      ]);
      results.push({ name: 'medida completa aceptada', ok: cleanMeasures.length === 0, errors: cleanMeasures });

      const blockers = publishBlockers({
        system: { id: 'sys1', family_key: 'f1', technical_status: 'sin_revision' },
        rules: [
          { system_id: 'sys1', label: 'R1', mandatory: true, verification_status: 'sin_verificar' },
          { family_key: 'f1', label: 'R2', mandatory: true, verification_status: 'sin_verificar' },
          { system_id: 'sys1', label: 'R3', mandatory: false, verification_status: 'sin_verificar' },
          { system_id: 'sys1', label: 'R4', mandatory: true, verification_status: 'verificada', source_id: 's1' },
        ],
        sources: [{ id: 's1', status: 'vigente', document_title: 'Documento' }],
      });
      results.push({
        name: 'bloqueo solo por requisitos obligatorios sin verificar',
        ok: blockers.length === 2,
        detail: blockers,
      });

      return Response.json({ checks: results, ok: results.every((r) => r.ok) });
    }

    return Response.json({ error: 'Acción no reconocida' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: sanitizeMessage(error?.message || error, 400) }, { status: 500 });
  }
}