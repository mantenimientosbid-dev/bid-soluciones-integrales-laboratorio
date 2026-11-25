import { getObjectGuide } from "./visualObjectGuides.js";

const CATEGORIES = [
  ["muros", "Muros"],
  ["puertas", "Puertas y vanos"],
  ["pisos", "Pisos"],
  ["plafones", "Plafones"],
  ["muebles", "Muebles"],
  ["barras", "Barras"],
  ["pergolas", "Pérgolas"],
  ["personalizados", "Elementos personalizados"],
];

function ancestorsOf(row, rowsByKey) {
  const ancestors = [];
  const visited = new Set([row.key]);
  let parent = rowsByKey.get(row.parent_key);
  while (parent && !visited.has(parent.key)) {
    visited.add(parent.key);
    ancestors.push(parent);
    parent = rowsByKey.get(parent.parent_key);
  }
  return ancestors;
}

export function buildVisualCatalog(rows = []) {
  const active = rows.filter((row) => row?.active !== false && row?.key && row?.label);
  const rowsByKey = new Map(active.map((row) => [row.key, row]));
  const parentKeys = new Set(active.map((row) => row.parent_key));
  const groups = new Map(CATEGORIES.map(([key, label]) => [key, { key, label, items: [] }]));

  for (const row of rowsByKey.values()) {
    if (parentKeys.has(row.key)) continue;
    const ancestors = ancestorsOf(row, rowsByKey);
    const category = [row, ...ancestors].map(({ key }) => getObjectGuide(key).category)
      .find((key) => key !== "personalizados");
    if (category) {
      groups.get(category).items.push(row);
    } else if (ancestors.length) {
      const root = ancestors.at(-1);
      const key = `catalogo-${root.key}`;
      if (!groups.has(key)) groups.set(key, { key, label: root.label, items: [] });
      groups.get(key).items.push(row);
    } else {
      groups.get("personalizados").items.push(row);
    }
  }
  return [...groups.values()];
}
