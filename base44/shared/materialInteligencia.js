import { bestPrecioFromList, esPrecioVencido } from './precioProveedor.js';

// INTELIGENCIA DE MATERIALES — reusa InventoryItem, Proveedores (Supplier),
// Compras (PurchaseOrder) y OpMaterial. NO crea entidades ni duplica datos.
//
// Prioridad de costo: compra real (PurchaseOrder.items.unit_cost /
// OpMaterial.cost_real) > lista de proveedor vigente (PrecioProveedor) >
// inventario (MaterialItem.cost_unit) > estimación IA.
// Siempre etiqueta el origen: "historico" | "lista_proveedor" | "inventario" | "estimado_ia".

const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

function matchName(a, b) {
  const na = norm(a), nb = norm(b);
  if (!na || !nb || na.length < 2) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

// Agrega el historial REAL de un material a partir de datos ya cargados (puro).
// entries: [{source, supplier, price, quantity, date, project, folio?}] ordenadas desc.
// stats: {last, avg, min, max, count, last_date, last_supplier}
// suppliers: comparativa [{supplier, count, last_price, avg, last_date}]
// trend: "subio" | "bajo" | "estable"
export function historialFromData(orders, opMats, materialName) {
  const entries = [];
  (orders || []).forEach((o) => {
    (o.items || []).forEach((it) => {
      if (matchName(it.material_name, materialName) && it.unit_cost != null) {
        entries.push({
          source: "compra",
          supplier: o.supplier_name || "",
          price: Number(it.unit_cost) || 0,
          quantity: Number(it.quantity) || 1,
          date: o.order_date || o.received_date || "",
          project: o.project_name || "",
          folio: o.folio || "",
        });
      }
    });
  });
  (opMats || []).forEach((m) => {
    if (matchName(m.material, materialName) && m.cost_real != null && m.status !== "cancelado") {
      // cost_real es el COSTO TOTAL de la línea (recalcularCostos lo suma para
      // cost_materials_real del proyecto), NO el precio unitario. Convertir a
      // precio unitario = total / cantidad (p.ej. m2 de piso laminado).
      // Si NO hay cantidad (null/0), el total NO es un precio unitario válido:
      // NO lo usemos como referencia (daría $5,539/m2 en vez de ~$180). Se omite
      // y se resuelve luego por inventario o estimación IA.
      const total = Number(m.cost_real) || 0;
      const qty = Number(m.quantity) || 0;
      if (qty > 0) {
        const unitPrice = Math.round((total / qty) * 100) / 100;
        entries.push({
          source: "op_material",
          supplier: m.supplier || "",
          price: unitPrice,
          total,
          quantity: qty,
          date: m.purchase_date || "",
          project: m.project_id || "",
          status: m.status || "",
        });
      }
    }
  });
  entries.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));

  const withPrice = entries.filter((e) => e.price > 0);
  const prices = withPrice.map((e) => e.price);
  const stats = prices.length
    ? {
        last: withPrice[0].price,
        avg: Math.round((prices.reduce((s, p) => s + p, 0) / prices.length) * 100) / 100,
        min: Math.min(...prices),
        max: Math.max(...prices),
        count: prices.length,
        last_date: withPrice[0].date || "",
        last_supplier: withPrice[0].supplier || "",
      }
    : null;

  const bySup = {};
  withPrice.forEach((e) => {
    if (!e.supplier) return;
    if (!bySup[e.supplier]) bySup[e.supplier] = { supplier: e.supplier, count: 0, prices: [], last_date: "" };
    bySup[e.supplier].count++;
    bySup[e.supplier].prices.push(e.price);
    if ((e.date || "") > (bySup[e.supplier].last_date || "")) bySup[e.supplier].last_date = e.date;
  });
  const suppliers = Object.values(bySup)
    .map((s) => ({
      supplier: s.supplier,
      count: s.count,
      last_price: s.prices[s.prices.length - 1],
      avg: Math.round((s.prices.reduce((a, b) => a + b, 0) / s.prices.length) * 100) / 100,
      last_date: s.last_date,
    }))
    .sort((a, b) => b.count - a.count);

  const mostFrequent = suppliers[0]?.supplier || "";
  const cheapest = suppliers.length ? suppliers.reduce((min, s) => (s.avg < min.avg ? s : min)).supplier : "";

  let trend = "estable";
  if (prices.length >= 2) {
    const last = withPrice[0].price;
    const prevAvg = prices.slice(1).reduce((s, p) => s + p, 0) / (prices.length - 1);
    const delta = prevAvg > 0 ? (last - prevAvg) / prevAvg : 0;
    if (delta > 0.08) trend = "subio";
    else if (delta < -0.08) trend = "bajo";
  }

  return { entries, stats, suppliers, mostFrequent, cheapest, trend };
}

// Versión que carga los datos desde la BD (para un solo material).
export async function historialMaterial(sr, materialName) {
  const [orders, opMats] = await Promise.all([
    sr.entities.PurchaseOrder.list(1000).catch(() => []),
    sr.entities.OpMaterial.list(1000).catch(() => []),
  ]);
  return historialFromData(orders, opMats, materialName);
}

// Resuelve el costo de una lista de materiales con prioridad:
// histórico de compras > inventario (MaterialItem.cost_unit) > estimación IA.
// Reusado por BIDAI (bidaiAnalizar) y cotizarPorVoz. No duplicar.
export async function resolverCostosMateriales(sr, materials) {
  const [orders, opMats, catalog, preciosProv] = await Promise.all([
    sr.entities.PurchaseOrder.list(1000).catch(() => []),
    sr.entities.OpMaterial.list(1000).catch(() => []),
    sr.entities.MaterialItem.list(500).catch(() => []),
    sr.entities.PrecioProveedor.list(1000).catch(() => []),
  ]);

  const withCosts = materials.map((m) => {
    // 1) COMPRA REAL (histórico de compras)
    const hist = historialFromData(orders, opMats, m.name);
    const lastEntry = hist.entries.find((e) => e.price > 0);
    if (lastEntry) {
      return {
        ...m, cost: lastEntry.price, source: "historico",
        inventory_item_id: "", last_date: lastEntry.date, supplier: lastEntry.supplier,
      };
    }
    // 2) LISTA DE PROVEEDOR (precio vigente importado)
    const mejor = bestPrecioFromList(preciosProv, m.name);
    if (mejor && mejor.price > 0) {
      return {
        ...m, cost: mejor.price, source: "lista_proveedor",
        inventory_item_id: "", last_date: mejor.fecha_vigencia || "", supplier: mejor.supplier_name || "",
        precio_vencido: esPrecioVencido(mejor),
      };
    }
    // 3) INVENTARIO (MaterialItem)
    const n = norm(m.name);
    const hit = (catalog || []).find((c) => {
      const cn = norm(c.name);
      return cn && n && (cn.includes(n) || n.includes(cn)) && n.length > 2;
    });
    if (hit && hit.cost_unit != null) {
      return {
        ...m, cost: Number(hit.cost_unit) || 0, source: "inventario",
        inventory_item_id: hit.id, last_date: "", supplier: hit.supplier_name || "",
      };
    }
    // 4) ESTIMACIÓN IA (pendiente)
    return { ...m, cost: 0, source: "estimado_ia", inventory_item_id: "", last_date: "", supplier: "" };
  });

  // 4) IA solo para los que no tuvieron referencia real
  const missing = withCosts.filter((m) => m.source === "estimado_ia").map((m) => m.name);
  if (missing.length) {
    const est = await sr.integrations.Core.InvokeLLM({
      prompt:
        "Estima el precio unitario aproximado de mercado en MXN (pesos mexicanos) para cada material de construccion/servicio. Devuelve un precio realista.\n" +
        "Materiales: " + JSON.stringify(missing),
      response_json_schema: {
        type: "object",
        properties: {
          estimates: {
            type: "array",
            items: { type: "object", properties: { name: { type: "string" }, price: { type: "number" } } },
          },
        },
      },
    }).catch(() => ({}));
    const map = {};
    (est?.estimates || []).forEach((e) => { if (e?.name) map[norm(e.name)] = Number(e.price) || 0; });
    withCosts.forEach((m) => {
      if (m.source === "estimado_ia") {
        const p = map[norm(m.name)];
        if (p) m.cost = p;
      }
    });
  }
  return withCosts;
}