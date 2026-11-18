import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// Sugiere QUIÉN hace cada etapa del cronograma BORRADOR (post-agendado).
// SEGURO y ADITIVO: reusa OpStage (etapas), Technician (especialidades +
// disponibilidad real vía OpAssignment) y NO asigna nada — solo propone.
// El arquitecto confirma luego con el flujo de asignación por etapa existente
// (arqAssignBider: firma + historial + aviso al bider). Doble ciego: no expone
// costos internos; el bider solo verá lo suyo al ser asignado.

const SPEC_KEYWORDS = [
  { value: 'plomeria', label: 'Plomería', kw: ['plomer', 'tuber', 'mezcladora', 'fuga', 'drenaje', 'bano', 'wc', 'lavabo', 'regadera', 'tubo', 'valvula', 'tinaco', 'cisterna', 'cajuela'] },
  { value: 'electricidad', label: 'Electricidad', kw: ['electric', 'cable', 'contacto', 'enchufe', 'luz', 'foco', 'tablero', 'breaker', 'cableado', 'toma', 'apagador', 'chisp', 'led'] },
  { value: 'pintura', label: 'Pintura', kw: ['pint', 'color', 'barniz', 'resane', 'muro', 'pared', 'yeso', 'acabado', 'laquear'] },
  { value: 'carpinteria', label: 'Carpintería', kw: ['carpinter', 'madera', 'puerta', 'closet', 'mueble', 'clav', 'melamina', 'tablaroca'] },
  { value: 'cerrajeria', label: 'Cerrajería', kw: ['cerraj', 'chapa', 'llave', 'cerrojo', 'bisagra', 'seguro', 'cilindro'] },
  { value: 'impermeabilizacion', label: 'Impermeabilización', kw: ['impermeabil', 'filtracion', 'humedad', 'azotea', 'terraza', 'gotera', 'guarnicion'] },
  { value: 'albanileria', label: 'Albañilería', kw: ['albanil', 'muro', 'tabique', 'ladrillo', 'cemento', 'mortero', 'repello', 'aplanado', 'losa', 'concreto', 'castillo', 'cadena'] },
  { value: 'limpieza', label: 'Limpieza', kw: ['limpi', 'desinfect', 'fumig', 'basura'] },
  { value: 'jardin', label: 'Jardín', kw: ['jardin', 'pasto', 'poda', 'riego', 'planta', 'arbol', 'cesped'] },
  { value: 'mantenimiento_general', label: 'Mantenimiento general', kw: [] },
];

const DEP_AFTER = ['pintura', 'pint', 'acabado', 'barniz', 'terminado', 'final', 'despues', 'colocar', 'instalar'];
const DEP_BEFORE = ['preparacion', 'base', 'primera', 'impermeabilizacion', 'repello', 'aplanado', 'resane', 'demolicion', 'retiro'];

function norm(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim(); }

function deduceSpecialty(name, notes) {
  const text = norm(`${name || ''} ${notes || ''}`);
  for (const s of SPEC_KEYWORDS) {
    if (s.kw.some(k => text.includes(norm(k)))) return { value: s.value, label: s.label };
  }
  return { value: 'mantenimiento_general', label: 'Mantenimiento general' };
}

function daysBetween(a, b) {
  const da = new Date(a + 'T00:00:00'), db = new Date(b + 'T00:00:00');
  return Math.round((db - da) / 86400000);
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { project_id } = body || {};
    if (!project_id) return Response.json({ error: 'project_id requerido' }, { status: 400 });

    const sr = base44.asServiceRole;
    const [projectArr, stages, techs, allAssigns] = await Promise.all([
      sr.entities.OpProject.filter({ id: project_id }).catch(() => []),
      sr.entities.OpStage.filter({ project_id }, 'order_index', 200).catch(() => []),
      sr.entities.Technician.list(500).catch(() => []),
      sr.entities.OpAssignment.list(2000).catch(() => []),
    ]);
    const project = projectArr?.[0] || null;
    if (!project) return Response.json({ error: 'Proyecto no encontrado' }, { status: 404 });

    const sortedStages = (stages || []).slice().sort((a, b) => (a.order_index || 0) - (b.order_index || 0));
    const technicians = (techs || []).filter(t => t.active !== false);
    const assignments = allAssigns || [];

    // Mapa de títulos de proyecto para los motivos de "ocupado"
    const projIds = new Set([project_id, ...assignments.map(a => a.project_id).filter(Boolean)]);
    const projMap = {};
    for (const pid of projIds) {
      try { const p = await sr.entities.OpProject.get(pid).catch(() => null); if (p) projMap[pid] = p.title || 'proyecto'; } catch (_) {}
    }

    function busyOn(techId, start, end) {
      if (!start || !end) return null;
      return assignments.find(a => a.technician_id === techId && a.date && a.date >= start && a.date <= end) || null;
    }

    const stageSuggestions = sortedStages.map((s) => {
      const spec = deduceSpecialty(s.name, s.notes);
      const hours = Number(s.hours_estimated) || 0;
      const people = hours > 8 ? 2 : 1;
      const jornada = hours > 0 && hours <= 4 ? 'media_jornada' : 'jornada_completa';
      const start = s.start_date || '';
      const end = s.end_date || start;

      const specLower = spec.value;
      const withSpec = technicians.filter(t => (t.specialties || []).map(x => String(x).toLowerCase()).includes(specLower));

      function buildCandidate(t) {
        const conflict = busyOn(t.id, start, end);
        const available = !conflict;
        let reason = '';
        if (!available) {
          const ptitle = projMap[conflict.project_id] || 'otro proyecto';
          reason = `Ocupado en ${ptitle} el ${conflict.date}`;
        }
        return {
          id: t.id, name: t.name || '', city: t.city || '',
          specialties: t.specialties || [],
          rating: Number(t.average_rating) || 0,
          total_jobs: Number(t.total_jobs) || 0,
          available, reason,
        };
      }

      const candidates = withSpec.map(buildCandidate)
        .sort((a, b) => (a.available === b.available ? b.rating - a.rating : (a.available ? -1 : 1)));
      const availableOnes = candidates.filter(c => c.available);
      const unavailableOnes = candidates.filter(c => !c.available);

      // 2-3 candidatos: preferir disponibles; si hay <2, incluir ocupados para explicar por qué
      let top = availableOnes.slice(0, 3);
      if (top.length < 2) top = [...top, ...unavailableOnes.slice(0, 3 - top.length)].slice(0, 3);

      const hasSpecialty = withSpec.length > 0;
      const anyAvailable = availableOnes.length > 0;

      // Si nadie de la especialidad está libre, buscar la fecha más cercana con disponibilidad
      let nearestFreeDate = '';
      if (!anyAvailable && hasSpecialty && start) {
        const d0 = new Date(start + 'T00:00:00');
        for (let i = 1; i <= 30; i++) {
          const d = new Date(d0); d.setDate(d0.getDate() + i);
          const ds = d.toISOString().slice(0, 10);
          if (withSpec.some(t => !busyOn(t.id, ds, ds))) { nearestFreeDate = ds; break; }
        }
      }

      return {
        stage_id: s.id,
        name: s.name,
        order_index: s.order_index || 0,
        start_date: start,
        end_date: end,
        hours_estimated: hours,
        specialty: spec,
        people,
        jornada,
        candidates: top,
        has_specialty: hasSpecialty,
        any_available: anyAvailable,
        nearest_free_date: nearestFreeDate,
        already_assigned: s.responsible_technician_id || '',
      };
    });

    // Detección de paralelismo: pares de etapas con distinta especialidad y
    // sin palabra clave de dependencia. Ante la duda → secuencia (no se marca).
    const parallelizable = [];
    for (let i = 0; i < stageSuggestions.length; i++) {
      for (let j = i + 1; j < stageSuggestions.length; j++) {
        const a = stageSuggestions[i], b = stageSuggestions[j];
        if (a.specialty.value === b.specialty.value) continue;
        const na = norm(a.name), nb = norm(b.name);
        const aBeforeB = DEP_BEFORE.some(k => na.includes(norm(k))) && DEP_AFTER.some(k => nb.includes(norm(k)));
        const bBeforeA = DEP_BEFORE.some(k => nb.includes(norm(k))) && DEP_AFTER.some(k => na.includes(norm(k)));
        if (aBeforeB || bBeforeA) continue; // hay dependencia → secuencia
        parallelizable.push({ a: a.stage_id, b: b.stage_id, aName: a.name, bName: b.name });
      }
    }
    const parallelMap = {};
    for (const p of parallelizable) {
      (parallelMap[p.a] = parallelMap[p.a] || []).push(p.b);
      (parallelMap[p.b] = parallelMap[p.b] || []).push(p.a);
    }
    stageSuggestions.forEach(s => { s.can_parallel_with = parallelMap[s.stage_id] || []; });

    // Resumen
    const starts = stageSuggestions.map(s => s.start_date).filter(Boolean).sort();
    const ends = stageSuggestions.map(s => s.end_date).filter(Boolean).sort();
    const minStart = starts[0] || '';
    const maxEnd = ends[ends.length - 1] || '';
    const totalDays = (minStart && maxEnd) ? daysBetween(minStart, maxEnd) + 1 : 0;
    const techsNeeded = new Set();
    stageSuggestions.forEach(s => {
      if (s.any_available) {
        const first = s.candidates.find(c => c.available);
        if (first) techsNeeded.add(first.id);
      }
    });
    const stagesWithoutCandidate = stageSuggestions
      .filter(s => !s.any_available)
      .map(s => ({ stage_id: s.stage_id, name: s.name, specialty: s.specialty.label, start_date: s.start_date, nearest_free_date: s.nearest_free_date }));

    return Response.json({
      ok: true,
      project_id,
      project_title: project.title || '',
      total_days: totalDays,
      min_start: minStart,
      max_end: maxEnd,
      technicians_needed: techsNeeded.size,
      stages_without_candidate: stagesWithoutCandidate,
      stages: stageSuggestions,
      parallelizable_pairs: parallelizable,
    });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});