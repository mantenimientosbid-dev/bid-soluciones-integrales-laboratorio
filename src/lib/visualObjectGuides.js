// Bocetos originales, compartidos por las miniaturas y el lienzo. Sus puntos
// son posiciones dentro de un marco 2D editable, sin escala física.
const face = (tone, ...points) => ({ tone, points });
const panel = (tone, left, top, right, bottom) => face(tone, [left, top], [right, top], [right, bottom], [left, bottom]);

const BAR_STORAGE = {
  abierto: {
    faces: [
      panel("opening", 0.16, 0.47, 0.70, 0.86),
      face("reveal", [0.16, 0.47], [0.22, 0.47], [0.22, 0.80], [0.16, 0.86]),
      face("reveal", [0.16, 0.86], [0.22, 0.80], [0.70, 0.80], [0.70, 0.86]),
    ],
    lines: [],
  },
  puertas: {
    faces: [
      panel("front", 0.16, 0.47, 0.42, 0.86),
      panel("front", 0.44, 0.47, 0.70, 0.86),
    ],
    lines: [[[0.38, 0.61], [0.38, 0.72]], [[0.48, 0.61], [0.48, 0.72]]],
  },
  cajones: {
    faces: [
      panel("front", 0.16, 0.47, 0.70, 0.65),
      panel("front", 0.16, 0.68, 0.70, 0.86),
    ],
    lines: [[[0.37, 0.56], [0.49, 0.56]], [[0.37, 0.77], [0.49, 0.77]]],
  },
};

const GUIDES = {
  muro: {
    id: "muro", label: "Muro", category: "muros", width: 0.38, height: 0.34,
    faces: [
      face("side", [0.85, 0.19], [0.97, 0.06], [0.97, 0.82], [0.85, 0.95]),
      face("top", [0.03, 0.19], [0.15, 0.06], [0.97, 0.06], [0.85, 0.19]),
      face("front", [0.03, 0.19], [0.85, 0.19], [0.85, 0.95], [0.03, 0.95]),
    ],
    lines: [
      [[0.31, 0.19], [0.31, 0.95]], [[0.58, 0.19], [0.58, 0.95]],
      [[0.03, 0.57], [0.85, 0.57]], [[0.85, 0.57], [0.97, 0.44]],
    ],
  },
  puerta: {
    id: "puerta", label: "Puerta o vano", category: "puertas", width: 0.24, height: 0.42,
    faces: [
      face("front", [0.08, 0.96], [0.08, 0.05], [0.92, 0.05], [0.92, 0.96], [0.79, 0.96], [0.79, 0.17], [0.21, 0.17], [0.21, 0.96]),
      face("side", [0.21, 0.17], [0.64, 0.29], [0.64, 0.97], [0.21, 0.92]),
    ],
    lines: [
      [[0.79, 0.17], [0.79, 0.91], [0.64, 0.91]], [[0.47, 0.59], [0.55, 0.61]],
    ],
  },
  piso: {
    id: "piso", label: "Piso", category: "pisos", width: 0.47, height: 0.24,
    faces: [
      face("side", [0.03, 0.82], [0.97, 0.82], [0.97, 0.93], [0.03, 0.93]),
      face("top", [0.23, 0.08], [0.77, 0.08], [0.97, 0.82], [0.03, 0.82]),
    ],
    lines: [
      [[0.41, 0.08], [0.34, 0.82]], [[0.59, 0.08], [0.66, 0.82]],
      [[0.18, 0.28], [0.82, 0.28]], [[0.12, 0.51], [0.88, 0.51]],
    ],
  },
  plafon: {
    id: "plafon", label: "Plafón", category: "plafones", width: 0.45, height: 0.24,
    faces: [
      face("side", [0.03, 0.1], [0.97, 0.1], [0.97, 0.2], [0.03, 0.2]),
      face("top", [0.03, 0.2], [0.97, 0.2], [0.78, 0.9], [0.22, 0.9]),
      face("opening", [0.22, 0.35], [0.78, 0.35], [0.69, 0.73], [0.31, 0.73]),
    ],
    lines: [
      [[0.13, 0.2], [0.33, 0.9]], [[0.87, 0.2], [0.67, 0.9]],
      [[0.38, 0.54], [0.62, 0.54]],
    ],
  },
  mueble: {
    id: "mueble", label: "Mueble", category: "muebles", width: 0.32, height: 0.39,
    faces: [
      face("side", [0.82, 0.13], [0.95, 0.04], [0.95, 0.86], [0.82, 0.96]),
      face("top", [0.04, 0.13], [0.17, 0.04], [0.95, 0.04], [0.82, 0.13]),
      face("front", [0.04, 0.13], [0.82, 0.13], [0.82, 0.96], [0.04, 0.96]),
      face("opening", [0.12, 0.22], [0.74, 0.22], [0.74, 0.45], [0.12, 0.45]),
      face("opening", [0.12, 0.53], [0.4, 0.53], [0.4, 0.85], [0.12, 0.85]),
      face("opening", [0.47, 0.53], [0.74, 0.53], [0.74, 0.85], [0.47, 0.85]),
    ],
    lines: [[[0.12, 0.69], [0.4, 0.69]], [[0.47, 0.69], [0.74, 0.69]]],
  },
  tocador: {
    id: "tocador", label: "Tocador", category: "muebles", width: 0.32, height: 0.37,
    faces: [
      face("top", [0.24, 0.4], [0.24, 0.13], [0.33, 0.04], [0.63, 0.04], [0.72, 0.13], [0.72, 0.4]),
      face("side", [0.85, 0.48], [0.97, 0.39], [0.97, 0.84], [0.85, 0.94]),
      face("front", [0.07, 0.48], [0.85, 0.48], [0.85, 0.94], [0.67, 0.94], [0.67, 0.72], [0.25, 0.72], [0.25, 0.94], [0.07, 0.94]),
      face("top", [0.04, 0.48], [0.17, 0.39], [0.97, 0.39], [0.86, 0.48]),
    ],
    lines: [[[0.07, 0.61], [0.85, 0.61]], [[0.41, 0.55], [0.51, 0.55]]],
  },
  barra: {
    id: "barra", label: "Barra", category: "barras", width: 0.42, height: 0.3,
    faces: [
      face("side", [0.78, 0.36], [0.91, 0.15], [0.91, 0.74], [0.78, 0.96]),
      panel("front", 0.08, 0.35, 0.78, 0.96),
      face("top", [0.03, 0.30], [0.18, 0.05], [0.97, 0.05], [0.82, 0.30]),
      face("side", [0.82, 0.30], [0.97, 0.05], [0.97, 0.13], [0.82, 0.38]),
      panel("front", 0.03, 0.30, 0.82, 0.38),
    ],
    lines: [],
  },
  pergola: {
    id: "pergola", label: "Pérgola", category: "pergolas", width: 0.46, height: 0.39,
    faces: [
      face("side", [0.24, 0.15], [0.29, 0.15], [0.29, 0.79], [0.24, 0.79]),
      face("side", [0.89, 0.15], [0.94, 0.15], [0.94, 0.79], [0.89, 0.79]),
      face("front", [0.06, 0.34], [0.12, 0.34], [0.12, 0.96], [0.06, 0.96]),
      face("front", [0.7, 0.34], [0.76, 0.34], [0.76, 0.96], [0.7, 0.96]),
      face("top", [0.03, 0.33], [0.24, 0.06], [0.97, 0.06], [0.77, 0.33]),
      face("front", [0.03, 0.33], [0.77, 0.33], [0.77, 0.4], [0.03, 0.4]),
    ],
    lines: [
      [[0.16, 0.33], [0.36, 0.06]], [[0.31, 0.33], [0.51, 0.06]],
      [[0.46, 0.33], [0.66, 0.06]], [[0.61, 0.33], [0.81, 0.06]],
    ],
  },
  personalizado: {
    id: "personalizado", label: "Elemento personalizado", category: "personalizados", width: 0.34, height: 0.24,
    faces: [
      face("side", [0.5, 0.51], [0.94, 0.29], [0.94, 0.73], [0.5, 0.95]),
      face("front", [0.06, 0.29], [0.5, 0.51], [0.5, 0.95], [0.06, 0.73]),
      face("top", [0.06, 0.29], [0.5, 0.07], [0.94, 0.29], [0.5, 0.51]),
    ],
    lines: [[[0.36, 0.29], [0.64, 0.29]], [[0.5, 0.19], [0.5, 0.39]]],
  },
};

const FAMILY_BY_KEY = {
  muros: "muro", panel: "muro", puerta: "puerta", puertas: "puerta", vano: "puerta", vanos: "puerta",
  pisos: "piso", plafones: "plafon", muebles: "mueble", tocadores: "tocador", barras: "barra", pergolas: "pergola",
};
const LABEL_BY_KEY = {
  muro_divisorio: "Muro divisorio",
  muro_exterior: "Muro exterior",
  mueble_tablaroca: "Mueble de tablaroca",
  panel_cementicio: "Panel cementicio",
};

export function getObjectGuide(typologyKey, storage) {
  const key = String(typologyKey || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const family = key.split(/[_-]/)[0];
  const resolvedFamily = Object.hasOwn(FAMILY_BY_KEY, family) ? FAMILY_BY_KEY[family] : family;
  const guide = Object.hasOwn(GUIDES, resolvedFamily) ? GUIDES[resolvedFamily] : GUIDES.personalizado;
  if (guide.id === "barra") {
    const access = Object.hasOwn(BAR_STORAGE, storage) ? BAR_STORAGE[storage] : BAR_STORAGE.abierto;
    return { ...guide, faces: [...guide.faces, ...access.faces], lines: access.lines };
  }
  return Object.hasOwn(LABEL_BY_KEY, key) ? { ...guide, label: LABEL_BY_KEY[key] } : guide;
}
