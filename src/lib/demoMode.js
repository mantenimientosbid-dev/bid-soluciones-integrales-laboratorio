import { appParams } from "@/lib/app-params";

// MODO DEMO — activado con ?demo=1 en la URL.
// Garantiza CERO persistencia en backend: intercepta escrituras de entidades,
// funciones que mutan e integraciones que guardan, devolviendo respuestas
// simuladas para que la UI avance sin tocar el servidor.
//
// Persistencia visual en sesión: las escrituras simuladas se acumulan en un
// overlay local (en memoria) que se aplica sobre las lecturas reales, así los
// movimientos "se pegan" durante la sesión de demo. Al recargar, todo vuelve
// al estado real. Las lecturas (list/filter/get y funciones get*) pasan sin
// alterar → se ven los montos, procesos y operaciones reales.

// Usuario demo: arquitecto virtual para que la demo no dependa de sesión real.
export const DEMO_USER = {
  id: "demo-arq",
  full_name: "Arquitecto Demo",
  email: "demo@bid.local",
  role: "arquitecto",
};

export function isDemoMode() {
  try {
    if (typeof window === "undefined") return false;
    return new URLSearchParams(window.location.search).get("demo") === "1";
  } catch {
    return false;
  }
}

const WRITE_ENTITY_OPS = new Set([
  "create", "update", "delete",
  "bulkCreate", "bulkUpdate", "updateMany", "deleteMany",
]);

const READ_OVERLAY_OPS = new Set(["list", "filter", "get"]);

function ts() { return new Date().toISOString(); }
function demoId() { return "demo-" + Date.now() + "-" + Math.random().toString(36).slice(2, 6); }

let blockedCount = 0;
export function notifyDemoBlocked(label) {
  blockedCount++;
  try {
    window.dispatchEvent(new CustomEvent("demo-blocked", { detail: { label, count: blockedCount } }));
  } catch {}
}

// ---- Overlay store (en memoria, por sesión de la pestaña) ----
// entityName -> { created: Map(id->record), updated: Map(id->partial), deleted: Set(id) }
const demoStore = {};
function storeFor(name) {
  return demoStore[name] || (demoStore[name] = { created: new Map(), updated: new Map(), deleted: new Set() });
}

function mockEntityWrite(op, entityName, args) {
  notifyDemoBlocked(`${op} ${entityName}`);
  const s = storeFor(entityName);
  switch (op) {
    case "create": {
      const rec = { id: demoId(), created_date: ts(), updated_date: ts(), created_by_id: "demo", ...(args[0] || {}) };
      s.created.set(rec.id, rec);
      return rec;
    }
    case "update": {
      const id = args[0];
      const data = args[1] || {};
      if (s.created.has(id)) {
        const merged = { ...s.created.get(id), ...data, updated_date: ts() };
        s.created.set(id, merged);
        return merged;
      }
      const merged = { ...(s.updated.get(id) || {}), ...data, id, updated_date: ts() };
      s.updated.set(id, merged);
      return { id, ...data };
    }
    case "delete": {
      const id = args[0];
      s.deleted.add(id);
      s.created.delete(id);
      s.updated.delete(id);
      return { id, deleted: true };
    }
    case "bulkCreate": {
      return (args[0] || []).map((x) => {
        const rec = { id: demoId(), created_date: ts(), updated_date: ts(), created_by_id: "demo", ...x };
        s.created.set(rec.id, rec);
        return rec;
      });
    }
    case "bulkUpdate": {
      return (args[0] || []).map((x) => {
        if (!x || !x.id) return x;
        const data = { ...x };
        delete data.id;
        if (s.created.has(x.id)) {
          const merged = { ...s.created.get(x.id), ...data, updated_date: ts() };
          s.created.set(x.id, merged);
          return merged;
        }
        const merged = { ...(s.updated.get(x.id) || {}), ...data, id: x.id, updated_date: ts() };
        s.updated.set(x.id, merged);
        return { ...x, updated_date: ts() };
      });
    }
    case "updateMany":
      return { matched: 1, modified: 1 };
    case "deleteMany":
      return { deleted: 1 };
    default:
      return {};
  }
}

// Aplica overlay sobre resultados de lectura (list/filter).
function overlayArray(entityName, res) {
  const s = demoStore[entityName];
  if (!s || (s.created.size === 0 && s.updated.size === 0 && s.deleted.size === 0)) return res;
  const isArr = Array.isArray(res);
  const arr = isArr ? res : res && Array.isArray(res.data) ? res.data : null;
  if (!arr) return res;
  let out = arr.filter((r) => r && r.id !== undefined && !s.deleted.has(r.id));
  out = out.map((r) => (s.updated.has(r.id) ? { ...r, ...s.updated.get(r.id) } : r));
  const existingIds = new Set(out.map((r) => r.id));
  for (const [id, rec] of s.created) if (!existingIds.has(id)) out.push(rec);
  return isArr ? out : { ...res, data: out };
}

const SAMPLE_TRANSCRIPTION =
  "Necesito impermeabilizar una terraza de 40 metros cuadrados, tiene algunas grietas, hay que limpiar bien la superficie, aplicar el impermeabilizante y dejar un acabado limpio.";

function mockBidaiAnalizar() {
  notifyDemoBlocked("bidaiAnalizar");
  return {
    report_id: "demo-report",
    stages: [
      { name: "Preparación", description: "Limpieza y protección de áreas adyacentes", duration_days: 1, hours_estimated: 4, priority: "media" },
      { name: "Impermeabilización", description: "Aplicación del sistema impermeabilizante", duration_days: 2, hours_estimated: 12, priority: "alta" },
      { name: "Acabados", description: "Limpieza final y revisión", duration_days: 1, hours_estimated: 3, priority: "baja" },
    ],
    materials: [
      { name: "Impermeabilizante", quantity: 4, unit: "galón", cost: 850, source: "estimado_ia" },
      { name: "Resan epoxy", quantity: 2, unit: "piezas", cost: 320, source: "estimado_ia" },
    ],
    crew: [{ specialty: "Oficial", count: 1, profile_label: "Oficial impermeabilizador" }],
    suggested_labor_cost: 1800,
    estimated_hours_total: 19,
    learning_note: "Modo demo: estimación de muestra, no se guarda.",
  };
}

function mockCotizarPorVoz(args) {
  notifyDemoBlocked("cotizarPorVoz");
  const clientName = args?.client_name || "cliente";
  const svcType = args?.service_type || "mantenimiento_general";
  const svcLabel = ({
    plomeria: "plomería", electricidad: "electricidad", pintura: "pintura",
    impermeabilizacion: "impermeabilización", carpinteria: "carpintería",
    cerrajeria: "cerrajería", mantenimiento_general: "mantenimiento general",
  })[svcType] || "mantenimiento general";

  const stages = [
    {
      title: "Diagnóstico y preparación",
      description: "Revisión del área, identificación de la causa y preparación de la zona de trabajo.",
      bullets: ["Inspección visual del área afectada", "Identificación de causa raíz", "Protección de muebles y áreas adyacentes", "Limpieza inicial de la superficie"],
    },
    {
      title: "Reparación y tratamiento",
      description: "Ejecución de la reparación con materiales de primera y técnicas certificadas.",
      bullets: ["Resane de fisuras y daños", "Aplicación del sistema / material principal", "Sellado de juntas y uniones", "Verificación de estanqueidad y acabados"],
    },
    {
      title: "Acabados y entrega",
      description: "Detalle final, limpieza y revisión con el cliente.",
      bullets: ["Limpieza final del área", "Retiro de escombros y materiales", "Pruebas de funcionamiento", "Revisión y firma de conformidad con el cliente"],
    },
  ];
  const materials = [
    { name: "Material principal del sistema", quantity: 4, unit: "galón", cost: 850, source: "estimado_ia" },
    { name: "Sellador de grietas", quantity: 2, unit: "pieza", cost: 320, source: "estimado_ia" },
    { name: "Resan epoxy", quantity: 2, unit: "pieza", cost: 280, source: "estimado_ia" },
    { name: "Rodillo y brocha", quantity: 1, unit: "pieza", cost: 180, source: "estimado_ia" },
  ];
  const materialsTotal = materials.reduce((s, m) => s + m.cost * m.quantity, 0);
  const labor = 4800;
  const subtotal = Math.round((materialsTotal + labor) * 100) / 100;

  return {
    cotizacion_id: "demo-cot",
    folio: "DEMO-0001",
    token: "demo-token",
    html: `<div style="padding:32px;font-family:sans-serif;color:#013144;max-width:680px;margin:auto">
      <h1 style="font-size:22px;border-bottom:3px solid #FFCC16;padding-bottom:8px">Cotización ${"DEMO-0001"}</h1>
      <p style="color:#6B7280">Cliente: <strong>${clientName}</strong> · Servicio: ${svcLabel}</p>
      <p>Estimado(a) ${clientName}, es un gusto presentarle la siguiente propuesta económica para los trabajos de ${svcLabel} en su propiedad. En BID Soluciones Integrales nos comprometemos a ofrecer un servicio de alta calidad, con personal certificado y materiales de primera.</p>
      <h2 style="font-size:16px;margin-top:20px">Descripción del trabajo</h2>
      <p>Servicio integral de ${svcLabel} incluyendo diagnóstico, reparación, tratamiento y acabados finales.</p>
      ${stages.map(s => `<div style="margin-top:16px"><h3 style="font-size:14px;color:#013144">${s.title}</h3><p style="color:#6B7280;font-size:13px">${s.description}</p><ul>${s.bullets.map(b => `<li style="font-size:13px">✓ ${b}</li>`).join("")}</ul></div>`).join("")}
      <h2 style="font-size:16px;margin-top:24px">Materiales y costos</h2>
      <table style="width:100%;border-collapse:collapse;margin-top:8px">
        <tr style="background:#F8FAFC"><th style="text-align:left;padding:6px;border:1px solid #E5E7EB">Material</th><th style="padding:6px;border:1px solid #E5E7EB">Cant.</th><th style="padding:6px;border:1px solid #E5E7EB">Costo</th></tr>
        ${materials.map(m => `<tr><td style="padding:6px;border:1px solid #E5E7EB">${m.name}</td><td style="text-align:center;padding:6px;border:1px solid #E5E7EB">${m.quantity} ${m.unit}</td><td style="text-align:right;padding:6px;border:1px solid #E5E7EB">$${(m.cost*m.quantity).toLocaleString("es-MX")}</td></tr>`).join("")}
      </table>
      <p style="margin-top:16px;font-size:14px">Mano de obra: <strong>$${labor.toLocaleString("es-MX")}</strong></p>
      <p style="font-size:18px;font-weight:800;margin-top:8px">Subtotal: $${subtotal.toLocaleString("es-MX")}</p>
      <p style="margin-top:24px;color:#6B7280;font-size:11px">Modo demostrativo — esta cotización no se guardó en la base de datos. Vigencia 7 días.</p>
    </div>`,
    file_name: "demo-cotizacion.html",
    service_description: `Servicio integral de ${svcLabel} incluyendo diagnóstico, reparación, tratamiento y acabados finales según lo descrito en la nota de voz.`,
    ai_intro: `Estimado(a) ${clientName}, es un gusto presentarle la siguiente propuesta económica para los trabajos de ${svcLabel} en su propiedad. En BID Soluciones Integrales nos comprometemos a ofrecer un servicio de alta calidad, con personal certificado y materiales de primera.`,
    stages,
    materials,
    materials_total: materialsTotal,
    suggested_labor_cost: labor,
    estimated_hours: 26,
    subtotal,
    service_type: svcType,
  };
}

const FN_MOCKS = {
  bidaiAnalizar: mockBidaiAnalizar,
  cotizarPorVoz: mockCotizarPorVoz,
  bidaiGenerarCotizacion: () => {
    notifyDemoBlocked("bidaiGenerarCotizacion");
    return { cotizacion_id: "demo-cot", folio: "DEMO-0002", token: "demo-token", html: "<div>Cotización demo</div>", file_name: "demo.html", subtotal: 5200, total: 5200 };
  },
  bidaiDesglosarEtapa: () => {
    notifyDemoBlocked("bidaiDesglosarEtapa");
    return { steps: ["Paso demo 1", "Paso demo 2"], tools: ["Herramienta demo"], materials: [{ name: "Material demo", quantity: 1, unit: "pieza", cost: 100 }] };
  },
  generarRecibo: (args) => {
    notifyDemoBlocked("generarRecibo");
    const amt = Number(args?.amount || 5000);
    const rate = Number(args?.iva_rate || 0);
    const iva = Math.round(amt * (rate / 100) * 100) / 100;
    const total = Math.round((amt + iva) * 100) / 100;
    return {
      document_id: "demo-doc-rec",
      folio: "REC-DEMO-01",
      token: "demo-rec-token",
      doc_type: "recibo",
      file_name: "demo-recibo.pdf",
      html: `<div style="padding:32px;font-family:sans-serif;color:#013144;max-width:680px;margin:auto">
        <h1 style="font-size:22px;border-bottom:3px solid #FFCC16;padding-bottom:8px">Recibo de pago REC-DEMO-01</h1>
        <p>Concepto: <strong>${args?.payment_concept || "Abono"}</strong></p>
        <p>Monto: $${amt.toLocaleString("es-MX")} · IVA ${rate}%: $${iva.toLocaleString("es-MX")}</p>
        <p style="font-size:18px;font-weight:800">Total: $${total.toLocaleString("es-MX")}</p>
        <p style="color:#6B7280;font-size:11px;margin-top:24px">Modo demostrativo — no se guardó en la base de datos.</p>
      </div>`,
    };
  },
  generarCronograma: () => {
    notifyDemoBlocked("generarCronograma");
    return {
      document_id: "demo-doc-crg",
      folio: "CRG-DEMO-01",
      token: "demo-crg-token",
      doc_type: "cronograma",
      file_name: "demo-cronograma.pdf",
      html: `<div style="padding:32px;font-family:sans-serif;color:#013144;max-width:680px;margin:auto">
        <h1 style="font-size:22px;border-bottom:3px solid #FFCC16;padding-bottom:8px">Cronograma CRG-DEMO-01</h1>
        <p>Avance: <strong>45%</strong> · 2 de 4 etapas completadas</p>
        <ul style="margin-top:12px">
          <li>Preparación — 20 jul → 22 jul (Hecha)</li>
          <li>Reparación — 23 jul → 28 jul (Hecha)</li>
          <li>Aplicación — 29 jul → 05 ago (En curso)</li>
          <li>Acabados — 06 ago → 10 ago (Pendiente)</li>
        </ul>
        <p style="color:#6B7280;font-size:11px;margin-top:24px">Modo demostrativo — no se guardó en la base de datos.</p>
      </div>`,
    };
  },
  generarReporteAvance: () => {
    notifyDemoBlocked("generarReporteAvance");
    return {
      document_id: "demo-doc-ra",
      folio: "RA-DEMO-01",
      token: "demo-ra-token",
      doc_type: "reporte_avance",
      file_name: "demo-reporte-avance.pdf",
      html: `<div style="padding:32px;font-family:sans-serif;color:#013144;max-width:680px;margin:auto">
        <h1 style="font-size:22px;border-bottom:3px solid #FFCC16;padding-bottom:8px">Reporte de avance RA-DEMO-01</h1>
        <p>Avance físico: <strong>45%</strong> · Pagado: <strong>50%</strong></p>
        <p style="color:#6B7280;font-size:11px;margin-top:24px">Modo demostrativo — no se guardó en la base de datos.</p>
      </div>`,
    };
  },
  generarSolicitudExtra: () => {
    notifyDemoBlocked("generarSolicitudExtra");
    return {
      document_id: "demo-sol",
      folio: "AP-DEMO-01",
      token: "demo-sol-token",
      doc_type: "solicitud_extra",
      file_name: "demo-solicitud.pdf",
      status: "pendiente",
      html: `<div style="padding:32px;font-family:sans-serif;color:#013144;max-width:680px;margin:auto">
        <h1 style="font-size:22px;border-bottom:3px solid #FFCC16;padding-bottom:8px">Solicitud de aprobación AP-DEMO-01</h1>
        <p>Trabajo extra: <strong>$5,200.00 MXN</strong></p>
        <p style="color:#6B7280;font-size:11px;margin-top:24px">Modo demostrativo — no se guardó en la base de datos.</p>
      </div>`,
    };
  },
  getSolicitudExtraPublic: () => ({
    folio: "AP-DEMO-01", client_name: "Cliente Demo", status: "pendiente",
    total: 5200, subtotal: 4483, iva: 717, iva_rate: 16, dias_impacto: 2,
    fecha_limite: "2026-08-09", hallazgo: "Demo: humedad en muro al retirar azulejo.",
    stages: [{ title: "Reparar humedad", description: "Tratamiento y sellado", duration_days: 2 }],
    materials: [{ name: "Impermeabilizante", quantity: 2, unit: "galón", cost: 850 }],
    authorized_by: "", authorized_at: "", rejected_reason: "",
    html: "<div style='padding:32px;font-family:sans-serif;color:#013144'><h1 style='border-bottom:3px solid #FFCC16;padding-bottom:8px'>Solicitud de aprobación AP-DEMO-01</h1><p>Trabajo extra: $5,200.00</p><p style='color:#6B7280;font-size:11px;margin-top:24px'>Modo demostrativo.</p></div>",
    file_name: "demo-solicitud.pdf",
  }),
  responderSolicitudExtra: () => {
    notifyDemoBlocked("responderSolicitudExtra");
    return { ok: true, status: "autorizada", folio: "AP-DEMO-01" };
  },
  generarConfirmacionServicio: () => {
    notifyDemoBlocked("generarConfirmacionServicio");
    return {
      folio: "CS-DEMO-01", token: "demo-conf-token",
      doc_type: "confirmacion_servicio", status: "activa",
      file_name: "demo-confirmacion.pdf",
      html: `<div style="padding:32px;font-family:sans-serif;color:#013144;max-width:680px;margin:auto">
        <h1 style="font-size:22px;border-bottom:3px solid #FFCC16;padding-bottom:8px">Confirmación de servicio</h1>
        <p>Servicio: <strong>Plomería</strong> · 2026-08-15 10:00</p>
        <p style="color:#6B7280;font-size:11px;margin-top:24px">Modo demostrativo — no se guardó en la base de datos.</p>
      </div>`,
    };
  },
  getConfirmacionPublic: () => ({
    folio: "CS-DEMO-01", client_name: "Cliente Demo", status: "activa",
    service_name: "Plomería", service_date: "2026-08-15", service_time: "10:00",
    service_address: "Av. Demo 123", technician_name: "Técnico Demo",
    amount: 2500, iva_rate: 16, iva_amount: 345, total: 2500,
    current_stage: 1, reschedule_count: 0, token: "demo-conf-token",
    doc_type: "confirmacion_servicio", file_name: "demo-confirmacion.pdf",
    html: `<div style="padding:32px;font-family:sans-serif;color:#013144">
      <h1 style="font-size:22px;border-bottom:3px solid #FFCC16;padding-bottom:8px">Confirmación de servicio</h1>
      <p>Servicio: <strong>Plomería</strong> · 2026-08-15 10:00</p>
      <p style="color:#6B7280;font-size:11px;margin-top:24px">Modo demostrativo.</p>
    </div>`,
  }),
  generarMensajePostServicio: () => {
    notifyDemoBlocked("generarMensajePostServicio");
    return {
      folio: "PS-DEMO-01", token: "demo-ps-token",
      doc_type: "mensaje_post_servicio", status: "enviado",
      file_name: "demo-post-servicio.pdf",
      html: `<div style="padding:32px;font-family:sans-serif;color:#013144;max-width:680px;margin:auto">
        <h1 style="font-size:22px;border-bottom:3px solid #FFCC16;padding-bottom:8px">Mensaje post-servicio</h1>
        <p>Servicio: <strong>Plomería</strong> · Completado el 2026-08-01</p>
        <p style="color:#6B7280;font-size:11px;margin-top:24px">Modo demostrativo — no se guardó en la base de datos.</p>
      </div>`,
    };
  },
  getMensajePostServicioPublic: () => ({
    folio: "PS-DEMO-01", client_name: "Cliente Demo", status: "enviado",
    service_name: "Plomería", service_date: "2026-08-01", completed_at: "2026-08-01T12:00:00Z",
    technician_name: "Técnico Demo",
    work_items: [{ title: "Reparación de fuga en tubería", description: "" }, { title: "Reemplazo de valvula", description: "" }],
    evidence_photos: [],
    preventive_recommendation: "Recomendamos revisar la instalación hidráulica en 6 meses para prevenir fugas ocultas.",
    recommendation_months: 6,
    token: "demo-ps-token",
    doc_type: "mensaje_post_servicio", file_name: "demo-post-servicio.pdf",
    html: `<div style="padding:32px;font-family:sans-serif;color:#013144">
      <h1 style="font-size:22px;border-bottom:3px solid #FFCC16;padding-bottom:8px">Mensaje post-servicio</h1>
      <p>Servicio: <strong>Plomería</strong> · Completado el 2026-08-01</p>
      <p style="color:#6B7280;font-size:11px;margin-top:24px">Modo demostrativo.</p>
    </div>`,
  }),
  generarReporteTecnico: () => {
    notifyDemoBlocked("generarReporteTecnico");
    return {
      folio: "RT-DEMO-01", token: "demo-rt-token",
      doc_type: "reporte_tecnico", status: "generado",
      file_name: "demo-reporte-tecnico.pdf",
      html: `<div style="padding:32px;font-family:sans-serif;color:#013144;max-width:680px;margin:auto">
        <h1 style="font-size:22px;border-bottom:3px solid #FFCC16;padding-bottom:8px">Reporte técnico</h1>
        <p>Folio: <strong>RT-DEMO-01</strong> · Inspector: <strong>Arquitecto Demo</strong></p>
        <p>Diagnóstico: Se revisaron instalaciones hidráulicas y eléctricas. Se detectaron 2 hallazgos críticos.</p>
        <p style="color:#6B7280;font-size:11px;margin-top:24px">Modo demostrativo — no se guardó en la base de datos.</p>
      </div>`,
    };
  },
  getDocumentoPublic: () => ({
    folio: "DEMO-DOC", doc_type: "recibo", client_name: "Cliente Demo",
    html: "<div style='padding:32px;font-family:sans-serif'><h1>Documento demo BID</h1><p>Modo demostrativo.</p></div>",
    file_name: "demo.pdf",
  }),
  getDocumentosProyecto: () => ({ documents: [] }),
};

// Funciones get* son de lectura → se permiten (datos reales para la demo),
// EXCEPTO las listadas aquí que se fuerzan para que la demo muestre la
// interfaz del arquitecto sin depender de sesión/auth real.
const FN_FORCE_MOCK = {
  getObraAccess: () => ({ canAccess: true, role: "arquitecto" }),
  bidaiAnalizar: () => ({
    report_id: "demo-bidai-report",
    stages: [
      { name: "Preparación y protección de áreas", description: "Cubrir muebles y delimitar zona de trabajo", duration_days: 1, hours_estimated: 4, priority: "media" },
      { name: "Reparación de fisuras y limpieza", description: "Sellado de grietas y limpieza de la superficie", duration_days: 1, hours_estimated: 6, priority: "alta" },
      { name: "Aplicación de impermeabilizante", description: "Dos manos de membrana impermeabilizante", duration_days: 2, hours_estimated: 12, priority: "urgente" },
      { name: "Acabado y revisión final", description: "Detalle final y prueba de estanqueidad", duration_days: 1, hours_estimated: 4, priority: "media" },
    ],
    materials: [
      { name: "Membrana impermeabilizante", quantity: 4, unit: "bolsa", cost: 850, source: "estimado_ia" },
      { name: "Sellador de grietas", quantity: 2, unit: "pieza", cost: 220, source: "estimado_ia" },
      { name: "Rodillo y brocha", quantity: 1, unit: "pieza", cost: 180, source: "estimado_ia" },
    ],
    crew: [
      { specialty: "impermeabilizacion", count: 2, profile_label: "Impermeabilizador" },
      { specialty: "ayudante", count: 1, profile_label: "Ayudante" },
    ],
    suggested_labor_cost: 4800,
    estimated_hours_total: 26,
    learning_note: "",
  }),
  getDocumentoPublic: (args) => {
    const t = args?.token || "";
    if (t === "demo-rec-token") {
      return { folio: "REC-DEMO-01", doc_type: "recibo", client_name: "Cliente Demo",
        html: "<div style='padding:32px;font-family:sans-serif;color:#013144'><h1 style='border-bottom:3px solid #FFCC16;padding-bottom:8px'>Recibo de pago REC-DEMO-01</h1><p>Concepto: <strong>Anticipo 50%</strong></p><p style='font-size:18px;font-weight:800'>Total: $5,000.00</p><p style='color:#6B7280;font-size:11px;margin-top:24px'>Modo demostrativo.</p></div>",
        file_name: "demo-recibo.pdf" };
    }
    if (t === "demo-crg-token") {
      return { folio: "CRG-DEMO-01", doc_type: "cronograma", client_name: "Cliente Demo",
        html: "<div style='padding:32px;font-family:sans-serif;color:#013144'><h1 style='border-bottom:3px solid #FFCC16;padding-bottom:8px'>Cronograma CRG-DEMO-01</h1><p>Avance: <strong>45%</strong></p><ul><li>Preparación (Hecha)</li><li>Reparación (Hecha)</li><li>Aplicación (En curso)</li><li>Acabados (Pendiente)</li></ul><p style='color:#6B7280;font-size:11px;margin-top:24px'>Modo demostrativo.</p></div>",
        file_name: "demo-cronograma.pdf" };
    }
    if (t === "demo-ra-token") {
      return { folio: "RA-DEMO-01", doc_type: "reporte_avance", client_name: "Cliente Demo",
        html: "<div style='padding:32px;font-family:sans-serif;color:#013144'><h1 style='border-bottom:3px solid #FFCC16;padding-bottom:8px'>Reporte de avance RA-DEMO-01</h1><p>Avance físico: <strong>45%</strong> · Pagado: <strong>50%</strong></p><p style='color:#6B7280;font-size:11px;margin-top:24px'>Modo demostrativo.</p></div>",
        file_name: "demo-reporte-avance.pdf" };
    }
    return { folio: "DEMO-DOC", doc_type: "recibo", client_name: "Cliente Demo",
      html: "<div style='padding:32px;font-family:sans-serif'><h1>Documento demo BID</h1><p>Modo demostrativo.</p></div>",
      file_name: "demo.pdf" };
  },
  getArquitectoDashboard: () => ({
    access: { role: "arquitecto", name: "Arquitecto Demo" },
    counts: { activos: 3, programados: 2, enRiesgo: 1 },
    breakdown: { material: 1, personal: 0, faltaAsignar: 1, riesgo: 1, alertas: 2 },
    projects: [
      { id: "demo-p1", title: "Impermeabilización de terraza - Casa Moral", client_name: "Familia Moral", status: "en_tiempo", progress: 45, city: "Mazatlán", start_date: "2026-07-20", end_date: "2026-08-10", hasAssignments: true, alertCount: 0, enRiesgo: false },
      { id: "demo-p2", title: "Pintura interior - Depto Centro", client_name: "R. Delgado", status: "riesgo", progress: 30, city: "Mazatlán", start_date: "2026-07-15", end_date: "2026-08-05", hasAssignments: true, alertCount: 2, enRiesgo: true },
      { id: "demo-p3", title: "Plomería - Residencia Isla", client_name: "G. Pinto", status: "programado", progress: 0, city: "Culiacán", start_date: "2026-08-01", end_date: "2026-08-12", hasAssignments: false, alertCount: 0, enRiesgo: false },
    ],
  }),
};

export function shouldAllowFunction(name) {
  return typeof name === "string" && name.startsWith("get");
}

export function mockFunctionInvoke(name, args) {
  const fn = FN_MOCKS[name];
  if (fn) return fn(args);
  notifyDemoBlocked(name);
  return { data: {} };
}

const INTEGRATION_MOCKS = {
  UploadFile: () => { notifyDemoBlocked("UploadFile"); return { file_url: "https://demo.bid/audio-demo.webm" }; },
  TranscribeAudio: () => SAMPLE_TRANSCRIPTION,
  GenerateImage: () => { notifyDemoBlocked("GenerateImage"); return { url: "https://demo.bid/img.png" }; },
  GenerateSpeech: () => { notifyDemoBlocked("GenerateSpeech"); return { url: "https://demo.bid/audio.mp3" }; },
  GenerateVideo: () => { notifyDemoBlocked("GenerateVideo"); return { url: "https://demo.bid/video.mp4" }; },
  SendEmail: () => { notifyDemoBlocked("SendEmail"); return { success: true }; },
  UploadPrivateFile: () => { notifyDemoBlocked("UploadPrivateFile"); return { file_uri: "demo://file" }; },
};

function proxyEntity(ent, entityName) {
  return new Proxy(ent, {
    get(t, op) {
      const fn = t[op];
      if (typeof fn !== "function") return fn;
      if (WRITE_ENTITY_OPS.has(op)) {
        return (...args) => Promise.resolve(mockEntityWrite(op, entityName, args));
      }
      if (op === "get") {
        return async (id, ...rest) => {
          if (!appParams.token) {
            const s0 = demoStore[entityName];
            if (s0 && s0.created.has(id)) return s0.created.get(id);
            return null;
          }
          const s = demoStore[entityName];
          if (s && s.deleted.has(id)) return null;
          if (s && s.created.has(id)) return s.created.get(id);
          const real = await fn.call(t, id, ...rest);
          if (real && s && s.updated.has(id)) return { ...real, ...s.updated.get(id) };
          return real;
        };
      }
      if (op === "list" || op === "filter") {
        return async (...args) => {
          if (!appParams.token) return [];
          const real = await fn.apply(t, args);
          return overlayArray(entityName, real);
        };
      }
      return fn.bind(t);
    },
  });
}

export function wrapClientForDemo(client) {
  const entitiesProxy = new Proxy(client.entities, {
    get(target, prop) {
      const ent = target[prop];
      if (typeof ent !== "object" || ent === null) return ent;
      return proxyEntity(ent, String(prop));
    },
  });

  const functionsProxy = new Proxy(client.functions, {
    get(target, prop) {
      const fn = target[prop];
      if (prop === "invoke" && typeof fn === "function") {
        return async (name, payload) => {
          if (FN_FORCE_MOCK[name]) return FN_FORCE_MOCK[name](payload);
          // En demo sin sesión (sin token): no llamar al backend (evita 401/redirect).
          if (shouldAllowFunction(name)) {
            return appParams.token ? fn.call(target, name, payload) : {};
          }
          return mockFunctionInvoke(name, payload);
        };
      }
      return typeof fn === "function" ? fn.bind(target) : fn;
    },
  });

  const integrationsProxy = new Proxy(client.integrations, {
    get(target, prop) {
      const grp = target[prop];
      if (typeof grp !== "object" || grp === null) return grp;
      return new Proxy(grp, {
        get(t, method) {
          const fn = t[method];
          if (typeof fn !== "function") return fn;
          if (method in INTEGRATION_MOCKS) {
            return (...args) => Promise.resolve(INTEGRATION_MOCKS[method](...args));
          }
          return fn.bind(t);
        },
      });
    },
  });

  return new Proxy(client, {
    get(target, prop) {
      if (prop === "entities") return entitiesProxy;
      if (prop === "functions") return functionsProxy;
      if (prop === "integrations") return integrationsProxy;
      if (prop === "auth") {
        return new Proxy(target.auth, {
          get(a, k) {
            const fn = a[k];
            if (k === "me" && typeof fn === "function") {
              return () => Promise.resolve(DEMO_USER);
            }
            if (k === "isAuthenticated" && typeof fn === "function") {
              return () => Promise.resolve(true);
            }
            if (k === "updateMe" && typeof fn === "function") {
              return (...args) => { notifyDemoBlocked("auth.updateMe"); return Promise.resolve({ ...DEMO_USER, ...(args[0] || {}) }); };
            }
            if (k === "logout" && typeof fn === "function") {
              return () => { notifyDemoBlocked("auth.logout"); return Promise.resolve(); };
            }
            if (k === "redirectToLogin" && typeof fn === "function") {
              return () => { notifyDemoBlocked("auth.redirectToLogin"); };
            }
            return typeof fn === "function" ? fn.bind(a) : fn;
          },
        });
      }
      const v = target[prop];
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
}