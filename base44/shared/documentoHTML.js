// Generadores de HTML para RECIBO DE PAGO y CRONOGRAMA — usan el Design System
// oficial de BID (base44/shared/bidDesignSystem.js). NO inventan estilos: usan
// SOLO las clases del CSS compartido. Reusa amountToWords/formatDateMX de cotizacionHTML.
import { wrapBidDoc } from './bidDesignSystem.js';
import { amountToWords, formatDateMX, slugify } from './cotizacionHTML.js';

const money = (n) => "$" + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 });

// ── RECIBO DE PAGO (fam-comercial) ──────────────────────────────────────────
// Ligado al proyecto/orden. IVA es parámetro por documento (0% servicios, 16% obra).
export function buildReciboHTML(opts) {
  const {
    folio, fecha, clientName, clientPhone, projectTitle,
    paymentConcept, amount, ivaRate, ivaAmount, total,
    paymentMethod, status, saldoPendiente, notes, generatedByName,
  } = opts || {};

  const isPaid = (status || "pagado") === "pagado";
  const base = Math.round((Number(amount || 0) - Number(ivaAmount || 0)) * 100) / 100;
  const saldo = Number(saldoPendiente || 0);
  const totalLetras = amountToWords(Number(total || 0));

  const chip = isPaid
    ? `<span class="chip ok">Pagado</span>`
    : `<span class="chip warn">Saldo pendiente</span>`;

  const saldoRow = saldo > 0
    ? `<div class="row"><span class="k">Saldo pendiente</span><span class="v">${money(saldo)}</span></div>`
    : "";

  const notesBlock = notes
    ? `<div class="section"><div class="section-title">Notas</div>
        <div class="note">${notes}</div></div>`
    : "";

  const inner = `
    <div class="doc-titlebar">
      <div>
        <div class="doc-title">Recibo de pago</div>
      </div>
      <div class="meta-grid" style="text-align:right">
        <div class="meta-item"><span class="k">Folio</span><span class="v">${folio || ""}</span></div>
        <div class="meta-item"><span class="k">Fecha de pago</span><span class="v">${formatDateMX(fecha)}</span></div>
        <div class="meta-item"><span class="k">Forma de pago</span><span class="v">${paymentMethod || "—"}</span></div>
      </div>
    </div>

    <div class="section">
      <div class="party-block">
        <div class="to">Recibí de</div>
        <div class="name">${clientName || "Cliente"}</div>
        ${clientPhone ? `<div class="line">Tel: ${clientPhone}</div>` : ""}
        ${projectTitle ? `<div class="line">Proyecto: ${projectTitle}</div>` : ""}
      </div>
    </div>

    <div class="section">
      <div class="section-title">Concepto del pago</div>
      <div class="payment">
        <div class="concept">
          <div class="k">Concepto</div>
          <div class="v">${paymentConcept || "Abono"}</div>
          ${!isPaid ? `<div class="due">Saldo pendiente: ${money(saldo)}</div>` : ""}
        </div>
        <div class="amount">
          <div class="n">${money(total)}</div>
          <div class="m">MXN · ${chip}</div>
        </div>
      </div>
    </div>

    <div class="section">
      <div class="section-title">Resumen</div>
      <div class="summary">
        <div class="row"><span class="k">Base</span><span class="v">${money(base)}</span></div>
        <div class="row"><span class="k">IVA (${Number(ivaRate || 0)}%)</span><span class="v">${money(ivaAmount)}</span></div>
        ${saldoRow}
        <div class="row total"><span class="k">Total pagado</span><span class="v">${money(total)}</span></div>
        <div class="amount-words">${totalLetras}</div>
      </div>
    </div>

    ${notesBlock}

    <div class="section">
      <div class="section-title">Condiciones</div>
      <ul class="conditions">
        <li>Este recibo confirma la recepción del pago indicado por el concepto señalado.</li>
        <li>La vigencia del pago queda sujeta a la verificación de la transacción.</li>
        <li>Cualquier saldo pendiente se refleja en el resumen superior.</li>
      </ul>
    </div>

    <div class="sign-grid">
      <div class="sign"><div class="line"></div><div class="role">Recibió</div><div class="who">${generatedByName || "BID Soluciones Integrales"}</div></div>
      <div class="sign"><div class="line"></div><div class="role">Cliente</div><div class="who">${clientName || ""}</div></div>
    </div>
  `;

  return wrapBidDoc(inner, { family: "fam-comercial" });
}

// ── CRONOGRAMA (fam-proyectos) ──────────────────────────────────────────────
// Toma las ETAPAS REALES (OpStage). Doble ciego: NO incluye costos internos ni
// pago del técnico — solo nombre, fechas, estado, progreso y personal (rol/cantidad).
export function buildCronogramaHTML(opts) {
  const {
    folio, fecha, clientName, projectTitle,
    stages = [], progressPct, hechas, total: totalStages,
    endDate, team = [], nextMilestone,
    cronogramaStatus = "", bidSignedBy, bidSignedAt, bidSignatureUrl,
    clientSignedBy, clientSignedAt, clientSignatureUrl,
  } = opts || {};

  const pct = Math.max(0, Math.min(100, Math.round(Number(progressPct || 0))));

  const kpis = `
    <div class="grid-4">
      <div class="kpi accent">
        <span class="k">Avance</span>
        <span class="v">${pct}%</span>
        <span class="sub">General del proyecto</span>
      </div>
      <div class="kpi">
        <span class="k">Etapas completadas</span>
        <span class="v">${hechas || 0}/${totalStages || 0}</span>
        <span class="sub">Etapas finalizadas</span>
      </div>
      <div class="kpi">
        <span class="k">Fecha estimada de término</span>
        <span class="v" style="font-size:13pt">${endDate ? formatDateMX(endDate) : "Por definir"}</span>
        <span class="sub">Según cronograma</span>
      </div>
      <div class="kpi">
        <span class="k">Total de etapas</span>
        <span class="v">${totalStages || 0}</span>
        <span class="sub">Plan de trabajo</span>
      </div>
    </div>
  `;

  const tlItems = stages.map((s) => {
    const cls = s.status === "done" ? "done" : s.status === "active" ? "active" : "";
    const dateRange = [s.start_date, s.end_date].filter(Boolean).map(formatDateMX).join(" – ");
    const desc = [dateRange, s.progress != null ? `${Math.round(s.progress)}% completado` : ""].filter(Boolean).join(" · ");
    return `<div class="tl-item ${cls}">
      <div class="tl-date">${dateRange || "Por programar"}</div>
      <div class="tl-title">${s.name || "Etapa"}</div>
      <div class="tl-desc">${desc}</div>
    </div>`;
  }).join("");

  const teamBlock = team.length
    ? `<div class="section"><div class="section-title">Personal asignado</div>
        <div class="team">
          ${team.map(t => `<div class="team-row"><span class="role">${t.role}</span><span class="count">${t.count}</span></div>`).join("")}
        </div></div>`
    : "";

  const nextBlock = nextMilestone && nextMilestone.label
    ? `<div class="section"><div class="section-title">Próximo hito</div>
        <div class="next">
          <div class="icon">→</div>
          <div>
            <div class="k">Próximo hito</div>
            <div class="v">${nextMilestone.label}</div>
          </div>
          ${nextMilestone.date ? `<div class="date">${formatDateMX(nextMilestone.date)}</div>` : ""}
        </div></div>`
    : "";

  const statusChipMap = {
    borrador: `<span class="chip warn">Borrador</span>`,
    firmado_bid: `<span class="chip info">Firmado por BID</span>`,
    vigente: `<span class="chip ok">Vigente</span>`,
    reemplazado: `<span class="chip neutral">Reemplazado</span>`,
  };
  const statusChip = statusChipMap[cronogramaStatus] || "";

  const fmtFechaCorta = (iso) => {
    if (!iso) return "";
    try { return new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }); }
    catch (_) { return ""; }
  };

  const signBlock = `
    <div class="section">
      <div class="section-title">Firmas de conformidad</div>
      <div class="sign-grid">
        <div class="sign">
          ${bidSignatureUrl ? `<img src="${bidSignatureUrl}" alt="Firma BID" style="max-height:70px;max-width:200px;margin-bottom:6px" />` : `<div class="line"></div>`}
          <div class="role">Por BID — Responsable de obra</div>
          <div class="who">${bidSignedBy || ""}</div>
          ${bidSignedAt ? `<div class="muted" style="font-size:var(--fs-micro)">${fmtFechaCorta(bidSignedAt)}</div>` : ""}
        </div>
        <div class="sign">
          ${clientSignatureUrl ? `<img src="${clientSignatureUrl}" alt="Firma cliente" style="max-height:70px;max-width:200px;margin-bottom:6px" />` : `<div class="line"></div>`}
          <div class="role">Cliente — De conformidad</div>
          <div class="who">${clientSignedBy || ""}</div>
          ${clientSignedAt ? `<div class="muted" style="font-size:var(--fs-micro)">${fmtFechaCorta(clientSignedAt)}</div>` : ""}
        </div>
      </div>
    </div>`;

  const inner = `
    <div class="doc-titlebar">
      <div><div class="doc-title">Cronograma del proyecto</div>${statusChip}</div>
      <div class="meta-grid" style="text-align:right">
        <div class="meta-item"><span class="k">Folio</span><span class="v">${folio || ""}</span></div>
        <div class="meta-item"><span class="k">Fecha</span><span class="v">${formatDateMX(fecha)}</span></div>
        <div class="meta-item"><span class="k">Proyecto</span><span class="v" style="font-size:9pt">${projectTitle || ""}</span></div>
      </div>
    </div>

    <div class="section">
      <div class="party-block">
        <div class="to">Cliente</div>
        <div class="name">${clientName || "Cliente"}</div>
        ${projectTitle ? `<div class="line">${projectTitle}</div>` : ""}
      </div>
    </div>

    <div class="section">
      <div class="section-title">Indicadores</div>
      ${kpis}
    </div>

    <div class="section">
      <div class="section-title">Avance general</div>
      <div class="progress-wrap">
        <div class="progress"><span style="width:${pct}%"></span></div>
        <div class="progress-pct">${pct}%</div>
      </div>
    </div>

    <div class="section">
      <div class="section-title">Etapas del trabajo</div>
      <div class="timeline">${tlItems || '<div class="tl-desc">Sin etapas definidas.</div>'}</div>
    </div>

    ${teamBlock}
    ${nextBlock}
    ${signBlock}
  `;

  return wrapBidDoc(inner, { family: "fam-proyectos" });
}

export function reciboFileName(folio, clientName) {
  return `${slugify(clientName || "cliente")}-${slugify(folio || "recibo")}.pdf`;
}
export function cronogramaFileName(folio, clientName) {
  return `${slugify(clientName || "cliente")}-${slugify(folio || "cronograma")}.pdf`;
}
export function ordenTrabajoFileName(folio, clientName) {
  return `${slugify(clientName || "cliente")}-${slugify(folio || "orden-trabajo")}.pdf`;
}
export function reporteAvanceFileName(folio, clientName) {
  return `${slugify(clientName || "cliente")}-${slugify(folio || "reporte-avance")}.pdf`;
}

// ── ORDEN DE TRABAJO (fam-operativo) ────────────────────────────────────────
// Documento INTERNO para ejecutar sin ambigüedad. Doble ciego: NO muestra
// precio al cliente ni margen. Puede mostrar la jornada del técnico (su pago
// del día) porque es su documento de trabajo. SIN IVA.
// Usa SOLO clases del Design System de BID. Reusa OpStage (tareas), OpMaterial
// (materiales sin costo) y Technician (asignado).
export function buildOrdenTrabajoHTML(opts) {
  const {
    folio, fecha, clientName, clientPhone, serviceAddress,
    technicianName, technicianSpecialty, shiftLabel,
    serviceDate, serviceTime, priority, projectTitle,
    stages = [], materials = [], accessNotes,
  } = opts || {};

  // 3. Chip de prioridad
  const prio = String(priority || "media").toLowerCase();
  const prioChip = (prio === "alta" || prio === "urgente")
    ? `<span class="chip danger">Prioridad alta</span>`
    : prio === "media"
    ? `<span class="chip warn">Prioridad media</span>`
    : `<span class="chip neutral">Prioridad normal</span>`;

  // 4. Jornada del técnico (su pago del día — doble ciego: no ve precio al cliente)
  const jornada = shiftLabel === "media_jornada" ? "Medio día" : "Día completo";

  // 5. Tareas (checklist) — OpStage. Las finalizadas van con .check-item.done
  const firstPendingIdx = stages.findIndex(s => s.status !== "finalizado" && s.status !== "done");
  const checkItems = stages.length
    ? stages.map(s => {
        const done = s.status === "finalizado" || s.status === "done";
        const sub = s.notes ? ` — <span class="muted">${s.notes}</span>` : "";
        return `<div class="check-item ${done ? "done" : ""}">
          <div class="check-box"></div>
          <div class="check-lbl">${s.name || "Etapa"}${sub}</div>
        </div>`;
      }).join("")
    : `<div class="check-item"><div class="check-box"></div><div class="check-lbl">Sin tareas definidas</div></div>`;

  // 6. Materiales y herramienta — SIN costos (doble ciego)
  const matRows = materials.length
    ? materials.map(m => `<tr>
        <td class="item-name">${m.material || m.name || "—"}</td>
        <td>${m.quantity != null ? m.quantity : ""}${m.unit ? " " + m.unit : ""}</td>
        <td>${m.notes || ""}</td>
      </tr>`).join("")
    : `<tr><td colspan="3" class="item-desc">Sin materiales registrados</td></tr>`;

  // 7. Avance — process strip. .stage.done las terminadas, .stage.active la en curso
  const stageEls = stages.length
    ? stages.map((s, i) => {
        const done = s.status === "finalizado" || s.status === "done";
        const active = i === firstPendingIdx && !done;
        const cls = done ? "done" : active ? "active" : "";
        const sub = done ? "Completado" : active ? "En curso" : "Pendiente";
        return `<div class="stage ${cls}">
          <span class="n">${i + 1}</span>
          <span class="lbl">${s.name || "Etapa"}</span>
          <span class="sub">${sub}</span>
        </div>`;
      }).join("")
    : "";

  // 8. Nota de acceso
  const accessBlock = accessNotes
    ? `<div class="section"><div class="note">${accessNotes}</div></div>`
    : "";

  const inner = `
    <div class="doc-titlebar">
      <div><div class="doc-title">Orden de trabajo</div></div>
      <div class="doc-type-badge">Operativo</div>
    </div>

    <div class="meta-grid">
      <div class="meta-item"><span class="k">Folio</span><span class="v">${folio || ""}</span></div>
      <div class="meta-item"><span class="k">Fecha programada</span><span class="v">${serviceDate ? formatDateMX(serviceDate) : formatDateMX(fecha)}</span></div>
      <div class="meta-item"><span class="k">Prioridad</span><span style="align-self:flex-end">${prioChip}</span></div>
    </div>

    <div class="row2" style="margin-bottom: var(--s-4)">
      <div class="party-block">
        <div class="to">Cliente y sitio</div>
        <div class="name">${clientName || "Cliente"}</div>
        ${serviceAddress ? `<div class="line">${serviceAddress}</div>` : ""}
        ${clientPhone ? `<div class="line">Tel: ${clientPhone}</div>` : ""}
        ${serviceTime ? `<div class="line">Hora: ${serviceTime}</div>` : ""}
      </div>
      <div class="party-block">
        <div class="to">Técnico asignado</div>
        <div class="name">${technicianName || "Por asignar"}</div>
        ${technicianSpecialty ? `<div class="line">${technicianSpecialty}</div>` : ""}
        <div class="line">Jornada: ${jornada}</div>
      </div>
    </div>

    <div class="section">
      <div class="section-title">Tareas</div>
      <div class="checklist">${checkItems}</div>
    </div>

    <div class="section">
      <div class="section-title">Materiales y herramienta</div>
      <table class="bid-table">
        <thead><tr><th>Material</th><th>Cantidad</th><th>Notas</th></tr></thead>
        <tbody>${matRows}</tbody>
      </table>
    </div>

    ${stageEls ? `<div class="section">
      <div class="section-title">Avance</div>
      <div class="process">${stageEls}</div>
    </div>` : ""}

    ${accessBlock}

    <div class="sign-grid">
      <div class="sign"><div class="line"></div><div class="role">Técnico — entrada / salida</div><div class="who">${technicianName || ""}</div></div>
      <div class="sign"><div class="line"></div><div class="role">Cliente — conformidad</div><div class="who">${clientName || ""}</div></div>
    </div>
  `;

  return wrapBidDoc(inner, { family: "fam-operativo" });
}

// ── REPORTE DE AVANCE DE OBRA (fam-proyectos) ───────────────────────────────
// El documento MÁS IMPORTANTE de BID: la prueba de que hay proceso.
// Muestra el dinero del CLIENTE (contratado, pagado, saldo, IVA) pero NUNCA
// el costo interno, pago del técnico ni margen (doble ciego).
// Usa SOLO clases del Design System. Reusa OpStage, WorkProof (fotos),
// WorkLogEntry (bitácora), OpAssignment (equipo) y finanzas del proyecto.
export function buildReporteAvanceHTML(opts) {
  const {
    folio, corteFecha, semanaLabel, clientName, clientPhone,
    projectTitle, serviceAddress,
    avanceFisicoPct, pagadoPct, nextMilestoneLabel, diasRestantes,
    stages = [], contratado, pagado, saldoPendiente, ivaRate, ivaAmount,
    evidence = [], team = [], notaEjecutiva, endDate,
  } = opts || {};

  const pct = Math.max(0, Math.min(100, Math.round(Number(avanceFisicoPct || 0))));
  const pPct = Math.max(0, Math.min(100, Math.round(Number(pagadoPct || 0))));
  const dias = Number(diasRestantes || 0);

  // 5. KPIs — .kpi.accent en el avance físico
  const kpis = `
    <div class="grid-4">
      <div class="kpi accent">
        <span class="k">Avance físico</span>
        <span class="v">${pct}%</span>
        <span class="sub">Etapas completadas</span>
      </div>
      <div class="kpi">
        <span class="k">Pagado</span>
        <span class="v">${pPct}%</span>
        <span class="sub">Del contratado</span>
      </div>
      <div class="kpi">
        <span class="k">Próximo hito</span>
        <span class="v" style="font-size:12pt">${nextMilestoneLabel || "Por definir"}</span>
        <span class="sub">Siguiente etapa</span>
      </div>
      <div class="kpi">
        <span class="k">Días restantes</span>
        <span class="v">${dias}</span>
        <span class="sub">Para término estimado</span>
      </div>
    </div>
  `;

  // 6. Dash — izquierda: actividades; derecha: finanzas
  const useTable = stages.length > 8;
  let activitiesHtml;
  if (useTable) {
    const rows = stages.map(s => {
      const done = s.status === "done" || s.status === "finalizado";
      const active = s.status === "active";
      const chip = done ? `<span class="chip ok">Completado</span>`
        : active ? `<span class="chip warn">En curso</span>`
        : `<span class="chip neutral">Pendiente</span>`;
      const dateRange = [s.start_date, s.end_date].filter(Boolean).map(formatDateMX).join(" – ");
      return `<tr>
        <td class="item-name">${s.name || "Etapa"}</td>
        <td>${dateRange || "—"}</td>
        <td>${chip}</td>
      </tr>`;
    }).join("");
    activitiesHtml = `<table class="bid-table">
      <thead><tr><th>Etapa</th><th>Fecha</th><th>Estado</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  } else {
    const tlItems = stages.map(s => {
      const cls = s.status === "done" ? "done" : s.status === "active" ? "active" : "";
      const dateRange = [s.start_date, s.end_date].filter(Boolean).map(formatDateMX).join(" – ");
      const statusLbl = s.status === "done" ? "Completado" : s.status === "active" ? "En curso" : "Pendiente";
      const desc = [dateRange, statusLbl, s.progress != null ? `${Math.round(s.progress)}%` : ""].filter(Boolean).join(" · ");
      return `<div class="tl-item ${cls}">
        <div class="tl-date">${dateRange || "Por programar"}</div>
        <div class="tl-title">${s.name || "Etapa"}</div>
        <div class="tl-desc">${desc}</div>
      </div>`;
    }).join("");
    activitiesHtml = `<div class="timeline">${tlItems || '<div class="tl-desc">Sin etapas definidas.</div>'}</div>`;
  }

  const financeHtml = `
    <div class="finance">
      <div class="finance-head">
        <div>
          <div class="label">Contratado</div>
          <div class="amount">${money(contratado)}</div>
        </div>
        <div class="paid-pct">${pPct}%</div>
      </div>
      <div class="finance-bar"><span style="width:${pPct}%"></span></div>
      <div class="finance-body">
        <div class="finance-row"><span class="k">Contratado</span><span class="v">${money(contratado)}</span></div>
        <div class="finance-row"><span class="k">Anticipo pagado</span><span class="v">${money(pagado)}</span></div>
        <div class="finance-row"><span class="k">Saldo pendiente</span><span class="v">${money(saldoPendiente)}</span></div>
        <div class="finance-row"><span class="k">IVA aplicado (${Number(ivaRate || 0)}%)</span><span class="v">${money(ivaAmount)}</span></div>
      </div>
    </div>
  `;

  // 7. Process strip — etapas del proyecto
  const firstPendingIdx = stages.findIndex(s => s.status !== "done" && s.status !== "finalizado");
  const stageEls = stages.length
    ? stages.map((s, i) => {
        const done = s.status === "done" || s.status === "finalizado";
        const active = i === firstPendingIdx && !done;
        const cls = done ? "done" : active ? "active" : "";
        const sub = done ? "Completado" : active ? "En curso" : "Pendiente";
        return `<div class="stage ${cls}">
          <span class="n">${i + 1}</span>
          <span class="lbl">${s.name || "Etapa"}</span>
          <span class="sub">${sub}</span>
        </div>`;
      }).join("")
    : "";

  // 8. Next milestone
  const nextBlock = nextMilestoneLabel
    ? `<div class="next">
        <div class="icon">→</div>
        <div>
          <div class="k">Próximo hito</div>
          <div class="v">${nextMilestoneLabel}</div>
        </div>
        ${endDate ? `<div class="date">${formatDateMX(endDate)}</div>` : ""}
      </div>`
    : "";

  // 9. Evidence — fotos del periodo; .ba-pair para pares antes/después
  let evidenceHtml;
  if (evidence && evidence.length) {
    const before = evidence.filter(e => e.photo_type === "BEFORE");
    const after = evidence.filter(e => e.photo_type === "AFTER");
    const others = evidence.filter(e => e.photo_type !== "BEFORE" && e.photo_type !== "AFTER");
    const items = [];
    const pairCount = Math.min(before.length, after.length);
    for (let i = 0; i < pairCount; i++) {
      items.push(`<div class="ba-pair">
        <div class="ev-item">
          <img src="${before[i].url || ""}" alt="Antes" />
          <div class="ev-cap"><span class="tag">Antes</span></div>
        </div>
        <div class="ev-item">
          <img src="${after[i].url || ""}" alt="Después" />
          <div class="ev-cap"><span class="tag">Después</span></div>
        </div>
      </div>`);
    }
    for (let i = pairCount; i < before.length; i++) {
      items.push(`<div class="ev-item">
        <img src="${before[i].url || ""}" alt="Antes" />
        <div class="ev-cap"><span class="tag">Antes</span></div>
      </div>`);
    }
    for (let i = pairCount; i < after.length; i++) {
      items.push(`<div class="ev-item">
        <img src="${after[i].url || ""}" alt="Después" />
        <div class="ev-cap"><span class="tag">Después</span></div>
      </div>`);
    }
    others.forEach(e => {
      const tag = e.photo_type === "DETAIL" ? "Detalle" : e.photo_type === "PROBLEM" ? "Problema" : "Evidencia";
      items.push(`<div class="ev-item">
        <img src="${e.url || ""}" alt="${tag}" />
        <div class="ev-cap"><span class="tag">${tag}</span>${e.caption ? " " + e.caption : ""}</div>
      </div>`);
    });
    evidenceHtml = `<div class="evidence">${items.join("")}</div>`;
  } else {
    evidenceHtml = `<div class="evidence">
      <div class="ev-item"><div class="ev-ph"></div><div class="ev-cap"><span class="tag">Sin fotos del periodo</span></div></div>
    </div>`;
  }

  // 10. Team
  const teamBlock = team.length
    ? `<div class="team">
        ${team.map(t => `<div class="team-row"><span class="role">${t.role}</span><span class="count">${t.count}</span></div>`).join("")}
      </div>`
    : `<div class="note">Sin personal asignado registrado.</div>`;

  // 11. Nota ejecutiva
  const notaBlock = notaEjecutiva
    ? `<div class="section"><div class="section-title">Nota ejecutiva</div><div class="note">${notaEjecutiva}</div></div>`
    : "";

  const inner = `
    <div class="doc-titlebar">
      <div><div class="doc-title">Reporte de avance de obra</div></div>
      <div class="doc-type-badge">Proyecto</div>
    </div>

    <div class="meta-grid">
      <div class="meta-item"><span class="k">Folio</span><span class="v">${folio || ""}</span></div>
      <div class="meta-item"><span class="k">Corte al</span><span class="v">${formatDateMX(corteFecha)}</span></div>
      <div class="meta-item"><span class="k">Periodo</span><span class="v">${semanaLabel || ""}</span></div>
      <div class="meta-item"><span class="k">Proyecto</span><span class="v" style="font-size:9pt">${projectTitle || ""}</span></div>
    </div>

    <div class="section">
      <div class="party-block">
        <div class="to">Cliente y obra</div>
        <div class="name">${clientName || "Cliente"}</div>
        ${serviceAddress ? `<div class="line">${serviceAddress}</div>` : ""}
        ${clientPhone ? `<div class="line">Tel: ${clientPhone}</div>` : ""}
      </div>
    </div>

    <div class="section">
      <div class="section-title">Indicadores</div>
      ${kpis}
    </div>

    <div class="dash">
      <div class="section">
        <div class="section-title">Actividades del periodo</div>
        ${activitiesHtml}
      </div>
      ${financeHtml}
    </div>

    ${stageEls ? `<div class="section">
      <div class="section-title">Etapas del proyecto</div>
      <div class="process">${stageEls}</div>
    </div>` : ""}

    ${nextBlock ? `<div class="section">${nextBlock}</div>` : ""}

    <div class="section">
      <div class="section-title">Evidencia</div>
      ${evidenceHtml}
    </div>

    <div class="section">
      <div class="section-title">Equipo en obra</div>
      ${teamBlock}
    </div>

    ${notaBlock}
  `;

  return wrapBidDoc(inner, { family: "fam-proyectos" });
}

// ── SOLICITUD DE APROBACIÓN DE TRABAJO EXTRA (fam-comercial) ─────────────────
// Documento + flujo: cuando en obra sale un trabajo adicional no contemplado,
// el cliente lo aprueba o rechaza sin rehacer toda la cotización.
// Este documento SÍ lleva precios (el cliente autoriza el gasto).
// DOBLE CIEGO: precios al cliente, nunca costo interno ni margen.
export function buildSolicitudAprobacionHTML(opts) {
  const {
    folio, fecha, fechaLimite, clientName, projectTitle, serviceAddress,
    hallazgo, stages = [], materials = [],
    subtotal, ivaRate, iva, total,
    diasImpacto, status = "pendiente",
    authorizedBy, authorizedAt,
  } = opts || {};

  const totalLetras = amountToWords(Number(total || 0));

  // Status chip
  const chipMap = {
    pendiente: `<span class="chip warn">Pendiente</span>`,
    autorizada: `<span class="chip ok">Autorizada</span>`,
    rechazada: `<span class="chip danger">Rechazada</span>`,
    vencida: `<span class="chip neutral">Vencida</span>`,
  };
  const chip = chipMap[status] || chipMap.pendiente;

  // Hallazgo (por qué se necesita)
  const hallazgoBlock = hallazgo
    ? `<div class="section">
        <div class="section-title">Hallazgo en obra</div>
        <div class="note">${hallazgo}</div>
      </div>`
    : "";

  // Scope numerado (qué se va a hacer)
  const scopeItems = stages.map((s, i) => `
    <div class="scope-item">
      <span class="scope-num">${i + 1}</span>
      <div class="scope-body">
        <div class="t">${s.title || s.name || "Etapa"}</div>
        ${s.description ? `<div class="d">${s.description}</div>` : ""}
        ${s.duration_days ? `<div class="d">Duración estimada: ${s.duration_days} día(s)</div>` : ""}
      </div>
    </div>`).join("");
  const scopeBlock = scopeItems
    ? `<div class="section">
        <div class="section-title">Alcance del trabajo extra</div>
        <div class="scope">${scopeItems}</div>
      </div>`
    : "";

  // Materiales con costo (bid-table)
  const matRows = materials.map(m => {
    const importe = Number(m.cost || 0) * Number(m.quantity || 0);
    return `<tr>
      <td class="item-name">${m.name || "Material"}</td>
      <td>${Number(m.quantity || 0)} ${m.unit || ""}</td>
      <td class="num">${money(m.cost)}</td>
      <td class="num">${money(importe)}</td>
    </tr>`;
  }).join("");
  const matBlock = matRows
    ? `<div class="section">
        <div class="section-title">Materiales del extra</div>
        <table class="bid-table">
          <thead><tr><th>Material</th><th>Cantidad</th><th class="num">P. unitario</th><th class="num">Importe</th></tr></thead>
          <tbody>${matRows}</tbody>
        </table>
      </div>`
    : "";

  // Summary (subtotal, IVA, total)
  const ivaRow = Number(ivaRate) > 0
    ? `<div class="row"><span class="k">IVA (${ivaRate}%)</span><span class="v">${money(iva)}</span></div>`
    : "";
  const summaryBlock = `
    <div class="section">
      <div class="summary">
        <div class="row"><span class="k">Subtotal</span><span class="v">${money(subtotal)}</span></div>
        ${ivaRow}
        <div class="row total"><span class="k">Total del extra</span><span class="v">${money(total)}</span></div>
        <div class="amount-words">${totalLetras}</div>
      </div>
    </div>
  `;

  // Impacto en tiempo
  const impactoBlock = diasImpacto > 0
    ? `<div class="section">
        <div class="grid-2">
          <div class="kpi accent">
            <span class="k">Impacto en tiempo</span>
            <span class="v">+${diasImpacto}</span>
            <span class="sub">Días adicionales al proyecto</span>
          </div>
          <div class="kpi">
            <span class="k">Fecha límite de respuesta</span>
            <span class="v" style="font-size:12pt">${formatDateMX(fechaLimite)}</span>
            <span class="sub">Antes de esta fecha</span>
          </div>
        </div>
      </div>`
    : `<div class="section">
        <div class="kpi">
          <span class="k">Fecha límite de respuesta</span>
          <span class="v" style="font-size:12pt">${formatDateMX(fechaLimite)}</span>
          <span class="sub">Antes de esta fecha</span>
        </div>
      </div>`;

  // Approval block (si ya fue respondido, mostrar resultado; si no, opciones)
  let approvalBlock;
  if (status === "autorizada") {
    approvalBlock = `
      <div class="approval">
        <div class="q">¿Autoriza este trabajo adicional? ${chip}</div>
        <div class="approval-opts">
          <div class="approve-box yes"><span class="mark" style="background:var(--ok);border-color:var(--ok)"></span> Autorizado por ${authorizedBy || "el cliente"}</div>
          <div class="approve-box no" style="opacity:.4"><span class="mark"></span> No autorizo</div>
        </div>
        ${authorizedAt ? `<div style="margin-top:var(--s-3);font-size:var(--fs-micro);color:var(--muted)">Autorizado el ${formatDateMX(authorizedAt.slice(0,10))}</div>` : ""}
      </div>
    `;
  } else if (status === "rechazada") {
    approvalBlock = `
      <div class="approval">
        <div class="q">¿Autoriza este trabajo adicional? ${chip}</div>
        <div class="approval-opts">
          <div class="approve-box yes" style="opacity:.4"><span class="mark"></span> Autorizo</div>
          <div class="approve-box no"><span class="mark" style="background:var(--danger);border-color:var(--danger)"></span> No autorizado</div>
        </div>
      </div>
    `;
  } else {
    approvalBlock = `
      <div class="approval">
        <div class="q">¿Autoriza este trabajo adicional? ${chip}</div>
        <div class="approval-opts">
          <div class="approve-box yes"><span class="mark"></span> Autorizo</div>
          <div class="approve-box no"><span class="mark"></span> No autorizo</div>
        </div>
      </div>
    `;
  }

  const inner = `
    <div class="doc-titlebar">
      <div><div class="doc-title">Solicitud de aprobación</div></div>
      <div class="doc-type-badge">Trabajo extra</div>
    </div>

    <div class="meta-grid">
      <div class="meta-item"><span class="k">Folio</span><span class="v">${folio || ""}</span></div>
      <div class="meta-item"><span class="k">Fecha</span><span class="v">${formatDateMX(fecha)}</span></div>
      <div class="meta-item"><span class="k">Proyecto</span><span class="v" style="font-size:9pt">${projectTitle || ""}</span></div>
      <div class="meta-item"><span class="k">Vence</span><span class="v">${formatDateMX(fechaLimite)}</span></div>
    </div>

    <div class="section">
      <div class="party-block">
        <div class="to">Solicitud dirigida a</div>
        <div class="name">${clientName || "Cliente"}</div>
        ${serviceAddress ? `<div class="line">${serviceAddress}</div>` : ""}
      </div>
    </div>

    ${hallazgoBlock}
    ${scopeBlock}
    ${matBlock}
    ${summaryBlock}
    ${impactoBlock}

    <div class="section">
      ${approvalBlock}
    </div>
  `;

  return wrapBidDoc(inner, { family: "fam-comercial" });
}

export function solicitudExtraFileName(folio, clientName) {
  return `${slugify(clientName || "cliente")}-${slugify(folio || "solicitud-extra")}.pdf`;
}

// ── CONFIRMACIÓN DE SERVICIO (fam-comercial) ─────────────────────────────────
// Documento CORTO y TRANQUILIZADOR: su único trabajo es que el cliente sepa
// que todo está en orden y qué va a pasar. Una sola página.
// Se genera automáticamente al agendar (o reagendar) el servicio.
// DOBLE CIEGO: el cliente ve el nombre del técnico y su propio monto;
// NUNCA el pago del técnico ni el margen.
export function buildConfirmacionServicioHTML(opts) {
  const {
    folio, fecha, clientName,
    serviceName, serviceDate, serviceTime, serviceAddress,
    technicianName,
    amount, ivaRate, ivaAmount, total,
    currentStage = 1,
  } = opts || {};

  // 1. Titlebar — .chip.ok "Confirmado" es lo primero que ve el cliente
  const titlebar = `
    <div class="doc-titlebar">
      <div>
        <div class="doc-title">Confirmación de servicio</div>
        <span class="chip ok">Confirmado</span>
      </div>
      <span class="doc-type-badge">Servicio</span>
    </div>`;

  // 2. Meta grid — folio + fecha de emisión
  const metaGrid = `
    <div class="meta-grid">
      <div class="meta-item"><span class="k">Folio</span><span class="v">${folio || ""}</span></div>
      <div class="meta-item"><span class="k">Fecha de emisión</span><span class="v">${formatDateMX(fecha)}</span></div>
    </div>`;

  // 3. Party block — cliente
  const partyBlock = `
    <div class="party-block">
      <div class="to">Confirmación para</div>
      <div class="name">${clientName || "Cliente"}</div>
    </div>`;

  // 4. "Tu servicio" — bid-table dato/valor
  const rows = [
    `<tr><td class="item-name" style="width:45%">Servicio contratado</td><td>${serviceName || "Servicio"}</td></tr>`,
    serviceDate ? `<tr><td class="item-name">Fecha</td><td>${formatDateMX(serviceDate)}</td></tr>` : "",
    serviceTime ? `<tr><td class="item-name">Hora</td><td>${serviceTime}</td></tr>` : "",
    serviceAddress ? `<tr><td class="item-name">Dirección</td><td>${serviceAddress}</td></tr>` : "",
    technicianName ? `<tr><td class="item-name">Técnico asignado</td><td>${technicianName}</td></tr>` : "",
  ].filter(Boolean).join("");

  // Monto del servicio con IVA (solo si aplica)
  const amountRow = Number(amount) > 0
    ? `<tr><td class="item-name">Monto del servicio${Number(ivaRate) > 0 ? ` (IVA ${ivaRate}% incluido)` : ""}</td><td>${money(total || amount)}</td></tr>`
    : "";

  const serviceSection = `
    <div class="section">
      <div class="section-title">Tu servicio</div>
      <table class="bid-table">
        <tbody>${rows}${amountRow}</tbody>
      </table>
    </div>`;

  // 5. "Qué sigue" — process strip
  const stages = [
    { n: 1, lbl: "Confirmado", sub: "Tu servicio está agendado" },
    { n: 2, lbl: "Técnico en camino", sub: "Te avisamos por WhatsApp" },
    { n: 3, lbl: "Servicio en sitio", sub: "El técnico ejecuta el trabajo" },
    { n: 4, lbl: "Evidencia y cierre", sub: "Fotos y comprobante" },
  ];
  const stageHTML = stages.map((s, i) => {
    let cls = "stage";
    if (i < currentStage) cls += " done";
    if (i === currentStage) cls += " active";
    return `<div class="${cls}"><span class="n">${s.n}</span><span class="lbl">${s.lbl}</span><span class="sub">${s.sub}</span></div>`;
  }).join("");

  const processSection = `
    <div class="section">
      <div class="section-title">Qué sigue</div>
      <div class="process">${stageHTML}</div>
    </div>`;

  // 6. Note — instrucciones y contacto
  const noteSection = `
    <div class="section">
      <div class="note">
        <div>
          <strong>Para que todo salga rápido:</strong> ten listo el acceso al sitio, el espacio de trabajo despejado
          y alguien presente para recibir al técnico. Si necesitas reagendar, escríbenos por WhatsApp al
          <strong>+52 446 106 7045</strong>.
        </div>
      </div>
    </div>`;

  const inner = titlebar + metaGrid + partyBlock + serviceSection + processSection + noteSection;
  return wrapBidDoc(inner, { family: "fam-comercial" });
}

export function confirmacionServicioFileName(folio, clientName) {
  return `${slugify(clientName || "cliente")}-${slugify(folio || "confirmacion")}.pdf`;
}

// ── MENSAJE POST-SERVICIO (fam-comercial) ───────────────────────────────────
// Cierre sobrio y cálido: agradece, muestra lo que se hizo, evidencia (con firma)
// y recomienda lo siguiente sin presionar. Nada de venta agresiva.
// Se genera automáticamente al completar el servicio (WorkProof Completed).
// DOBLE CIEGO: el cliente ve el nombre del técnico y su evidencia;
// NUNCA el pago del técnico, costos internos ni márgenes.
// Usa SOLO clases del Design System. Reusa WorkProof (fotos, checklist, firma).
export function buildMensajePostServicioHTML(opts) {
  const {
    folio, fecha, clientName,
    serviceName, serviceDate, completedAt,
    technicianName,
    workItems = [],
    evidencePhotos = [],
    signatureUrl, signatureName,
    clientSignatureUrl, clientSignedBy, clientSignedAt,
    preventiveRecommendation, recommendationMonths,
    ratingUrl,
  } = opts || {};

  // 1. Titlebar — .chip.ok "Servicio completado"
  const titlebar = `
    <div class="doc-titlebar">
      <div>
        <div class="doc-title">Mensaje post-servicio</div>
        <span class="chip ok">Servicio completado</span>
      </div>
      <span class="doc-type-badge">Cierre</span>
    </div>`;

  // 2. Meta grid — folio + fecha + técnico
  const metaGrid = `
    <div class="meta-grid">
      <div class="meta-item"><span class="k">Folio</span><span class="v">${folio || ""}</span></div>
      <div class="meta-item"><span class="k">Fecha de servicio</span><span class="v">${formatDateMX(serviceDate || completedAt)}</span></div>
      ${technicianName ? `<div class="meta-item"><span class="k">Técnico</span><span class="v" style="font-size:9pt">${technicianName}</span></div>` : ""}
    </div>`;

  // 3. Party block — cliente
  const partyBlock = `
    <div class="party-block">
      <div class="to">Para</div>
      <div class="name">${clientName || "Cliente"}</div>
      ${serviceName ? `<div class="line">Servicio: ${serviceName}</div>` : ""}
    </div>`;

  // 4. Agradecimiento — .note, cálido y sobrio
  const agradecimiento = `
    <div class="section">
      <div class="note">
        <div>
          Gracias por confiar en BID, <strong>${clientName || "cliente"}</strong>.
          Tu servicio de <strong>${serviceName || "mantenimiento"}</strong> quedó completado
          ${serviceDate ? `el <strong>${formatDateMX(serviceDate)}</strong>` : ""}.
          Esperamos que la experiencia haya sido clara y profesional.
        </div>
      </div>
    </div>`;

  // 5. Trabajo realizado — .scope numerado, TODOS los items en estado hecho.
  //    El design system no define .scope-item.done, así que usamos inline style
  //    sobre .scope-num para ponerlo en verde (var(--ok)) con un checkmark —
  //    mismo principio que .check-item.done .check-box.
  const scopeItems = workItems.map((item) => `
    <div class="scope-item">
      <span class="scope-num" style="background:var(--ok)">✓</span>
      <div class="scope-body">
        <div class="t">${item.title || "Trabajo realizado"}</div>
        ${item.description ? `<div class="d">${item.description}</div>` : ""}
      </div>
    </div>`).join("");

  const trabajoSection = `
    <div class="section">
      <div class="section-title">Trabajo realizado</div>
      <div class="scope">${scopeItems || '<div class="muted">Sin items registrados.</div>'}</div>
    </div>`;

  // 6. Evidencia — fotos antes/después
  let evidenceHtml;
  if (evidencePhotos && evidencePhotos.length) {
    const before = evidencePhotos.filter(e => e.photo_type === "BEFORE");
    const after = evidencePhotos.filter(e => e.photo_type === "AFTER");
    const others = evidencePhotos.filter(e => e.photo_type !== "BEFORE" && e.photo_type !== "AFTER");
    const items = [];
    const pairCount = Math.min(before.length, after.length);
    for (let i = 0; i < pairCount; i++) {
      items.push(`<div class="ba-pair">
        <div class="ev-item">
          <img src="${before[i].url || ""}" alt="Antes" />
          <div class="ev-cap"><span class="tag">Antes</span></div>
        </div>
        <div class="ev-item">
          <img src="${after[i].url || ""}" alt="Después" />
          <div class="ev-cap"><span class="tag">Después</span></div>
        </div>
      </div>`);
    }
    for (let i = pairCount; i < before.length; i++) {
      items.push(`<div class="ev-item">
        <img src="${before[i].url || ""}" alt="Antes" />
        <div class="ev-cap"><span class="tag">Antes</span></div>
      </div>`);
    }
    for (let i = pairCount; i < after.length; i++) {
      items.push(`<div class="ev-item">
        <img src="${after[i].url || ""}" alt="Después" />
        <div class="ev-cap"><span class="tag">Después</span></div>
      </div>`);
    }
    others.forEach(e => {
      const tag = e.photo_type === "DETAIL" ? "Detalle" : e.photo_type === "PROBLEM" ? "Problema" : "Evidencia";
      items.push(`<div class="ev-item">
        <img src="${e.url || ""}" alt="${tag}" />
        <div class="ev-cap"><span class="tag">${tag}</span>${e.caption ? " " + e.caption : ""}</div>
      </div>`);
    });
    evidenceHtml = `<div class="evidence">${items.join("")}</div>`;
  } else {
    evidenceHtml = `<div class="note">La evidencia fotográfica está disponible en tu portal de cliente.</div>`;
  }

  const evidenceSection = `
    <div class="section">
      <div class="section-title">Evidencia del servicio</div>
      ${evidenceHtml}
    </div>`;

  // 7. Comprobante firmado — DOS firmas (cierre en sitio + confirmación del cliente)
  const hasOnsite = signatureUrl || signatureName;
  const hasClient = clientSignatureUrl || clientSignedBy;
  const fmtFechaCorta = (iso) => {
    if (!iso) return "";
    try { return new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }); }
    catch (_) { return ""; }
  };
  const signatureBlock = (hasOnsite || hasClient)
    ? `<div class="section">
        <div class="section-title">Comprobante firmado</div>
        <div class="sign-grid" style="margin-top:0">
          <div class="sign">
            ${signatureUrl ? `<img src="${signatureUrl}" alt="Firma" style="max-height:80px;max-width:200px;margin-bottom:6px" />` : `<div class="line"></div>`}
            <div class="role">Cierre en sitio</div>
            <div class="who">${signatureName || clientName || ""}</div>
          </div>
          <div class="sign">
            ${clientSignatureUrl ? `<img src="${clientSignatureUrl}" alt="Firma cliente" style="max-height:80px;max-width:200px;margin-bottom:6px" />` : `<div class="line"></div>`}
            <div class="role">Confirmación del cliente</div>
            <div class="who">${clientSignedBy || ""}</div>
            ${clientSignedAt ? `<div class="muted" style="font-size:var(--fs-micro)">${fmtFechaCorta(clientSignedAt)}</div>` : ""}
          </div>
        </div>
      </div>`
    : "";

  // 8. .next — recomendación preventiva (upsell sutil, no venta)
  const nextBlock = preventiveRecommendation
    ? `<div class="section">
        <div class="section-title">Recomendación preventiva</div>
        <div class="next">
          <div class="icon">→</div>
          <div>
            <div class="k">Mantenimiento preventivo</div>
            <div class="v" style="font-size:var(--fs-body);font-weight:600;line-height:1.5">${preventiveRecommendation}</div>
          </div>
          ${recommendationMonths ? `<div class="date">En ~${recommendationMonths} meses</div>` : ""}
        </div>
      </div>`
    : "";

  // 9. CTA — calificar servicio (reusa el rating existente en la app)
  const ratingBlock = ratingUrl
    ? `<div class="section" style="text-align:center">
        <p style="font-size:var(--fs-small);color:var(--ink-soft);margin-bottom:var(--s-3)">¿Cómo nos fue? Tu opinión nos ayuda a mejorar.</p>
        <a href="${ratingUrl}" class="cta accent" style="display:inline-block">Calificar servicio</a>
      </div>`
    : "";

  const inner = titlebar + metaGrid + partyBlock + agradecimiento + trabajoSection +
    evidenceSection + signatureBlock + nextBlock + ratingBlock;
  return wrapBidDoc(inner, { family: "fam-comercial" });
}

export function mensajePostServicioFileName(folio, clientName) {
  return `${slugify(clientName || "cliente")}-${slugify(folio || "mensaje-post-servicio")}.pdf`;
}

// ── PROPUESTA COMERCIAL (fam-comercial) ──────────────────────────────────────
// Versión EXTENSA Y NARRATIVA de la cotización, para proyectos grandes de obra
// donde una cotización simple se queda corta. Reusa los mismos datos de la
// Cotizacion (stages, subtotal, IVA, total) pero con estructura completa:
// resumen ejecutivo, entregables, metodología, inversión, beneficios/garantía,
// condiciones y firma. DOBLE CIEGO: precios al cliente sí; costo interno,
// pago del técnico y margen NUNCA.
export function buildPropuestaComercialHTML(opts) {
  const {
    folio, fecha, vigenciaDays = 7, clientName, serviceLabel: svcLabel,
    description, resumenEjecutivo, stages = [],
    subtotal, includeIva, iva, total, extraNotes,
  } = opts || {};

  const totalLetras = amountToWords(Number(total || 0));

  // 1. Portada breve — titlebar + meta + party block
  const titlebar = `
    <div class="doc-titlebar">
      <div><div class="doc-title">Propuesta comercial</div></div>
      <span class="doc-type-badge">Propuesta</span>
    </div>`;

  const metaGrid = `
    <div class="meta-grid">
      <div class="meta-item"><span class="k">Folio</span><span class="v">${folio || ""}</span></div>
      <div class="meta-item"><span class="k">Fecha</span><span class="v">${formatDateMX(fecha)}</span></div>
      <div class="meta-item"><span class="k">Vigencia</span><span class="v">${vigenciaDays} días</span></div>
    </div>`;

  const partyBlock = `
    <div class="section">
      <div class="party-block">
        <div class="to">Propuesta para</div>
        <div class="name">${clientName || "Cliente"}</div>
        ${svcLabel ? `<div class="line">${svcLabel}</div>` : ""}
      </div>
    </div>`;

  // 2. Resumen ejecutivo — .note (IA, editable)
  const resumenBlock = resumenEjecutivo
    ? `<div class="section">
        <div class="section-title">Resumen ejecutivo</div>
        <div class="note">${resumenEjecutivo}</div>
      </div>`
    : "";

  // 3. Entregables — .scope numerado (o .bid-table si son muchos)
  let entregablesBlock;
  if (stages.length === 0) {
    entregablesBlock = "";
  } else if (stages.length > 6) {
    const rows = stages.map(s => `<tr>
      <td class="item-name">${s.title || "Entregable"}</td>
      <td>${(s.bullets || []).join(", ")}</td>
    </tr>`).join("");
    entregablesBlock = `<div class="section">
      <div class="section-title">Entregables</div>
      <table class="bid-table">
        <thead><tr><th>Entregable</th><th>Detalle</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  } else {
    const items = stages.map((s, i) => `
      <div class="scope-item">
        <span class="scope-num">${i + 1}</span>
        <div class="scope-body">
          <div class="t">${s.title || "Entregable"}</div>
          ${s.description ? `<div class="d">${s.description}</div>` : ""}
          ${(s.bullets || []).map(b => `<div class="d">• ${b}</div>`).join("")}
        </div>
      </div>`).join("");
    entregablesBlock = `<div class="section">
      <div class="section-title">Entregables</div>
      <div class="scope">${items}</div>
    </div>`;
  }

  // 4. Metodología — .process strip (cómo trabaja BID de principio a fin)
  const fases = [
    { lbl: "Diagnóstico", sub: "Inspección y evaluación del sitio" },
    { lbl: "Propuesta", sub: "Cotización y materiales detallados" },
    { lbl: "Ejecución", sub: "Trabajo en sitio con personal certificado" },
    { lbl: "Entrega", sub: "Pruebas, evidencia y entrega formal" },
  ];
  const processHTML = fases.map((s, i) => {
    const cls = i === 0 ? "active" : "";
    return `<div class="stage ${cls}"><span class="n">${i + 1}</span><span class="lbl">${s.lbl}</span><span class="sub">${s.sub}</span></div>`;
  }).join("");
  const metodologiaBlock = `<div class="section">
    <div class="section-title">Metodología</div>
    <div class="process">${processHTML}</div>
  </div>`;

  // 5. Inversión — .summary navy (una sola opción)
  const ivaRow = (includeIva || Number(iva) > 0)
    ? `<div class="row"><span class="k">IVA (16%)</span><span class="v">${money(iva)}</span></div>`
    : "";
  const inversionBlock = `
    <div class="section">
      <div class="section-title">Inversión</div>
      <div class="summary">
        <div class="row"><span class="k">Subtotal</span><span class="v">${money(subtotal)}</span></div>
        ${ivaRow}
        <div class="row total"><span class="k">Total</span><span class="v">${money(total)}</span></div>
        <div class="amount-words">${totalLetras}</div>
      </div>
    </div>`;

  // 6. Beneficios y garantía — .note con concreto, sin frases huecas
  const beneficiosBlock = `
    <div class="section">
      <div class="section-title">Beneficios y garantía</div>
      <div class="note">
        <div>
          <strong>Garantía del trabajo:</strong> Todos nuestros trabajos cuentan con garantía por escrito según el tipo de servicio.<br/>
          <strong>Evidencia digital:</strong> Entregamos fotografías de antes y después de cada intervención.<br/>
          <strong>Seguimiento:</strong> Personal asignado y bitácora de obra desde el inicio hasta la entrega.<br/>
          <strong>Soporte:</strong> Acompañamiento post-servicio y recomendaciones preventivas para prolongar la vida útil de las instalaciones.
        </div>
      </div>
    </div>`;

  // 7. Condiciones comerciales — .conditions
  const extraNotesLi = extraNotes ? `<li>${extraNotes}</li>` : "";
  const conditionsBlock = `
    <div class="section">
      <div class="section-title">Condiciones comerciales</div>
      <ul class="conditions">
        <li><strong>Forma de pago:</strong> 50% al comenzar el trabajo y 50% al finalizar.</li>
        <li><strong>Vigencia:</strong> ${vigenciaDays} días naturales a partir de la fecha indicada.</li>
        <li>La propuesta no incluye trabajos adicionales no especificados en este documento.</li>
        <li>Permisos o autorizaciones necesarios corren por cuenta del cliente.</li>
        ${extraNotesLi}
      </ul>
    </div>`;

  // 8. Firmas
  const signBlock = `
    <div class="sign-grid">
      <div class="sign"><div class="line"></div><div class="role">Cliente — aceptación</div><div class="who">${clientName || ""}</div></div>
      <div class="sign"><div class="line"></div><div class="role">BID Soluciones Integrales</div><div class="who">&nbsp;</div></div>
    </div>`;

  const inner = titlebar + metaGrid + partyBlock + resumenBlock + entregablesBlock +
    metodologiaBlock + inversionBlock + beneficiosBlock + conditionsBlock + signBlock;
  return wrapBidDoc(inner, { family: "fam-comercial" });
}

export function propuestaComercialFileName(folio, clientName) {
  return `${slugify(clientName || "cliente")}-${slugify(folio || "propuesta")}.pdf`;
}

// Regenera el HTML de una Cotizacion con format_type="propuesta" desde sus datos
// (no se almacena el HTML pesado del Design System — se regenera bajo demanda).
export function propuestaHtmlFromCotizacion(cot) {
  return buildPropuestaComercialHTML({
    folio: cot.folio,
    fecha: cot.quote_date,
    vigenciaDays: cot.vigencia_days ?? 7,
    clientName: cot.client_name,
    serviceLabel: cot.service_label,
    description: cot.description,
    resumenEjecutivo: cot.ai_intro,
    stages: cot.stages || [],
    subtotal: cot.subtotal ?? 0,
    includeIva: cot.include_iva,
    iva: cot.iva ?? 0,
    total: cot.total ?? 0,
    extraNotes: cot.extra_notes,
  });
}

// ── REPORTE TÉCNICO (fam-proyectos) ──────────────────────────────────────────
// Documento PRECISO Y CON DATOS que formaliza lo que el RO encontró en su visita.
// Sin adornos. Estructura: diagnóstico IA, hallazgos numerados, evidencia,
// recomendaciones (de BIDAI), conclusión y firma del inspector.
// DOBLE CIEGO: sin costo interno, pago del técnico ni margen.
// IVA solo si el documento incluye montos (este reporte no los incluye por defecto).
export function buildReporteTecnicoHTML(opts) {
  const {
    folio, fecha, arrivalAt, inspectorName,
    clientName, serviceAddress, projectTitle,
    diagnostico, hallazgos = [], recomendaciones = [],
    evidence = [], conclusion,
  } = opts || {};

  // 2. Titlebar
  const titlebar = `
    <div class="doc-titlebar">
      <div><div class="doc-title">Reporte técnico</div></div>
      <span class="doc-type-badge">Inspección</span>
    </div>`;

  // 3. Meta grid — folio, fecha visita, hora llegada, inspector
  const llegadaHora = arrivalAt
    ? new Date(arrivalAt).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })
    : "—";
  const metaGrid = `
    <div class="meta-grid">
      <div class="meta-item"><span class="k">Folio</span><span class="v">${folio || ""}</span></div>
      <div class="meta-item"><span class="k">Fecha de visita</span><span class="v">${formatDateMX(fecha)}</span></div>
      <div class="meta-item"><span class="k">Hora de llegada</span><span class="v">${llegadaHora}</span></div>
      <div class="meta-item"><span class="k">Inspección</span><span class="v" style="font-size:9pt">${inspectorName || "—"}</span></div>
    </div>`;

  // 4. Party block — cliente y ubicación
  const partyBlock = `
    <div class="section">
      <div class="party-block">
        <div class="to">Cliente y ubicación inspeccionada</div>
        <div class="name">${clientName || "Cliente"}</div>
        ${serviceAddress ? `<div class="line">${serviceAddress}</div>` : ""}
        ${projectTitle ? `<div class="line">Proyecto: ${projectTitle}</div>` : ""}
      </div>
    </div>`;

  // 5. Diagnóstico — .note con resumen IA (2-4 líneas, claro y técnico)
  const diagnosticoBlock = diagnostico
    ? `<div class="section">
        <div class="section-title">Diagnóstico</div>
        <div class="note">${diagnostico}</div>
      </div>`
    : "";

  // 6. Hallazgos — .scope numerado (<=8) o .bid-table (>8)
  //    .chip.danger crítico, .chip.warn atención, .chip.info observación
  const severityChip = (sev) => {
    if (sev === "danger") return `<span class="chip danger">Crítico</span>`;
    if (sev === "warn") return `<span class="chip warn">Atención</span>`;
    return `<span class="chip info">Observación</span>`;
  };

  let hallazgosBlock;
  if (hallazgos.length === 0) {
    hallazgosBlock = "";
  } else if (hallazgos.length > 8) {
    // Tabla: Área · Hallazgo · Severidad
    const rows = hallazgos.map((h, i) => `<tr>
      <td class="item-name">Hallazgo ${i + 1}</td>
      <td>${h.description || "—"}</td>
      <td>${severityChip(h.severity)}</td>
    </tr>`).join("");
    hallazgosBlock = `<div class="section">
      <div class="section-title">Hallazgos</div>
      <table class="bid-table">
        <thead><tr><th>Área</th><th>Hallazgo</th><th>Severidad</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  } else {
    // Scope numerado
    const items = hallazgos.map((h, i) => `
      <div class="scope-item">
        <span class="scope-num">${i + 1}</span>
        <div class="scope-body">
          <div class="t">${h.description || "Hallazgo"} ${severityChip(h.severity)}</div>
        </div>
      </div>`).join("");
    hallazgosBlock = `<div class="section">
      <div class="section-title">Hallazgos</div>
      <div class="scope">${items}</div>
    </div>`;
  }

  // 7. Evidencia — fotos del RO, cada una con .ev-cap .tag indicando hallazgo
  let evidenceBlock;
  if (evidence && evidence.length) {
    const items = evidence.map((e) => `
      <div class="ev-item">
        <img src="${e.url || ""}" alt="${e.caption || "Evidencia"}" />
        <div class="ev-cap"><span class="tag">${e.caption || "Evidencia"}</span></div>
      </div>`).join("");
    evidenceBlock = `<div class="section">
      <div class="section-title">Evidencia</div>
      <div class="evidence">${items}</div>
    </div>`;
  } else {
    evidenceBlock = "";
  }

  // 8. Recomendaciones — .scope numerado en orden de prioridad (de BIDAI)
  let recomendacionesBlock;
  if (recomendaciones.length) {
    const items = recomendaciones.map((r, i) => `
      <div class="scope-item">
        <span class="scope-num">${i + 1}</span>
        <div class="scope-body">
          <div class="t">${r.title || "Recomendación"}</div>
          ${r.description ? `<div class="d">${r.description}</div>` : ""}
        </div>
      </div>`).join("");
    recomendacionesBlock = `<div class="section">
      <div class="section-title">Recomendaciones</div>
      <div class="scope">${items}</div>
    </div>`;
  } else {
    recomendacionesBlock = "";
  }

  // 9. Conclusión — .note final
  const conclusionBlock = conclusion
    ? `<div class="section">
        <div class="section-title">Conclusión</div>
        <div class="note">${conclusion}</div>
      </div>`
    : "";

  // 10. Firma del inspector
  const signBlock = `
    <div class="sign-grid">
      <div class="sign"><div class="line"></div><div class="role">Inspección en sitio</div><div class="who">${inspectorName || ""}</div></div>
    </div>`;

  const inner = titlebar + metaGrid + partyBlock + diagnosticoBlock +
    hallazgosBlock + evidenceBlock + recomendacionesBlock + conclusionBlock + signBlock;
  return wrapBidDoc(inner, { family: "fam-proyectos" });
}

export function reporteTecnicoFileName(folio, clientName) {
  return `${slugify(clientName || "cliente")}-${slugify(folio || "reporte-tecnico")}.pdf`;
}

// ── BITÁCORA DE OBRA (fam-operativo) ─────────────────────────────────────────
// Registro FIEL de lo que pasó en la obra: día por día, quién hizo qué.
// Sin adornos ni interpretación. NO edita, resume ni "mejora" lo que el técnico
// registró — solo corrige formato (mayúscula inicial, puntuación) del campo
// .what si está vacío, lo muestra tal cual.
// SIN IVA (no lleva montos). SIN costos ni pago del técnico (doble ciego).
// Usa SOLO clases del Design System. Reusa WorkLogEntry (entradas) y OpMaterial
// (materiales entregados sin costo).
export function buildBitacoraHTML(opts) {
  const {
    folio, fecha, periodoStart, periodoEnd, periodoLabel,
    clientName, projectTitle, serviceAddress,
    entries = [], incidencias = [], materialsLog = [],
    generatedByName,
  } = opts || {};

  // 1. Titlebar
  const titlebar = `
    <div class="doc-titlebar">
      <div><div class="doc-title">Bitácora de obra</div></div>
      <span class="doc-type-badge">Operativo</span>
    </div>`;

  // 2. Meta grid — folio, proyecto, periodo
  const periodoTxt = periodoLabel || [formatDateMX(periodoStart), formatDateMX(periodoEnd)].filter(Boolean).join(" – ");
  const metaGrid = `
    <div class="meta-grid">
      <div class="meta-item"><span class="k">Folio</span><span class="v">${folio || ""}</span></div>
      <div class="meta-item"><span class="k">Proyecto</span><span class="v" style="font-size:9pt">${projectTitle || ""}</span></div>
      <div class="meta-item"><span class="k">Periodo</span><span class="v" style="font-size:9pt">${periodoTxt}</span></div>
    </div>`;

  // 3. Party block — cliente y ubicación
  const partyBlock = `
    <div class="section">
      <div class="party-block">
        <div class="to">Cliente y obra</div>
        <div class="name">${clientName || "Cliente"}</div>
        ${serviceAddress ? `<div class="line">${serviceAddress}</div>` : ""}
      </div>
    </div>`;

  // 4. Registro de actividades — .log-entry por cada entrada en orden cronológico
  const fmtWhen = (iso) => {
    if (!iso) return "—";
    const d = String(iso).slice(0, 10);
    const t = new Date(iso).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" });
    return `${formatDateMX(d)}<br/>${t}`;
  };

  const logEntries = entries.length
    ? entries.map(e => {
        const photosHtml = (e.photos && e.photos.length)
          ? `<div class="evidence" style="margin-top:var(--s-2)">
              ${e.photos.map(p => `<div class="ev-item"><img src="${p}" alt="Evidencia" /><div class="ev-cap"><span class="tag">Evidencia</span></div></div>`).join("")}
            </div>`
          : "";
        return `<div class="log-entry avoid-break">
          <div class="when">${fmtWhen(e.when)}</div>
          <div>
            <div class="what">${e.text || "—"}</div>
            <div class="who">— ${e.technician_name || "Técnico"}</div>
            ${photosHtml}
          </div>
        </div>`;
      }).join("")
    : `<div class="note">Sin entradas registradas en este periodo.</div>`;

  const actividadesSection = `
    <div class="section">
      <div class="section-title">Registro de actividades</div>
      ${logEntries}
    </div>`;

  // 5. Incidencias y observaciones — .note por cada complicación
  const incidenciasBlock = incidencias.length
    ? incidencias.map(i => `<div class="note avoid-break">
        <div>
          <strong>${formatDateMX(String(i.when || "").slice(0, 10))} — ${i.technician_name || "Técnico"}</strong><br/>
          ${i.text || "—"}
        </div>
      </div>`).join("")
    : `<div class="note">Sin incidencias registradas en este periodo.</div>`;

  const incidenciasSection = `
    <div class="section">
      <div class="section-title">Incidencias y observaciones</div>
      ${incidenciasBlock}
    </div>`;

  // 6. Material utilizado — .bid-table Material · Cantidad · Fecha (SIN costos)
  const matRows = materialsLog.length
    ? materialsLog.map(m => `<tr>
        <td class="item-name">${m.material || "—"}</td>
        <td>${m.quantity != null ? m.quantity : ""}${m.unit ? " " + m.unit : ""}</td>
        <td>${m.date ? formatDateMX(m.date) : "—"}</td>
      </tr>`).join("")
    : `<tr><td colspan="3" class="item-desc">Sin materiales registrados en este periodo.</td></tr>`;

  const materialesSection = `
    <div class="section">
      <div class="section-title">Material utilizado</div>
      <table class="bid-table">
        <thead><tr><th>Material</th><th>Cantidad</th><th>Fecha</th></tr></thead>
        <tbody>${matRows}</tbody>
      </table>
    </div>`;

  // 7. Firmas — responsable de obra y cliente (enterado)
  const signBlock = `
    <div class="sign-grid">
      <div class="sign"><div class="line"></div><div class="role">Responsable de obra</div><div class="who">${generatedByName || ""}</div></div>
      <div class="sign"><div class="line"></div><div class="role">Cliente — enterado</div><div class="who">${clientName || ""}</div></div>
    </div>`;

  const inner = titlebar + metaGrid + partyBlock + actividadesSection +
    incidenciasSection + materialesSection + signBlock;
  return wrapBidDoc(inner, { family: "fam-operativo" });
}

export function bitacoraFileName(folio, clientName) {
  return `${slugify(clientName || "cliente")}-${slugify(folio || "bitacora")}.pdf`;
}

// ── CHECKLIST DE SERVICIO (fam-operativo) ────────────────────────────────────
// Ultra escaneable: se lee de un vistazo, en campo, sin leer párrafos.
// Dos modos: "blank" (imprimir y llenar a mano) o "filled" (registro de lo hecho).
// SIN IVA (no lleva montos). SIN costos ni pago del técnico.
// Reusa WorkProofChecklistItem y OpStage (aditivo, solo lectura).
export function buildChecklistHTML(opts) {
  const {
    folio, fecha, mode = "filled",
    clientName, projectTitle, serviceAddress,
    technicianName, contextLine,
    items = [], progressPct = 0,
    technicianNote, generatedByName,
  } = opts || {};

  const isBlank = mode === "blank";

  // 1. Titlebar
  const titlebar = `
    <div class="doc-titlebar">
      <div><div class="doc-title">Checklist de servicio</div></div>
      <span class="doc-type-badge">${isBlank ? "En blanco" : "Registro"}</span>
    </div>`;

  // 2. Meta grid — folio, servicio, fecha, técnico
  const metaGrid = `
    <div class="meta-grid">
      <div class="meta-item"><span class="k">Folio</span><span class="v">${folio || ""}</span></div>
      <div class="meta-item"><span class="k">Servicio</span><span class="v" style="font-size:9pt">${projectTitle || ""}</span></div>
      <div class="meta-item"><span class="k">Fecha</span><span class="v" style="font-size:9pt">${formatDateMX(fecha)}</span></div>
      <div class="meta-item"><span class="k">Técnico</span><span class="v" style="font-size:9pt">${technicianName || "—"}</span></div>
    </div>`;

  // 3. Party block — cliente y ubicación (compacto)
  const partyBlock = `
    <div class="section">
      <div class="party-block">
        <div class="to">Cliente y ubicación</div>
        <div class="name">${clientName || "Cliente"}</div>
        ${serviceAddress ? `<div class="line">${serviceAddress}</div>` : ""}
      </div>
    </div>`;

  // 4. Contexto breve — una sola línea
  const contextBlock = contextLine
    ? `<p class="muted" style="margin-bottom:var(--s-3);font-size:var(--fs-small)">${contextLine}</p>`
    : "";

  // 5. Barra de completado (ARRIBA de la lista)
  const pct = isBlank ? 0 : (progressPct || 0);
  const progressBlock = `
    <div class="section">
      <div class="progress-wrap">
        <div class="progress"><span style="width:${pct}%"></span></div>
        <span class="progress-pct">${pct}%</span>
      </div>
    </div>`;

  // 6. Checklist con puntos agrupados por sección
  const sections = [];
  const sectionMap = new Map();
  for (const item of items) {
    const sec = item.section || "Verificación";
    if (!sectionMap.has(sec)) { sectionMap.set(sec, []); sections.push(sec); }
    sectionMap.get(sec).push(item);
  }

  const checklistHtml = sections.length
    ? sections.map(sec => {
        const itemsHtml = sectionMap.get(sec).map(item => {
          const done = isBlank ? false : !!item.done;
          return `<div class="check-item${done ? " done" : ""}">
            <div class="check-box"></div>
            <div class="check-lbl">${item.label || ""}</div>
          </div>`;
        }).join("");
        return `<div class="section">
          <div class="section-title">${sec}</div>
          <div class="checklist">${itemsHtml}</div>
        </div>`;
      }).join("")
    : `<div class="note">Sin puntos de verificación. Escribe los propios al imprimir.</div>`;

  // 7. Nota del técnico (solo si hay y en modo filled)
  const noteBlock = (!isBlank && technicianNote)
    ? `<div class="section"><div class="note">${technicianNote}</div></div>`
    : "";

  // 8. Firma del responsable que verificó
  const signBlock = `
    <div class="sign-grid">
      <div class="sign"><div class="line"></div><div class="role">Responsable que verificó</div><div class="who">${!isBlank ? (generatedByName || technicianName || "") : ""}</div></div>
    </div>`;

  const inner = titlebar + metaGrid + partyBlock + contextBlock +
    progressBlock + checklistHtml + noteBlock + signBlock;
  return wrapBidDoc(inner, { family: "fam-operativo" });
}

export function checklistFileName(folio, clientName) {
  return `${slugify(clientName || "cliente")}-${slugify(folio || "checklist")}.pdf`;
}

// ── ADMINISTRACIÓN DE PROYECTO (fam-proyectos, INTERNO) ────────────────────────
// Vista integral para USO INTERNO (admin/arquitecto). Muestra costos, utilidad y margen.
// NUNCA se comparte con el cliente. Marcada con .chip.neutral "Uso interno".
export function buildAdministracionHTML(opts) {
  const {
    folio, corteFecha, clientName, projectTitle, responsable,
    avanceFisicoPct, pagadoPct, utilidad,
    diasTranscurridos, diasRestantes, salud,
    alcance = [], economia = {}, stages = [],
    riesgos = [], equipo = [], proximosPasos,
    generatedByName,
  } = opts || {};

  // Salud chip
  const saludClass = salud === "danger" ? "danger" : salud === "warn" ? "warn" : "ok";
  const saludLabel = salud === "danger" ? "Crítico" : salud === "warn" ? "Con retraso" : "En tiempo";

  // 1. Titlebar
  const titlebar = `
    <div class="doc-titlebar">
      <div><div class="doc-title">Administración de proyecto</div></div>
      <div style="display:flex;gap:8px;align-items:flex-end">
        <span class="doc-type-badge">Interno</span>
        <span class="chip neutral">Uso interno</span>
      </div>
    </div>`;

  // 2. Meta grid
  const metaGrid = `
    <div class="meta-grid">
      <div class="meta-item"><span class="k">Folio</span><span class="v">${folio || ""}</span></div>
      <div class="meta-item"><span class="k">Proyecto</span><span class="v" style="font-size:9pt">${projectTitle || ""}</span></div>
      <div class="meta-item"><span class="k">Cliente</span><span class="v" style="font-size:9pt">${clientName || ""}</span></div>
      <div class="meta-item"><span class="k">Responsable</span><span class="v" style="font-size:9pt">${responsable || "—"}</span></div>
      <div class="meta-item"><span class="k">Corte al</span><span class="v" style="font-size:9pt">${formatDateMX(corteFecha)}</span></div>
    </div>`;

  // 3. Estado general — KPIs + progress + salud chip
  const kpiGrid = `
    <div class="grid-4">
      <div class="kpi accent">
        <span class="k">Avance físico</span>
        <span class="v">${avanceFisicoPct || 0}%</span>
        <span class="sub">Etapas completadas</span>
      </div>
      <div class="kpi">
        <span class="k">% Pagado</span>
        <span class="v">${pagadoPct || 0}%</span>
        <span class="sub">Del contratado</span>
      </div>
      <div class="kpi">
        <span class="k">Utilidad estimada</span>
        <span class="v" style="font-size:14pt">${money(utilidad)}</span>
        <span class="sub">MXN</span>
      </div>
      <div class="kpi">
        <span class="k">Días</span>
        <span class="v" style="font-size:14pt">${diasTranscurridos || 0}<span class="muted"> / ${diasRestantes || 0}</span></span>
        <span class="sub">Transcurridos / restantes</span>
      </div>
    </div>`;

  const progressBlock = `
    <div class="progress-wrap" style="margin-top:var(--s-3)">
      <div class="progress"><span style="width:${avanceFisicoPct || 0}%"></span></div>
      <span class="progress-pct">${avanceFisicoPct || 0}%</span>
      <span class="chip ${saludClass}" style="margin-left:var(--s-2)">${saludLabel}</span>
    </div>`;

  // 4. Alcance y entregables
  const alcanceRows = alcance.length
    ? alcance.map(a => `<tr>
        <td class="item-name">${a.concepto || "—"}${a.es_extra ? ' <span class="chip neutral" style="font-size:6pt;padding:1px 5px">Extra</span>' : ""}</td>
        <td>${a.cantidad != null ? a.cantidad : ""}</td>
        <td class="num">${money(a.importe)}</td>
      </tr>`).join("")
    : `<tr><td colspan="3" class="item-desc">Sin conceptos registrados</td></tr>`;

  // 5. Hitos y cronograma (timeline)
  const tlItems = stages.length
    ? stages.map(s => {
        const cls = s.status === "done" ? "done" : s.status === "active" ? "active" : "";
        const dateRange = [s.start_date, s.end_date].filter(Boolean).map(formatDateMX).join(" – ");
        const realDate = s.real_end ? `Real: ${formatDateMX(s.real_end)}` : "";
        const statusLbl = s.status === "done" ? "Completado" : s.status === "active" ? "En curso" : "Pendiente";
        return `<div class="tl-item ${cls}">
          <div class="tl-date">${dateRange || "Por programar"}</div>
          <div class="tl-title">${s.name || "Etapa"}</div>
          <div class="tl-desc">${realDate || statusLbl}</div>
        </div>`;
      }).join("")
    : '<div class="tl-desc">Sin etapas definidas.</div>';

  // 6. Economía del proyecto (INTERNO)
  const eco = economia || {};
  const ecoRows = `
    <tr><td class="item-name">Ingreso contratado</td><td class="num">${money(eco.ingreso)}</td></tr>
    ${eco.extras > 0 ? `<tr><td class="item-name">Extras autorizados (+)</td><td class="num">${money(eco.extras)}</td></tr>` : ""}
    <tr><td>Costo de materiales (real)</td><td class="num">-${money(eco.costo_materiales)}</td></tr>
    <tr><td>Costo de mano de obra</td><td class="num">-${money(eco.costo_mano_obra)}</td></tr>
    ${eco.otros_gastos > 0 ? `<tr><td>Otros gastos</td><td class="num">-${money(eco.otros_gastos)}</td></tr>` : ""}
    <tr style="border-top:2px solid var(--bid-navy)">
      <td class="item-name" style="font-weight:800;color:var(--bid-navy)">UTILIDAD</td>
      <td class="num" style="font-weight:800;color:var(--bid-navy);font-size:var(--fs-h3)">${money(eco.utilidad)}</td>
    </tr>
    <tr><td class="muted">Margen %</td><td class="num" style="font-weight:700">${eco.margen_pct || 0}%</td></tr>
    ${eco.estimado_total != null ? `
      <tr><td class="item-desc" colspan="2" style="padding-top:var(--s-3)">Comparativo BIDAI (estimado vs real)</td></tr>
      <tr><td class="muted">Estimado BIDAI</td><td class="num">${money(eco.estimado_total)}</td></tr>
      <tr><td class="muted">Real total</td><td class="num">${money(eco.real_total)}</td></tr>
      <tr><td class="muted">Desviación</td><td class="num" style="font-weight:700;color:${(eco.desviacion_pct || 0) > 10 ? 'var(--danger)' : 'var(--ok)'}">${eco.desviacion_pct || 0}%</td></tr>
    ` : ""}
  `;

  // 7. Riesgos y decisiones
  const riesgoRows = riesgos.length
    ? riesgos.map(r => {
        const sevClass = r.severity === "critical" ? "danger" : r.severity === "warning" ? "warn" : "info";
        return `<tr>
          <td><span class="chip ${sevClass}" style="font-size:6pt;padding:1px 5px">${r.tipo || "Info"}</span></td>
          <td>${r.descripcion || "—"}</td>
          <td>${r.fecha ? formatDateMX(r.fecha) : "—"}</td>
          <td>${r.actor || "—"}</td>
        </tr>`;
      }).join("")
    : `<tr><td colspan="4" class="item-desc">Sin riesgos ni decisiones registradas</td></tr>`;

  // 8. Equipo
  const teamRows = equipo.length
    ? equipo.map(t => `<div class="team-row">
        <span class="role">${t.role || "Personal"}</span>
        <span class="count">${t.count || 0} persona(s)</span>
        <span class="count">${t.jornadas || 0} jornada(s)</span>
      </div>`).join("")
    : '<div class="tl-desc">Sin personal asignado.</div>';

  // 9. Próximos pasos
  const nextBlock = proximosPasos
    ? `<div class="next">
        <div class="icon">→</div>
        <div>
          <div class="k">Próximos pasos</div>
          <div class="v">${proximosPasos}</div>
        </div>
      </div>`
    : "";

  const inner = titlebar + metaGrid + `
    <div class="section">
      <div class="section-title">Estado general</div>
      ${kpiGrid}
      ${progressBlock}
    </div>
    <div class="section">
      <div class="section-title">Alcance y entregables</div>
      <table class="bid-table">
        <thead><tr><th>Concepto</th><th>Cantidad</th><th class="num">Importe</th></tr></thead>
        <tbody>${alcanceRows}</tbody>
      </table>
    </div>
    <div class="section">
      <div class="section-title">Hitos y cronograma</div>
      <div class="timeline">${tlItems}</div>
    </div>
    <div class="section">
      <div class="section-title">Economía del proyecto <span class="chip neutral" style="font-size:6pt;padding:1px 5px;margin-left:4px">Interno</span></div>
      <table class="bid-table">
        <thead><tr><th>Concepto</th><th class="num">Importe</th></tr></thead>
        <tbody>${ecoRows}</tbody>
      </table>
    </div>
    <div class="section">
      <div class="section-title">Riesgos y decisiones</div>
      <table class="bid-table">
        <thead><tr><th>Tipo</th><th>Descripción</th><th>Fecha</th><th>Quién</th></tr></thead>
        <tbody>${riesgoRows}</tbody>
      </table>
    </div>
    <div class="section">
      <div class="section-title">Equipo asignado</div>
      <div class="team">${teamRows}</div>
    </div>
    ${nextBlock ? `<div class="section">${nextBlock}</div>` : ""}
  `;

  return wrapBidDoc(inner, { family: "fam-proyectos" });
}

export function administracionFileName(folio, clientName) {
  return `${slugify(clientName || "cliente")}-${slugify(folio || "administracion")}.pdf`;
}

// Reconstruye el HTML de un DocumentoProyecto desde sus datos guardados (sin
// almacenar el HTML pesado en la entidad — se regenera bajo demanda).
export function htmlFromDocumentoRecord(doc) {
  if (!doc) return "";
  if (doc.doc_type === "recibo") {
    const amt = Number(doc.amount || 0);
    const rate = Number(doc.iva_rate || 0);
    const ivaAmount = Number(doc.iva_amount || 0);
    const total = Number(doc.total || 0);
    return buildReciboHTML({
      folio: doc.folio, fecha: (doc.created_date || "").slice(0, 10),
      clientName: doc.client_name, clientPhone: doc.client_phone,
      projectTitle: doc.project_title,
      payment_concept: doc.payment_concept, amount: amt, ivaRate: rate,
      ivaAmount, total, payment_method: doc.payment_method,
      status: doc.status, saldoPendiente: doc.saldo_pendiente,
      notes: doc.notes, generatedByName: doc.generated_by_name,
    });
  }
  if (doc.doc_type === "cronograma") {
    const stages = (doc.stages_snapshot || []).map((s) => ({
      name: s.name, start_date: s.start_date, end_date: s.end_date,
      status: s.status, progress: s.progress,
    }));
    const totalStages = stages.length;
    const hechas = stages.filter((s) => s.status === "done").length;
    const progressPct = totalStages ? Math.round((hechas / totalStages) * 100) : 0;
    return buildCronogramaHTML({
      folio: doc.folio, fecha: (doc.created_date || "").slice(0, 10),
      clientName: doc.client_name, projectTitle: doc.project_title,
      stages, progressPct, hechas, total: totalStages,
      endDate: "", team: [], nextMilestone: null,
      cronogramaStatus: doc.cronograma_status || "",
      bidSignedBy: doc.bid_signed_by, bidSignedAt: doc.bid_signed_at, bidSignatureUrl: doc.bid_signature_url,
      clientSignedBy: doc.client_signed_by, clientSignedAt: doc.client_signed_at, clientSignatureUrl: doc.client_signature_url,
    });
  }
  if (doc.doc_type === "orden_trabajo") {
    return buildOrdenTrabajoHTML({
      folio: doc.folio, fecha: (doc.created_date || "").slice(0, 10),
      clientName: doc.client_name, clientPhone: doc.client_phone,
      serviceAddress: doc.service_address,
      technicianName: doc.technician_name,
      technicianSpecialty: doc.technician_specialty,
      shiftLabel: doc.shift_label,
      serviceDate: doc.service_date, serviceTime: doc.service_time,
      priority: doc.priority, projectTitle: doc.project_title,
      stages: doc.stages_snapshot || [],
      materials: doc.materials_snapshot || [],
      accessNotes: doc.access_notes,
    });
  }
  if (doc.doc_type === "reporte_avance") {
    return buildReporteAvanceHTML({
      folio: doc.folio, corteFecha: doc.corte_fecha || (doc.created_date || "").slice(0, 10),
      semanaLabel: doc.semana_label || "",
      clientName: doc.client_name, clientPhone: doc.client_phone,
      projectTitle: doc.project_title, serviceAddress: doc.service_address,
      avanceFisicoPct: doc.avance_fisico_pct, pagadoPct: doc.pagado_pct,
      nextMilestoneLabel: doc.next_milestone_label, diasRestantes: doc.dias_restantes,
      stages: doc.stages_snapshot || [],
      contratado: doc.contratado, pagado: doc.pagado, saldoPendiente: doc.saldo_pendiente,
      ivaRate: doc.iva_rate, ivaAmount: doc.iva_amount,
      evidence: doc.evidence_snapshot || [], team: doc.team_snapshot || [],
      notaEjecutiva: doc.nota_ejecutiva, endDate: doc.next_milestone_date || "",
    });
  }
  if (doc.doc_type === "bitacora") {
    const entries = (doc.entries_snapshot || []).map(e => ({
      when: e.when,
      text: e.text,
      technician_name: e.technician_name,
      audio_url: e.audio_url,
      category: e.category,
      photos: e.photos || [],
    }));
    const incidencias = (doc.incidencias_snapshot || []).map(i => ({
      when: i.when,
      text: i.text,
      technician_name: i.technician_name,
    }));
    const materialsLog = (doc.materials_log_snapshot || []).map(m => ({
      material: m.material,
      quantity: m.quantity,
      unit: m.unit,
      date: m.date,
    }));
    const fmtFecha = (s) => {
      if (!s) return "—";
      const [y, m, d] = s.slice(0, 10).split("-");
      return `${d}/${m}/${y}`;
    };
    const periodoLabel = (doc.periodo_start || doc.periodo_end)
      ? `Del ${fmtFecha(doc.periodo_start)} al ${fmtFecha(doc.periodo_end)}`
      : "";
    return buildBitacoraHTML({
      folio: doc.folio,
      fecha: (doc.created_date || "").slice(0, 10),
      periodoStart: doc.periodo_start,
      periodoEnd: doc.periodo_end,
      periodoLabel,
      clientName: doc.client_name,
      projectTitle: doc.project_title,
      serviceAddress: doc.service_address,
      entries,
      incidencias,
      materialsLog,
      generatedByName: doc.generated_by_name || "",
    });
  }
  if (doc.doc_type === "reporte_tecnico") {
    return buildReporteTecnicoHTML({
      folio: doc.folio,
      fecha: (doc.arrival_at || doc.created_date || "").slice(0, 10),
      arrivalAt: doc.arrival_at || "",
      inspectorName: doc.inspector_name || doc.generated_by_name || "",
      clientName: doc.client_name,
      serviceAddress: doc.service_address,
      projectTitle: doc.project_title,
      diagnostico: doc.diagnostico,
      hallazgos: doc.hallazgos_snapshot || [],
      recomendaciones: doc.recomendaciones_snapshot || [],
      evidence: doc.evidence_snapshot || [],
      conclusion: doc.conclusion,
    });
  }
  if (doc.doc_type === "checklist") {
    const items = (doc.checklist_items_snapshot || []).map(i => ({
      section: i.section,
      label: i.label,
      done: i.done,
      answer: i.answer || "",
    }));
    return buildChecklistHTML({
      folio: doc.folio,
      fecha: (doc.created_date || "").slice(0, 10),
      mode: doc.checklist_mode || "filled",
      clientName: doc.client_name,
      projectTitle: doc.project_title,
      serviceAddress: doc.service_address,
      technicianName: doc.technician_name || "",
      contextLine: doc.checklist_context || "",
      items,
      progressPct: doc.checklist_progress_pct || 0,
      technicianNote: doc.notes || "",
      generatedByName: doc.generated_by_name || "",
    });
  }
  if (doc.doc_type === "administracion") {
    return buildAdministracionHTML({
      folio: doc.folio,
      corteFecha: doc.corte_fecha || (doc.created_date || "").slice(0, 10),
      clientName: doc.client_name,
      projectTitle: doc.project_title,
      responsable: "",
      avanceFisicoPct: doc.avance_fisico_pct || 0,
      pagadoPct: doc.pagado_pct || 0,
      utilidad: doc.admin_utilidad || 0,
      diasTranscurridos: doc.admin_dias_transcurridos || 0,
      diasRestantes: doc.dias_restantes || 0,
      salud: doc.admin_salud || "ok",
      alcance: doc.admin_alcance_snapshot || [],
      economia: doc.admin_economia_snapshot || {},
      stages: doc.stages_snapshot || [],
      riesgos: doc.admin_riesgos_snapshot || [],
      equipo: doc.admin_equipo_snapshot || [],
      proximosPasos: doc.admin_proximos_pasos || "",
      generatedByName: doc.generated_by_name || "",
    });
  }
  return "";
}