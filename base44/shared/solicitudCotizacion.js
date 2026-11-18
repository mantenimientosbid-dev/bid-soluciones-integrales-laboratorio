// SOLICITUD DE COTIZACIÓN A PROVEEDORES — lógica compartida.
// Genera una solicitud por proveedor, SOLO con los materiales que ese proveedor vende
// (por historial de precios cargado o por categoría). NUNCA manda la lista completa a todos.
// CONFIDENCIAL: el proveedor no ve cliente, dirección ni precios de venta.

import { norm } from './precioProveedor.js';
import { sendGmail } from './gmailSend.js';

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

// Categoría -> palabras clave para matchear materiales que un proveedor vende.
// Un proveedor vende un material si su categoría contiene alguna de estas palabras
// en el nombre del material. Sin universal: si no hay match, el material va a "sin proveedor".
const CATEGORY_KEYWORDS = {
  plomeria: ["tubo", "pvc", "cpvc", "cobre", "llave", "valvula", "fluxometro", "cisterna", "inodoro", "lavabo", "tarja", "ducha", "regadera", "tuberia", "codo", "tee", "reduccion", "niple", "rosca", "hidroneumatico", "bomba", "desague", "dren", "sifon", "flexible", "cople", "boiler", "calenton", "tinaco", "termometro"],
  electricidad: ["cable", "alambre", "contacto", "apagador", "foco", "lampara", "breaker", "conduit", "chalupa", "placa", "polo", "tierra", "transformador", "toma", "interruptor", "led", "canalizacion", "centro", "carga", "medidor", "arrancador", "capacitor"],
  pintura: ["pintura", "barniz", "solvente", "thinner", "brocha", "rodillo", "lija", "primario", "esmalte", "vinilica", "latex", "acrilica", "sellador", "estuco", "pasta", "colorante", "tinte", "texturizado"],
  impermeabilizacion: ["impermeabilizante", "membrana", "asfalto", "primario", "malla", "poliuretano", "elastomero", "plastificante", "fibra", "imperma"],
  carpinteria: ["madera", "triplay", "mdf", "melamina", "corredera", "pivote", "aglomerado", "ocume", "pino", "cedro", "roble", "tabla", "puerta", "marco", "moldura", "cantu", "contraplacado"],
  cerrajeria: ["chapa", "cerradura", "cilindro", "pomo", "manija", "picaporte", "cerrojo", "perno", "muerto", "cierrapuertas", "invisa", "sistema", "serrucho"],
  ferreteria: ["tornillo", "clavo", "arandela", "tuerca", "remache", "abrazadera", "cinta", "silicon", "pegamento", "destornillador", "martillo", "cutter", "segueta", "flexometro", "nivel", "espatula", "carretilla", "cubeta", "bisagra"],
  construccion: ["cemento", "arena", "grava", "cal", "yeso", "block", "ladrillo", "varilla", "malla", "concreto", "mortero", "tabique", "tabicon", "loseta", "fierro", "alambron", "recubrimiento", "azulejo", "baldosa", "adhesivo", "boquilla", "piso"],
};

// Proveedores que venden un material: por historial de precios (fuerte) o por categoría.
export function matchSuppliersForMaterial(materialName, suppliers, precios, vinculos) {
  const n = norm(materialName);
  if (!n) return [];
  const supplierIdsWithPrice = new Set(
    (precios || []).filter(p => norm(p.material_name) === n && p.supplier_id).map(p => p.supplier_id)
  );
  // Vínculos de catálogo (ProveedorMaterial): el proveedor maneja este material
  // aunque no tenga precio cargado — cotiza bajo pedido.
  const supplierIdsWithVinculo = new Set(
    (vinculos || []).filter(v => norm(v.material_name) === n && v.supplier_id).map(v => v.supplier_id)
  );
  const matched = new Map();
  for (const s of (suppliers || [])) {
    if (s.active === false) continue;
    if (supplierIdsWithPrice.has(s.id)) { matched.set(s.id, s); continue; }
    if (supplierIdsWithVinculo.has(s.id)) { matched.set(s.id, s); continue; }
    const cat = norm(s.category || "");
    const kws = CATEGORY_KEYWORDS[cat];
    if (kws && kws.some(k => n.includes(k))) matched.set(s.id, s);
  }
  return [...matched.values()];
}

// Siguiente folio SC-YYMM-NN (NN = consecutivo del mes).
export async function nextFolioBase(sr) {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const prefix = `SC-${yy}${mm}`;
  const existing = await sr.entities.SolicitudCotizacionProveedor.list(500).catch(() => []);
  const count = (existing || []).filter(s => String(s.folio || "").startsWith(prefix)).length;
  return { prefix, start: count + 1 };
}

export function buildEmailSolicitudHTML({ folio, contact_name, materials, required_date, modoPrueba, realName, realEmail }) {
  const rows = (materials || []).map(m => `
    <tr>
      <td style="padding:8px 10px;border:1px solid #E5E7EB;color:#333">${escapeHtml(m.material_name)}</td>
      <td style="padding:8px 10px;border:1px solid #E5E7EB;text-align:right;color:#333">${m.quantity}</td>
      <td style="padding:8px 10px;border:1px solid #E5E7EB;color:#333">${escapeHtml(m.unit || "")}</td>
    </tr>`).join("");
  return `
  <div style="font-family:Montserrat,Arial,sans-serif;max-width:560px;margin:0 auto">
    <div style="background:${BID_NAVY};padding:18px;border-radius:12px 12px 0 0">
      <span style="color:${BID_GOLD};font-weight:800;letter-spacing:1px;font-size:18px">BID</span>
      <span style="color:#fff;font-size:12px;margin-left:8px">Soluciones Integrales</span>
    </div>
    <div style="background:#fff;padding:20px;border:1px solid #eee;border-top:none;border-radius:0 0 12px 12px">
      ${modoPrueba ? `<div style="background:#FEE2E2;border:1px solid #F87171;border-radius:10px;padding:12px;margin:0 0 14px"><p style="margin:0;font-size:13px;color:#991B1B"><strong>⚠️ MODO PRUEBA</strong></p><p style="margin:4px 0 0;font-size:12px;color:#991B1B">Este correo se habría enviado a <strong>${escapeHtml(realName || "")}</strong> &lt;${escapeHtml(realEmail || "")}&gt;. Se redirigió a tu correo para revisión. No se notificó al proveedor.</p></div>` : ""}
      <p style="font-size:15px;color:#333;line-height:1.5;margin:0 0 6px">Hola <strong>${escapeHtml(contact_name || "estimado proveedor")}</strong>,</p>
      <p style="font-size:14px;color:#333;line-height:1.5;margin:0 0 14px">Tenemos una solicitud de cotización de materiales. Folio: <strong>${escapeHtml(folio)}</strong>.</p>
      <table style="width:100%;border-collapse:collapse;margin:14px 0;font-size:13px">
        <thead>
          <tr style="background:#F1F5F9">
            <th style="text-align:left;padding:8px 10px;border:1px solid #E5E7EB;color:${BID_NAVY}">Material</th>
            <th style="text-align:right;padding:8px 10px;border:1px solid #E5E7EB;color:${BID_NAVY}">Cantidad</th>
            <th style="text-align:left;padding:8px 10px;border:1px solid #E5E7EB;color:${BID_NAVY}">Unidad</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <div style="background:#FFF8E6;border:1px solid ${BID_GOLD};border-radius:10px;padding:12px;margin:14px 0">
        <p style="margin:0;font-size:13px;color:#333"><strong>Fecha requerida:</strong> ${required_date || "(a definir)"}</p>
      </div>
      <p style="font-size:14px;color:#333;line-height:1.5;margin:14px 0 6px"><strong>Te pedimos:</strong> precio unitario de costo, disponibilidad y tiempo de entrega.</p>
      <p style="font-size:13px;color:#666;margin:8px 0">Responde a este correo con tu cotización. Gracias por tu tiempo.</p>
      <p style="font-size:11px;color:#999;text-align:center;margin:18px 0 0">BID Soluciones Integrales · ${escapeHtml(folio)}</p>
    </div>
  </div>`;
}

export function buildWhatsAppMensaje({ folio, contact_name, materials, required_date }) {
  const lines = (materials || []).map(m => `• ${m.material_name} — ${m.quantity} ${m.unit || ""}`).join("\n");
  return `Hola ${contact_name || ""}, soy de BID Soluciones Integrales. 🏗️\n\nSolicitud de cotización de materiales · Folio ${folio}\n\nNecesito para el ${required_date || "(a definir)"}:\n${lines}\n\nMe puedes dar: precio unitario de costo, disponibilidad y tiempo de entrega?\n\nGracias!`;
}

function escapeHtml(s) {
  return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Lógica principal: genera solicitudes (una por proveedor) para un proyecto.
// force=true ignora el monto mínimo (disparo manual).
export async function generarSolicitudesLogic(base44, { project_id, order_id, force, actor_name }) {
  const sr = base44.asServiceRole;

  // Resolver proyecto
  let project = null;
  if (project_id) project = await sr.entities.OpProject.get(project_id).catch(() => null);
  else if (order_id) {
    const ps = await sr.entities.OpProject.filter({ order_id }).catch(() => []);
    project = (ps && ps[0]) || null;
    if (project) project_id = project.id;
  }
  if (!project) return { skipped: true, reason: "no_project" };

  // Materiales del proyecto (excluye cancelados)
  const mats = await sr.entities.OpMaterial.filter({ project_id }).catch(() => []);
  const activos = (mats || []).filter(m => m.material && m.status !== "cancelado");
  if (!activos.length) return { skipped: true, reason: "no_materials" };

  // Total estimado de materiales
  const total = activos.reduce((a, m) => a + (Number(m.cost_estimated) || 0) * (Number(m.quantity) || 1), 0);

  // Monto mínimo configurable
  const settings = (await sr.entities.OpSettings.list().catch(() => []))[0] || {};
  const montoMin = Number(settings.solicitar_materiales_monto_min) || 2000;
  if (!force && total < montoMin) return { skipped: true, reason: "monto_min", total, monto_min: montoMin };

  // Proveedores + historial de precios + vínculos de catálogo (sin precios)
  const suppliers = await sr.entities.Supplier.list(500).catch(() => []);
  const precios = await sr.entities.PrecioProveedor.list(2000).catch(() => []);
  const vinculos = await sr.entities.ProveedorMaterial.list(2000).catch(() => []);

  // Idempotencia: no duplicar solicitudes ya existentes para este proyecto
  const existing = await sr.entities.SolicitudCotizacionProveedor.filter({ project_id }).catch(() => []);
  const existingSupplierIds = new Set((existing || []).map(s => s.supplier_id));

  // Agrupar materiales por proveedor
  const bySupplier = new Map();
  const sinProveedor = [];
  const required_date = project.start_date || project.actual_start || "";
  for (const m of activos) {
    const matched = matchSuppliersForMaterial(m.material, suppliers, precios, vinculos);
    if (!matched.length) {
      sinProveedor.push({ material_name: m.material, quantity: m.quantity, unit: m.unit || "", op_material_id: m.id, estimated_cost: Number(m.cost_estimated) || 0 });
      continue;
    }
    for (const s of matched) {
      if (!bySupplier.has(s.id)) bySupplier.set(s.id, { supplier: s, materials: [] });
      bySupplier.get(s.id).materials.push({
        material_name: m.material, quantity: m.quantity, unit: m.unit || "",
        required_date, op_material_id: m.id, material_id: "",
        estimated_cost: Number(m.cost_estimated) || 0,
        quoted_price: 0, disponibilidad: "", tiempo_entrega: "", elegido: false,
      });
    }
  }

  // Crear solicitudes + enviar correo automático
  const { prefix, start } = await nextFolioBase(sr);
  let n = 0;
  let preview = null;
  const created = [];
  for (const [sid, group] of bySupplier) {
    if (existingSupplierIds.has(sid)) continue;
    const folio = `${prefix}-${String(start + n).padStart(2, "0")}`;
    n++;
    const totalEst = group.materials.reduce((a, m) => a + (m.estimated_cost * m.quantity), 0);
    const rec = await sr.entities.SolicitudCotizacionProveedor.create({
      project_id, order_id: project.order_id || order_id || "",
      folio, supplier_id: sid, supplier_name: group.supplier.name,
      supplier_contact_name: group.supplier.contact_name || "",
      supplier_email: group.supplier.email || "",
      supplier_phone: group.supplier.phone || "",
      supplier_category: group.supplier.category || "",
      materials: group.materials,
      status: "pendiente", email_sent: false, whatsapp_sent: false,
      total_estimado: totalEst, total_cotizado: 0,
      created_by_name: actor_name || "",
    });
    // Correo automático al proveedor (si tiene email). Modo prueba redirige al admin.
    if (group.supplier.email) {
      try {
        const modoPrueba = settings.solicitar_materiales_modo_prueba !== false;
        const correoPrueba = settings.solicitar_materiales_correo_prueba || "mantenimientosbid@gmail.com";
        const realEmail = group.supplier.email;
        const destEmail = modoPrueba ? correoPrueba : realEmail;
        const subjectBase = `Solicitud de cotización ${folio} – BID Soluciones Integrales`;
        const subject = modoPrueba ? `[PRUEBA] ${subjectBase}` : subjectBase;
        const html = buildEmailSolicitudHTML({ folio, contact_name: group.supplier.contact_name, materials: group.materials, required_date, modoPrueba, realName: group.supplier.name, realEmail });
        await sendGmail(base44, {
          to: destEmail,
          subject,
          html,
          plainText: buildWhatsAppMensaje({ folio, contact_name: group.supplier.contact_name, materials: group.materials, required_date }),
        });
        await sr.entities.SolicitudCotizacionProveedor.update(rec.id, { email_sent: true, sent_at: new Date().toISOString(), status: "enviada" });
        rec.email_sent = true; rec.status = "enviada";
        if (modoPrueba && !preview) preview = { subject, html, to: destEmail, realName: group.supplier.name, realEmail };
      } catch (e) {
        console.log("[solicitudCotizacion] email fail:", e?.message || e);
      }
    }
    created.push(rec);
  }

  return { created, sinProveedor, total, monto_min: montoMin, skipped: false, preview };
}