// PRECIO DE PROVEEDOR — listas de precios importadas (entidad PrecioProveedor).
// Prioridad de costo: compra real > lista de proveedor vigente > inventario > estimado IA.
// Es COSTO (no precio de venta): el margen se calcula aparte, como ya esta definido.

export const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

// Deteccion automatica de columnas por palabras clave en el encabezado del archivo.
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

// Aplica el mapeo a las filas crudas -> filas estructuradas {sku, descripcion, unit, price, marca, presentacion}.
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

// Match de una fila a un MaterialItem existente (por sku exacto, luego nombre).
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

// Días de vigencia de un precio de proveedor. Pasado este umbral el precio
// se considera VENCIDO (riesgo de margen). Un solo lugar configurable: cambia
// este número y todo lo que use esPrecioVencido se actualiza.
export const DIAS_VIGENCIA_PRECIO = 60;

// Un precio esta VENCIDO (riesgo de margen) si pasaron mas de DIAS_VIGENCIA_PRECIO
// dias desde su fecha_vigencia.
export function esPrecioVencido(precio, hoy = new Date()) {
  if (!precio?.fecha_vigencia) return false;
  const f = new Date(precio.fecha_vigencia + "T00:00:00");
  if (isNaN(f)) return false;
  return Math.floor((hoy - f) / 86400000) > DIAS_VIGENCIA_PRECIO;
}

// Precio vigente de un material para un proveedor especifico (el mas reciente is_vigente).
export async function precioVigenteProveedor(sr, materialName, supplierId) {
  const all = await sr.entities.PrecioProveedor.list(1000).catch(() => []);
  const n = norm(materialName);
  return (all || [])
    .filter(p => p.is_vigente && p.price > 0 && norm(p.material_name) === n && (!supplierId || p.supplier_id === supplierId))
    .sort((a, b) => String(b.fecha_vigencia || "").localeCompare(String(a.fecha_vigencia || "")))[0] || null;
}

// Mejor precio vigente de un material entre todos sus proveedores (el mas barato).
// Devuelve {price, supplier_name, supplier_id, fecha_vigencia} o null.
export async function bestPrecioProveedor(sr, materialName) {
  const all = await sr.entities.PrecioProveedor.list(1000).catch(() => []);
  return bestPrecioFromList(all, materialName);
}

// Mejor precio vigente (mas barato) entre todos los proveedores, desde una lista
// ya cargada (pure, sin async — para usar en resolverCostosMateriales sin N llamadas).
export function bestPrecioFromList(precios, materialName) {
  const n = norm(materialName);
  const vigentes = (precios || []).filter(p => p.is_vigente && p.price > 0 && norm(p.material_name) === n);
  if (!vigentes.length) return null;
  return vigentes.reduce((min, p) => (p.price < min.price ? p : min), vigentes[0]);
}