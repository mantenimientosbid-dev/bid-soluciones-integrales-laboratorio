import { createClientFromRequest } from 'npm:@base44/sdk@0.8.23';
import { jsPDF } from 'npm:jspdf@4.0.0';

const PLANS = [
  { id: "1mes",   label: "Plan 1 Mes",   months: 1,  discount: 0,    color: [220, 38, 38]  },
  { id: "3meses", label: "Plan 3 Meses", months: 3,  discount: 0.05, color: [37, 99, 235]  },
  { id: "6meses", label: "Plan 6 Meses", months: 6,  discount: 0.10, color: [5, 150, 105]  },
  { id: "anual",  label: "Plan Anual",   months: 12, discount: 0.15, color: [124, 58, 237] },
];

// BID Brand colors
const BID_NAVY  = [15, 37, 84];
const BID_BLUE  = [30, 58, 138];
const BID_GOLD  = [245, 158, 11];
const BID_LIGHT = [240, 245, 255];

function distributePlan(issues, months) {
  const order = { urgente: 0, alta: 1, media: 2, baja: 3 };
  const sorted = [...issues].sort((a, b) => (order[a.issue?.priority] ?? 2) - (order[b.issue?.priority] ?? 2));
  const batches = Array.from({ length: months }, (_, i) => ({ month: i + 1, issues: [] }));
  if (months === 1) { batches[0].issues = sorted; }
  else {
    const groups = [
      sorted.filter(i => i.issue?.priority === "urgente"),
      sorted.filter(i => i.issue?.priority === "alta"),
      sorted.filter(i => i.issue?.priority === "media"),
      sorted.filter(i => i.issue?.priority === "baja"),
    ].filter(g => g.length > 0);
    const mPerGroup = Math.max(1, Math.floor(months / groups.length));
    let mIdx = 0;
    groups.forEach((group, gi) => {
      const start = mIdx;
      const end = gi === groups.length - 1 ? months : Math.min(start + mPerGroup, months);
      const nm = end - start;
      const pm = Math.ceil(group.length / nm);
      group.forEach((issue, i) => {
        const t = start + Math.floor(i / pm);
        batches[Math.min(t, months - 1)].issues.push(issue);
      });
      mIdx = end;
    });
  }
  return batches.filter(b => b.issues.length > 0);
}

async function fetchImageAsBase64(url) {
  const res = await fetch(url);
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function drawHeader(doc, W, H, title, subtitle) {
  // Navy band
  doc.setFillColor(...BID_NAVY);
  doc.rect(0, 0, W, 18, 'F');
  // Gold accent strip
  doc.setFillColor(...BID_GOLD);
  doc.rect(0, 18, W, 2, 'F');
  // Title
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text(title, 15, 12);
  if (subtitle) {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(200, 210, 230);
    doc.text(subtitle, W - 15, 12, { align: 'right' });
  }
}

function drawFooter(doc, W, H, pageNum, totalPages, today) {
  doc.setFillColor(...BID_NAVY);
  doc.rect(0, H - 11, W, 11, 'F');
  doc.setFillColor(...BID_GOLD);
  doc.rect(0, H - 12.5, W, 1.5, 'F');
  doc.setTextColor(180, 190, 210);
  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.text('BID Soluciones Integrales  ·  bidsoluciones.mx  ·  Reporte generado el ' + today, 15, H - 5);
  doc.setTextColor(255, 255, 255);
  doc.text(`${pageNum} / ${totalPages}`, W - 15, H - 5, { align: 'right' });
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const { profile, issues } = await req.json();

    const today = new Date().toLocaleDateString('es-MX', { year: 'numeric', month: 'long', day: 'numeric' });
    const totalBase = issues.reduce((s, i) => s + (i.issue?.price_min || 0), 0);
    const W = 210, H = 297, M = 15;

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    // ═══════════════════════════════════════════
    // PAGE 1: COVER
    // ═══════════════════════════════════════════

    // Full navy background
    doc.setFillColor(...BID_NAVY);
    doc.rect(0, 0, W, H, 'F');

    // Gold accent diagonal strip at top
    doc.setFillColor(...BID_GOLD);
    doc.rect(0, 0, W, 4, 'F');

    // Decorative circles
    doc.setFillColor(30, 58, 138);
    doc.circle(W - 10, 80, 60, 'F');
    doc.setFillColor(20, 45, 100);
    doc.circle(-10, H - 60, 80, 'F');

    // BID Logo text (since we can't embed image directly)
    doc.setTextColor(...BID_GOLD);
    doc.setFontSize(28);
    doc.setFont('helvetica', 'bold');
    doc.text('BID', M, 40);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(200, 210, 230);
    doc.text('SOLUCIONES INTEGRALES', M, 47);

    // Gold divider
    doc.setFillColor(...BID_GOLD);
    doc.rect(M, 52, 40, 1.5, 'F');

    // Main title
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(26);
    doc.setFont('helvetica', 'bold');
    doc.text('REPORTE DE', M, 80);
    doc.text('DIAGNÓSTICO', M, 92);

    // Gold subtitle
    doc.setFontSize(13);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...BID_GOLD);
    doc.text('Diagnóstico Visual de Mantenimiento', M, 104);

    // Divider
    doc.setFillColor(60, 90, 140);
    doc.rect(M, 110, W - M * 2, 0.5, 'F');

    // Condo name
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text(profile.condoName || 'Condominio', M, 122);

    // Condo details
    const details = [
      ['📍 Dirección:', profile.address || '-'],
      ['🏙️ Ciudad:', profile.city || '-'],
      ['🏠 Unidades:', profile.totalUnits ? `${profile.totalUnits} propiedades` : '-'],
      ['👤 Administrador:', profile.adminName || '-'],
      ['📧 Correo:', profile.adminEmail || '-'],
      ['📞 Teléfono:', profile.adminPhone || '-'],
    ];

    let dy = 134;
    details.forEach(([label, value]) => {
      doc.setFontSize(8.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(180, 200, 230);
      doc.text(label, M, dy);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(230, 235, 250);
      doc.text(String(value), M + 38, dy, { maxWidth: W - M - 40 });
      dy += 8;
    });

    // Amenidades
    if (profile.amenidades?.length > 0) {
      const LABELS = { casa_club: 'Casa Club', alberca: 'Alberca', juegos: 'Juegos', gimnasio: 'Gimnasio', salon: 'Salón', vigilancia: 'Vigilancia' };
      doc.setFillColor(30, 58, 138);
      doc.roundedRect(M, dy + 2, W - M * 2, 12, 3, 3, 'F');
      doc.setTextColor(...BID_GOLD);
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.text('Amenidades: ' + profile.amenidades.map(a => LABELS[a] || a).join('  ·  '), M + 4, dy + 9);
      dy += 16;
    }

    // Summary box
    doc.setFillColor(...BID_GOLD);
    doc.roundedRect(M, H - 65, W - M * 2, 38, 4, 4, 'F');
    doc.setTextColor(...BID_NAVY);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text('RESUMEN DEL DIAGNÓSTICO', M + 6, H - 53);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Problemas detectados: ${issues.length}`, M + 6, H - 44);
    doc.text(`Estimado total: $${totalBase.toLocaleString()} MXN`, M + 6, H - 36);
    doc.text(`Fecha del diagnóstico: ${today}`, M + 6, H - 28);

    // Bottom strip
    doc.setFillColor(...BID_GOLD);
    doc.rect(0, H - 10, W, 10, 'F');
    doc.setTextColor(...BID_NAVY);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.text('BID Soluciones Integrales  ·  bidsoluciones.mx', W / 2, H - 4, { align: 'center' });

    // ═══════════════════════════════════════════
    // ISSUES PAGES
    // ═══════════════════════════════════════════
    const chunks = [];
    for (let i = 0; i < issues.length; i += 2) chunks.push(issues.slice(i, i + 2));

    for (let ci = 0; ci < chunks.length; ci++) {
      doc.addPage();
      const chunk = chunks[ci];

      // temp placeholder for footer (page num added at end)
      drawHeader(doc, W, H,
        'PROBLEMAS DETECTADOS',
        `${profile.condoName} · Página ${ci + 2}`
      );

      let iy = 28;

      for (let ii = 0; ii < chunk.length; ii++) {
        const photo = chunk[ii];
        const issue = photo.issue;
        const isLast = ii === chunk.length - 1;

        // Issue card background
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(M, iy, W - M * 2, 110, 4, 4, 'F');
        doc.setDrawColor(220, 225, 235);
        doc.roundedRect(M, iy, W - M * 2, 110, 4, 4, 'S');

        // Priority color tag
        const pc = issue.priority === "urgente" ? [220, 38, 38] :
                   issue.priority === "alta"    ? [234, 88, 12] :
                   issue.priority === "media"   ? [37, 99, 235] : [107, 114, 128];
        doc.setFillColor(...pc);
        doc.roundedRect(M, iy, W - M * 2, 8, 4, 4, 'F');
        doc.rect(M, iy + 4, W - M * 2, 4, 'F'); // bottom fill to square off bottom
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        const AREA_LABELS = { jardin: '🌿 Jardín', pasillo: '🚶 Pasillos', alberca: '🏊 Alberca', estacionamiento: '🅿️ Estacionamiento', seguridad: '🔒 Seguridad', fachada: '🏢 Fachada', azotea: '🏠 Azotea', otro: '📌 Otro' };
        doc.text(`${(issue.priority || '').toUpperCase()}  ·  ${AREA_LABELS[photo.areaId] || photo.areaId}`, M + 4, iy + 6);

        // Image
        let imgData = null;
        try { imgData = await fetchImageAsBase64(photo.url); } catch (e) {}
        if (imgData) {
          try { doc.addImage('data:image/jpeg;base64,' + imgData, 'JPEG', M + 3, iy + 12, 68, 55); } catch (e) {}
        } else {
          doc.setFillColor(220, 225, 235);
          doc.roundedRect(M + 3, iy + 12, 68, 55, 2, 2, 'F');
          doc.setTextColor(150, 150, 150);
          doc.setFontSize(7);
          doc.text('Sin imagen', M + 3 + 34, iy + 40, { align: 'center' });
        }

        // Issue text
        const tx = M + 76;
        const tw = W - tx - M;

        doc.setTextColor(...BID_NAVY);
        doc.setFontSize(11);
        doc.setFont('helvetica', 'bold');
        const titleLines = doc.splitTextToSize(issue.issue_title || 'Problema detectado', tw);
        doc.text(titleLines, tx, iy + 20);

        const titleH = titleLines.length * 6;
        let ty = iy + 20 + titleH + 4;

        doc.setFillColor(...pc);
        doc.roundedRect(tx, ty - 4, Math.min(30, tw), 6, 1.5, 1.5, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(6.5);
        doc.text((issue.priority || '').toUpperCase(), tx + 2, ty + 0.5);

        ty += 8;
        doc.setTextColor(80, 80, 80);
        doc.setFontSize(8.5);
        doc.setFont('helvetica', 'bold');
        doc.text('Categoría:', tx, ty);
        doc.setFont('helvetica', 'normal');
        doc.text(issue.category || '-', tx + 22, ty);
        ty += 7;

        doc.setFont('helvetica', 'bold');
        doc.text('Servicio:', tx, ty);
        doc.setFont('helvetica', 'normal');
        const svcLines = doc.splitTextToSize(issue.service || '-', tw - 22);
        doc.text(svcLines, tx + 22, ty);
        ty += svcLines.length * 5.5 + 5;

        // Price box
        doc.setFillColor(...BID_LIGHT);
        doc.roundedRect(tx, ty - 4, tw, 14, 2, 2, 'F');
        doc.setTextColor(...BID_BLUE);
        doc.setFontSize(9);
        doc.setFont('helvetica', 'bold');
        doc.text(`Estimado: $${(issue.price_min || 0).toLocaleString()} – $${(issue.price_max || 0).toLocaleString()} MXN`, tx + 3, ty + 5);

        iy += 115;
      }
    }

    // ═══════════════════════════════════════════
    // PLANS PAGE
    // ═══════════════════════════════════════════
    doc.addPage();
    drawHeader(doc, W, H, 'PLANES DE MANTENIMIENTO', profile.condoName);

    let py = 27;

    // Intro
    doc.setTextColor(80, 80, 80);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`Distribución de ${issues.length} mantenimientos en 4 opciones de plan. Total base: $${totalBase.toLocaleString()} MXN`, M, py);
    py += 8;

    for (const plan of PLANS) {
      const batches = distributePlan(issues, plan.months);
      const activeMonths = batches.length;
      const maxPerMonth = batches.reduce((m, b) => Math.max(m, b.issues.length), 0);

      // Plan header bar
      doc.setFillColor(...plan.color);
      doc.roundedRect(M, py, W - M * 2, 11, 3, 3, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(9.5);
      doc.setFont('helvetica', 'bold');
      doc.text(plan.label, M + 4, py + 7.5);

      const planSummary = `${issues.length} servicios en ${activeMonths} ${activeMonths === 1 ? 'mes' : 'meses'}  ·  máx. ${maxPerMonth} por mes`;
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.text(planSummary, W - M - 4, py + 7.5, { align: 'right' });

      py += 13;

      // Schedule
      doc.setFillColor(248, 250, 252);
      doc.rect(M, py, W - M * 2, batches.slice(0, 4).length * 7 + 4, 'F');

      batches.slice(0, 4).forEach((batch, bi) => {
        const titles = batch.issues.map(p => p.issue?.issue_title || 'Mantenimiento').join(' / ');
        doc.setTextColor(...plan.color);
        doc.setFontSize(7.5);
        doc.setFont('helvetica', 'bold');
        doc.text(`Mes ${batch.month}:`, M + 3, py + 5.5 + bi * 7);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(70, 70, 70);
        doc.text(titles, M + 22, py + 5.5 + bi * 7, { maxWidth: W - M * 2 - 26 });
      });

      py += batches.slice(0, 4).length * 7 + 4;
      if (batches.length > 4) {
        doc.setTextColor(150, 150, 150);
        doc.setFontSize(7);
        doc.text(`  ...y ${batches.length - 4} etapas adicionales`, M + 3, py + 4);
        py += 7;
      }
      py += 6;
    }

    // CTA box at bottom
    if (py < H - 45) {
      doc.setFillColor(...BID_GOLD);
      doc.roundedRect(M, H - 40, W - M * 2, 24, 4, 4, 'F');
      doc.setTextColor(...BID_NAVY);
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text('¿Listo para iniciar? Contáctanos:', M + 5, H - 29);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.text('📧 mantenimientosbid@gmail.com  ·  bidsoluciones.mx', M + 5, H - 21);
    }

    // Add footers to all pages
    const totalPages = doc.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      if (p > 1) drawFooter(doc, W, H, p, totalPages, today);
    }

    const pdfBytes = doc.output('arraybuffer');
    const file = new File([pdfBytes], `reporte-${(profile.condoName || 'condominio').replace(/\s+/g, '-').toLowerCase()}.pdf`, { type: 'application/pdf' });
    const { file_url } = await base44.asServiceRole.integrations.Core.UploadFile({ file });

    // ─── Email ───
    if (profile.adminEmail) {
      const issuesList = issues.slice(0, 10).map((p, i) =>
        `<tr style="background:${i % 2 === 0 ? '#f8fafc' : 'white'}">
          <td style="padding:7px 10px;border-bottom:1px solid #eee;font-size:13px">${i + 1}. ${p.issue?.issue_title || '-'}</td>
          <td style="padding:7px 10px;border-bottom:1px solid #eee">
            <span style="background:${p.issue?.priority === 'urgente' ? '#fee2e2' : p.issue?.priority === 'alta' ? '#fff7ed' : '#eff6ff'};color:${p.issue?.priority === 'urgente' ? '#b91c1c' : p.issue?.priority === 'alta' ? '#c2410c' : '#1d4ed8'};padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:bold">${p.issue?.priority || '-'}</span>
          </td>
          <td style="padding:7px 10px;border-bottom:1px solid #eee;font-size:13px;font-weight:bold;color:#1e3a8a">$${(p.issue?.price_min || 0).toLocaleString()}-$${(p.issue?.price_max || 0).toLocaleString()}</td>
        </tr>`
      ).join('');

      const plansHtml = PLANS.map(pl => {
        const b = distributePlan(issues, pl.months);
        const activeMonths = b.length;
        const maxPerMonth = b.reduce((m, bt) => Math.max(m, bt.issues.length), 0);
        return `<tr>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;font-weight:bold;color:#0f2554">${pl.label}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;color:#1e3a8a">${issues.length} servicios en ${activeMonths} ${activeMonths === 1 ? 'mes' : 'meses'}</td>
          <td style="padding:8px 12px;border-bottom:1px solid #eee;color:#374151">máx. ${maxPerMonth} servicios/mes</td>
        </tr>`;
      }).join('');

      await base44.asServiceRole.integrations.Core.SendEmail({
        from_name: 'BID Soluciones Integrales',
        to: profile.adminEmail,
        subject: `📋 Reporte de Diagnóstico – ${profile.condoName}`,
        body: `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:620px;margin:24px auto;background:white;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.1)">
  
  <!-- Header -->
  <div style="background:#0f2554;padding:32px 28px 24px">
    <div style="margin-bottom:10px">
      <span style="color:#f59e0b;font-size:26px;font-weight:900;letter-spacing:-0.5px">BID</span>
      <span style="color:rgba(255,255,255,0.5);font-size:10px;display:block;letter-spacing:2px;margin-top:-4px">SOLUCIONES INTEGRALES</span>
    </div>
    <div style="height:2px;background:#f59e0b;width:40px;margin-bottom:16px"></div>
    <h1 style="color:white;margin:0;font-size:22px;font-weight:900">Reporte de Diagnóstico</h1>
    <p style="color:rgba(255,255,255,0.6);margin:6px 0 0;font-size:14px">${profile.condoName} · ${today}</p>
  </div>

  <!-- Greeting -->
  <div style="padding:24px 28px 0">
    <p style="color:#374151;font-size:15px;margin:0 0 8px">Estimado/a <strong>${profile.adminName}</strong>,</p>
    <p style="color:#6b7280;font-size:14px;margin:0 0 20px">A continuación encontrará el informe completo del diagnóstico visual realizado en su condominio por el equipo de BID Soluciones Integrales.</p>
  </div>

  <!-- Stats row -->
  <div style="display:flex;gap:0;margin:0 28px 24px;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb">
    <div style="flex:1;text-align:center;padding:16px 8px;background:#f8fafc;border-right:1px solid #e5e7eb">
      <div style="font-size:24px;font-weight:900;color:#0f2554">${issues.length}</div>
      <div style="font-size:11px;color:#6b7280;margin-top:2px">Problemas</div>
    </div>
    <div style="flex:1;text-align:center;padding:16px 8px;background:#f8fafc;border-right:1px solid #e5e7eb">
      <div style="font-size:24px;font-weight:900;color:#dc2626">${issues.filter(i => i.issue?.priority === 'urgente').length}</div>
      <div style="font-size:11px;color:#6b7280;margin-top:2px">Urgentes</div>
    </div>
    <div style="flex:1;text-align:center;padding:16px 8px;background:#f8fafc">
      <div style="font-size:20px;font-weight:900;color:#1e3a8a">$${totalBase.toLocaleString()}</div>
      <div style="font-size:11px;color:#6b7280;margin-top:2px">Estimado MXN</div>
    </div>
  </div>

  <!-- Issues table -->
  <div style="padding:0 28px 24px">
    <h2 style="color:#0f2554;font-size:15px;font-weight:700;margin:0 0 12px">📋 Problemas Detectados</h2>
    <table style="width:100%;border-collapse:collapse;border-radius:8px;overflow:hidden;border:1px solid #e5e7eb">
      <thead><tr style="background:#0f2554">
        <th style="padding:9px 10px;text-align:left;color:white;font-size:12px">Problema</th>
        <th style="padding:9px 10px;text-align:left;color:white;font-size:12px">Prioridad</th>
        <th style="padding:9px 10px;text-align:left;color:white;font-size:12px">Estimado</th>
      </tr></thead>
      <tbody>${issuesList}${issues.length > 10 ? '<tr><td colspan="3" style="padding:8px 10px;color:#9ca3af;font-size:12px">... y ${issues.length - 10} problemas más en el PDF</td></tr>' : ''}</tbody>
    </table>
  </div>

  <!-- Plans table -->
  <div style="padding:0 28px 24px">
    <h2 style="color:#0f2554;font-size:15px;font-weight:700;margin:0 0 12px">💼 Planes de Mantenimiento</h2>
    <table style="width:100%;border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden">
      <thead><tr style="background:#1e3a8a">
        <th style="padding:9px 12px;text-align:left;color:white;font-size:12px">Plan</th>
          <th style="padding:9px 12px;text-align:left;color:white;font-size:12px">Distribución</th>
          <th style="padding:9px 12px;text-align:left;color:white;font-size:12px">Carga mensual</th>
      </tr></thead>
      <tbody>${plansHtml}</tbody>
    </table>
  </div>

  <!-- CTA -->
  <div style="padding:0 28px 28px;text-align:center">
    <a href="${file_url}" style="display:inline-block;background:#1e3a8a;color:white;padding:14px 32px;border-radius:12px;text-decoration:none;font-weight:bold;font-size:15px;margin-bottom:12px">
      📄 Descargar Reporte PDF Completo
    </a>
    <p style="color:#9ca3af;font-size:12px;margin:8px 0 0">El PDF incluye todas las fotos y el detalle completo de cada problema.</p>
  </div>

  <!-- Footer -->
  <div style="background:#0f2554;padding:16px 28px;text-align:center">
    <p style="color:rgba(255,255,255,0.5);font-size:11px;margin:0">BID Soluciones Integrales · bidsoluciones.mx · mantenimientosbid@gmail.com</p>
  </div>
</div></body></html>`,
      });
    }

    return Response.json({ success: true, pdf_url: file_url });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});