// Utilidades de cliente para importar listas de precios de proveedor.
// Duplica las funciones puras de base44/shared/precioProveedor.js (el cliente no
// puede importar de base44/shared). Mantener en sincronia con ese modulo.

export const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

const FIELD_KEYWORDS = {
  codigo: ["codigo", "sku", "clave", "cve", "ref", "referencia", "no.", "numero", "item", "id"],
  descripcion: ["descripcion", "desc", "nombre", "material", "producto", "articulo", "concepto", "detalle"],
  unidad: ["unidad", "uom", "u.m", "medida", "unit", "u/m"],
  precio: ["precio", "p.u", "pu", "costo", "cost", "price", "importe", "valor", "lista"],
  marca: ["marca", "brand", "fabricante"],
  presentacion: ["presentacion", "pres", "tamaño", "tamano", "calibre", "modelo", "formato", "empaque"],
};

export function detectarMapeo(columns) {
  const mapping = { codigo: "", descripcion: "", unidad: "", precio: "", marca: "", presentacion: "" };
  const used = new Set();
  for (const field of Object.keys(mapping)) {
    let best = "";
    for (const col of columns) {
      if (used.has(col)) continue;
      const c = norm(col);
      if (FIELD_KEYWORDS[field].some(k => c === k || c.includes(k) || (k.length > 2 && k.includes(c)))) { best = col; break; }
    }
    if (best) { mapping[field] = best; used.add(best); }
  }
  return mapping;
}

export function aplicarMapeo(rawRows, mapping) {
  return (rawRows || []).map((r) => {
    const get = (f) => (mapping[f] ? r[mapping[f]] : "");
    const priceRaw = get("precio");
    const price = Number(String(priceRaw).replace(/[^0-9.-]/g, "")) || 0;
    const name = String(get("descripcion") || "").trim();
    return {
      sku: String(get("codigo") || "").trim(),
      descripcion: name,
      unit: String(get("unidad") || "").trim(),
      price,
      marca: String(get("marca") || "").trim(),
      presentacion: String(get("presentacion") || "").trim(),
    };
  });
}

export function matchMaterial(row, materials) {
  const sku = norm(row.sku);
  if (sku) {
    const bySku = materials.find(m => norm(m.sku) === sku);
    if (bySku) return bySku;
  }
  const name = norm(row.descripcion);
  if (name && name.length > 2) {
    return materials.find(m => {
      const mn = norm(m.name);
      return mn && (mn === name || (mn.includes(name) && name.length > 3) || (name.includes(mn) && mn.length > 3));
    }) || null;
  }
  return null;
}

// Días de vigencia de un precio de proveedor. Debe estar en sincronía con
// base44/shared/precioProveedor.js (DIAS_VIGENCIA_PRECIO) — esa es la fuente
// de verdad; si la cambias, cámbiala también aquí (el cliente no puede importar
// de base44/shared, por eso se duplica).
export const DIAS_VIGENCIA_PRECIO = 60;

export function esPrecioVencido(precio, hoy = new Date()) {
  if (!precio?.fecha_vigencia) return false;
  const f = new Date(precio.fecha_vigencia + "T00:00:00");
  if (isNaN(f)) return false;
  return Math.floor((hoy - f) / 86400000) > DIAS_VIGENCIA_PRECIO;
}

// Precio vigente de un material+proveedor desde una lista ya cargada (sin async).
export function precioVigenteFromList(precios, materialName, supplierId) {
  const n = norm(materialName);
  return (precios || [])
    .filter(p => p.is_vigente && p.price > 0 && norm(p.material_name) === n && (!supplierId || p.supplier_id === supplierId))
    .sort((a, b) => String(b.fecha_vigencia || "").localeCompare(String(a.fecha_vigencia || "")))[0] || null;
}

// Mejor precio vigente (mas barato) entre todos los proveedores, desde una lista.
export function bestPrecioFromList(precios, materialName) {
  const n = norm(materialName);
  const vigentes = (precios || []).filter(p => p.is_vigente && p.price > 0 && norm(p.material_name) === n);
  if (!vigentes.length) return null;
  return vigentes.reduce((min, p) => (p.price < min.price ? p : min), vigentes[0]);
}