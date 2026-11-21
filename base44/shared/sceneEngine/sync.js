// BID Scene Engine — resincronización de la escena con las regiones del editor.
//
// La escena guarda un snapshot de las regiones con las que se creó. Cuando el
// usuario cambia el editor, se comparan las regiones actuales contra ese
// snapshot y contra la geometría de los elementos: nunca se actualiza en
// silencio una escena que ya tiene elementos editados.
//
// Este módulo solo calcula diferencias; aplicarlas es decisión de la función
// (con confirmación del usuario y control de versión).

const round = (value) => Number(Number(value).toFixed(4));

export function regionSignature(region) {
  const points = (region?.points || [])
    .map((p) => `${round(p?.x)},${round(p?.y)}`)
    .join(";");
  return `${region?.shape || ""}|${points}`;
}

export function regionsSignature(regions = []) {
  return (Array.isArray(regions) ? regions : []).map(regionSignature).join("||");
}

export function diffRegions(snapshot = [], current = []) {
  const before = Array.isArray(snapshot) ? snapshot : [];
  const after = Array.isArray(current) ? current : [];
  const changed = [];

  // Mismo número de regiones: se comparan por posición, que es como el editor
  // las ordena. Distinto número: se emparejan por firma y el resto es alta/baja.
  if (before.length === after.length) {
    before.forEach((region, index) => {
      if (regionSignature(region) !== regionSignature(after[index])) {
        changed.push({ index, before: region, after: after[index] });
      }
    });
    return { added: [], removed: [], changed, unchanged: before.length - changed.length };
  }

  const remaining = before.map(regionSignature);
  const added = [];
  after.forEach((region, index) => {
    const signature = regionSignature(region);
    const at = remaining.indexOf(signature);
    if (at >= 0) remaining.splice(at, 1);
    else added.push({ index, region });
  });
  const removed = before.filter((region) => remaining.includes(regionSignature(region)));

  return { added, removed, changed, unchanged: before.length - removed.length };
}

// Elementos cuya geometría ya no coincide con ninguna región actual.
export function outdatedElements(elements = [], currentRegions = []) {
  const signatures = new Set((Array.isArray(currentRegions) ? currentRegions : []).map(regionSignature));
  return (Array.isArray(elements) ? elements : []).filter((element) => {
    const geometry = element?.geometry;
    if (!geometry || !(geometry.points || []).length) return false;
    return !signatures.has(regionSignature({ shape: geometry.shape, points: geometry.points }));
  });
}

// Etapas que dependen de esos elementos: desde su aparición hasta su cierre o,
// si no se ocultan, hasta la última etapa de la secuencia.
export function affectedStageOrders(elements = [], maxStage = 0) {
  const orders = new Set();
  const top = Math.max(1, Number(maxStage) || 1);

  (Array.isArray(elements) ? elements : []).forEach((element) => {
    const from = Math.max(1, Number(element?.appears_stage) || 1);
    const closes = Number(element?.closes_stage) || 0;
    const to = closes > 0 ? Math.max(from, closes) : top;
    for (let order = from; order <= to; order += 1) orders.add(order);
  });

  return [...orders].sort((a, b) => a - b);
}

export function summarizeDiff(diff) {
  return {
    added: (diff?.added || []).length,
    removed: (diff?.removed || []).length,
    changed: (diff?.changed || []).length,
    unchanged: Number(diff?.unchanged) || 0,
  };
}

export function hasChanges(summary) {
  return !!(summary && (summary.added > 0 || summary.removed > 0 || summary.changed > 0));
}