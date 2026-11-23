// BID Construction Intelligence — reglas del núcleo constructivo.
//
// Lógica pura, sin Base44: la usan las funciones del backend y se puede probar
// sin base de datos. Nada aquí marca cumplimiento normativo. Una regla
// verificada solo acredita que el valor tiene respaldo documental; el
// cumplimiento del proyecto lo dictamina un profesional responsable.

export const UNITS = ['m', 'cm', 'mm', 'm2', 'm3', 'ml', 'pza', 'kg', 'l', 'bolsa', 'cubeta', 'rollo'];
export const COMPONENT_KINDS = ['panel', 'perfil', 'fijacion', 'tratamiento', 'membrana', 'acabado', 'ensamble', 'otro'];
export const SOURCE_KINDS = ['norma_obligatoria', 'reglamento', 'especificacion_fabricante', 'recomendacion_tecnica', 'manual'];
export const SOURCE_STATUS = ['vigente', 'sustituida', 'en_revision', 'retirada'];
export const RULE_TARGETS = ['sistema', 'componente', 'elemento', 'tipologia'];
export const VERIFICATION_STATUS = ['sin_verificar', 'verificada', 'rechazada'];
export const TECHNICAL_STATUS = ['sin_revision', 'en_revision', 'validada', 'rechazada'];

const str = (value) => String(value ?? '').trim();

export function unitError(unit) {
  if (!str(unit)) return 'Falta la unidad de medida';
  if (!UNITS.includes(str(unit))) return `Unidad no reconocida: ${unit}`;
  return '';
}

// Una fuente debe poder citarse sin ambigüedad. Las normas obligatorias exigen
// identificador, autoridad y fecha de vigencia; sin eso no son verificables.
export function validateSourceInput(input = {}) {
  const errors = [];
  const kind = str(input.source_kind);
  if (!SOURCE_KINDS.includes(kind)) errors.push('Tipo de fuente no válido');
  if (!str(input.document_title)) errors.push('La fuente necesita un título de documento');
  if (kind === 'norma_obligatoria') {
    if (!str(input.document_id)) errors.push('Una norma obligatoria necesita identificador');
    if (!str(input.authority)) errors.push('Una norma obligatoria necesita autoridad emisora');
    if (!str(input.effective_from)) errors.push('Una norma obligatoria necesita fecha de vigencia');
  }
  if (str(input.effective_to) && str(input.effective_from) && str(input.effective_to) < str(input.effective_from)) {
    errors.push('La fecha de fin de vigencia es anterior al inicio');
  }
  if (str(input.status) && !SOURCE_STATUS.includes(str(input.status))) errors.push('Estado de fuente no válido');
  return errors;
}

// Verificar es un acto deliberado: exige fuente, evidencia, alcance y
// responsable. Sin esos cuatro datos la regla permanece sin verificar.
export function validateRuleInput(input = {}, source = null) {
  const errors = [];
  const status = str(input.verification_status) || 'sin_verificar';
  if (!VERIFICATION_STATUS.includes(status)) errors.push('Estado de verificación no válido');
  if (!RULE_TARGETS.includes(str(input.target_kind))) errors.push('Destino de la regla no válido');
  if (!str(input.target_key)) errors.push('La regla necesita un destino');

  const hasValue = !!str(input.value_text) || Number.isFinite(Number(input.value_number));
  if (hasValue) {
    const unitIssue = unitError(input.unit);
    if (unitIssue) errors.push(unitIssue);
  }

  if (status === 'verificada') {
    if (!str(input.source_id)) errors.push('Una regla verificada necesita fuente documental');
    if (!str(input.evidence)) errors.push('Una regla verificada necesita evidencia (página o sección)');
    if (!str(input.scope)) errors.push('Una regla verificada necesita alcance declarado');
    if (!str(input.verified_by)) errors.push('Una regla verificada necesita responsable');
    if (!str(input.verified_at)) errors.push('Una regla verificada necesita fecha');
    if (source) {
      if (str(source.status) !== 'vigente') errors.push('La fuente citada no está vigente');
      if (!str(source.document_title)) errors.push('La fuente citada no tiene documento');
    }
  }
  return errors;
}

export const MEASUREMENT_SOURCES = ['declarada', 'calibrada', 'importada'];

// Medidas: cada valor exige unidad, procedencia y estado de verificación. Una
// medida declarada por el usuario nunca se da por verificada sola: para eso
// hace falta calibración o documento.
export function measurementErrors(measurements = []) {
  const errors = [];
  (Array.isArray(measurements) ? measurements : []).forEach((measure, index) => {
    const name = str(measure?.key) || `medida ${index + 1}`;
    if (!str(measure?.key)) errors.push('Hay una medida sin clave');
    if (!Number.isFinite(Number(measure?.value))) {
      errors.push(`La medida ${name} no tiene valor numérico`);
      return;
    }
    if (!str(measure?.unit)) errors.push(`La medida ${name} no tiene unidad`);
    else if (!UNITS.includes(str(measure.unit))) errors.push(`Unidad no reconocida en ${name}: ${measure.unit}`);
    if (!MEASUREMENT_SOURCES.includes(str(measure?.source))) {
      errors.push(`La medida ${name} no declara procedencia`);
    }
    if (typeof measure?.verified !== 'boolean') {
      errors.push(`La medida ${name} no declara estado de verificación`);
    }
    if (str(measure?.source) === 'declarada' && measure?.verified === true) {
      errors.push(`La medida ${name} es declarada y no puede considerarse verificada sin calibración o documento`);
    }
    if (measure?.verified === true && str(measure?.source) !== 'calibrada' && !str(measure?.source_id)) {
      errors.push(`La medida ${name} está verificada sin documento que la respalde`);
    }
  });
  return errors;
}

// Ensamblajes: claves únicas, hijos existentes y ningún ciclo. Un ensamble que
// se contiene a sí mismo, directa o indirectamente, se rechaza.
export function componentGraphErrors(components = []) {
  const list = Array.isArray(components) ? components : [];
  const errors = [];
  const byKey = new Map();

  list.forEach((component) => {
    const key = str(component?.key);
    if (!key) { errors.push('Hay un componente sin clave'); return; }
    if (byKey.has(key)) errors.push(`Clave de componente repetida: ${key}`);
    byKey.set(key, component);
  });

  list.forEach((component) => {
    const key = str(component?.key);
    (Array.isArray(component?.children) ? component.children : []).forEach((child) => {
      const target = str(child?.component_key);
      if (!target) { errors.push(`El componente ${key} tiene un hijo sin clave`); return; }
      if (!byKey.has(target)) errors.push(`El componente ${key} referencia un hijo inexistente: ${target}`);
      if (!(Number(child?.quantity) > 0)) errors.push(`El componente ${key} tiene cantidad no válida en ${target}`);
      if (str(child?.unit)) {
        const unitIssue = unitError(child.unit);
        if (unitIssue) errors.push(`Componente ${key}: ${unitIssue}`);
      }
    });
  });

  const state = new Map();
  const walk = (key, trail) => {
    const mark = state.get(key);
    if (mark === 2) return false;
    if (mark === 1) {
      errors.push(`Ensamblaje circular: ${[...trail, key].join(' -> ')}`);
      return true;
    }
    state.set(key, 1);
    const node = byKey.get(key);
    let cycle = false;
    (Array.isArray(node?.children) ? node.children : []).forEach((child) => {
      const target = str(child?.component_key);
      if (byKey.has(target) && walk(target, [...trail, key])) cycle = true;
    });
    state.set(key, 2);
    return cycle;
  };
  byKey.forEach((_, key) => { if (!state.has(key)) walk(key, []); });

  return [...new Set(errors)];
}

// Puerta de publicación. Devuelve la lista de bloqueos; vacía significa que el
// sistema puede publicarse. Nunca devuelve una declaración de cumplimiento.
export function publishBlockers({ system, rules = [], sources = [] } = {}) {
  const blockers = [];
  if (!system) return ['Sistema no encontrado'];

  if (str(system.technical_status) === 'rechazada') {
    blockers.push('La revisión técnica del sistema está rechazada');
  }

  const sourceById = new Map((Array.isArray(sources) ? sources : []).map((source) => [source.id, source]));

  (Array.isArray(rules) ? rules : []).forEach((rule) => {
    const belongs = rule.system_id === system.id
      || (!!rule.family_key && rule.family_key === system.family_key);
    if (!belongs) return;
    if (!rule.mandatory) return;

    const status = str(rule.verification_status) || 'sin_verificar';
    const name = rule.label || rule.rule_key || 'requisito';

    if (status === 'verificada') {
      const source = sourceById.get(rule.source_id);
      if (!source || str(source.status) !== 'vigente') {
        blockers.push(`Requisito obligatorio "${name}" verificado sin fuente vigente`);
      }
      return;
    }
    blockers.push(`Requisito obligatorio sin verificar: ${name}`);
  });

  return blockers;
}