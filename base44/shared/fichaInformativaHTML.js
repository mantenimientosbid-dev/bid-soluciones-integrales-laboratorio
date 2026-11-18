// ============================================================================
// FICHA INFORMATIVA · Generador de HTML con el BID Design System (fam-comercial)
// ----------------------------------------------------------------------------
// Construye el documento HTML usando EXCLUSIVAMENTE las clases definidas en
// base44/shared/bidDesignSystem.js. Si algo falta en el Design System, se AVISA
// en lugar de inventar clases o estilos.
// ============================================================================

import { wrapBidDoc, BID_LOGO_URL, BID_CONTACT } from "./bidDesignSystem.js";

export const SEGMENTO_LABELS = {
  condominio: "Condominio",
  poliza_mantenimiento: "Póliza de mantenimiento",
  negocio: "Negocio",
  individual: "Individual (hogar)",
  airbnb_anfitrion: "Airbnb / Anfitrión",
};

/**
 * Construye el HTML completo de una ficha informativa.
 * @param {object} ficha — Registro de FichaInformativa
 * @param {object} opts — { clientName, folio }
 * @returns {{ html: string, subject: string, plainText: string }}
 */
export function buildFichaHTML(ficha, { clientName = "", folio = "", paquetes = [] } = {}) {
  const segmentoLabel = SEGMENTO_LABELS[ficha.segmento] || ficha.segmento || "";

  // --- Bajada ---
  const bajadaHtml = ficha.bajada
    ? `<p style="font-size:var(--fs-h3);color:var(--ink-soft);margin-bottom:var(--s-5);line-height:1.5">${ficha.bajada}</p>`
    : "";

  // --- Party block (personalizado) ---
  const partyHtml = clientName
    ? `<div class="party-block">
         <div class="to">Para</div>
         <div class="name">${clientName}</div>
       </div>`
    : "";

  // --- Introducción ---
  const introHtml = ficha.introduccion
    ? `<div class="section"><div class="note">${ficha.introduccion}</div></div>`
    : "";

  // --- Qué incluye (scope numerado) ---
  const incluyeItems = (ficha.que_incluye || []).filter(i => i.titulo || i.descripcion);
  const incluyeHtml = incluyeItems.length
    ? `<div class="section">
         <div class="section-title">Qué incluye</div>
         <div class="scope">
           ${incluyeItems.map((item, i) => `
             <div class="scope-item">
               <div class="scope-num">${i + 1}</div>
               <div class="scope-body">
                 <div class="t">${item.titulo || ""}</div>
                 ${item.descripcion ? `<div class="d">${item.descripcion}</div>` : ""}
                 ${item.service_name ? `<div class="d" style="color:var(--bid-navy);font-weight:600">🔗 ${item.service_name}</div>` : ""}
               </div>
             </div>
           `).join("")}
         </div>
       </div>`
    : "";

  // --- Cómo funciona (process strip) ---
  const pasosItems = (ficha.como_funciona || []).filter(p => p.titulo || p.descripcion);
  const pasosHtml = pasosItems.length
    ? `<div class="section">
         <div class="section-title">Cómo funciona</div>
         <div class="process">
           ${pasosItems.map((step, i) => `
             <div class="stage">
               <span class="n">${i + 1}</span>
               <span class="lbl">${step.titulo || ""}</span>
               ${step.descripcion ? `<span class="sub">${step.descripcion}</span>` : ""}
             </div>
           `).join("")}
         </div>
       </div>`
    : "";

  // --- Beneficios y garantía ---
  const beneficiosHtml = ficha.beneficios
    ? `<div class="section">
         <div class="section-title">Beneficios y garantía</div>
         <div class="note">${ficha.beneficios}</div>
       </div>`
    : "";

  // --- Planes (grid-2 de summary.light como tarjetas comparables) ---
  const planesItems = (ficha.planes || []).filter(p => p.nombre);
  const planesHtml = (ficha.has_planes && planesItems.length)
    ? `<div class="section">
         <div class="section-title">Planes</div>
         <div class="grid-2">
           ${planesItems.map(plan => `
             <div class="summary light">
               <div class="row total">
                 <span class="k">${plan.nombre || ""}</span>
                 <span class="v">${plan.precio != null ? `$${Number(plan.precio).toLocaleString()}` : ""}</span>
               </div>
               ${(plan.caracteristicas || []).map(c => `
                 <div class="row"><span class="k">${c}</span><span class="v">✓</span></div>
               `).join("")}
               ${plan.periodo ? `<div class="row"><span class="k">Periodicidad</span><span class="v">${plan.periodo}</span></div>` : ""}
             </div>
           `).join("")}
         </div>
       </div>`
    : "";

  // --- Paquetes cerrados (opcional, pasados por el backend) ---
  const paquetesItems = (paquetes || []).filter(p => p.name);
  const paquetesHtml = paquetesItems.length
    ? `<div class="section">
         <div class="section-title">Paquetes cerrados</div>
         <div class="grid-2">
           ${paquetesItems.map(pkg => `
             <div class="summary light">
               <div class="row total">
                 <span class="k">${pkg.name || ""}</span>
                 <span class="v">${pkg.precio_paquete != null ? `$${Number(pkg.precio_paquete).toLocaleString()}` : ""}</span>
               </div>
               ${pkg.description ? `<div class="row"><span class="k">${pkg.description}</span><span class="v"></span></div>` : ""}
               ${(pkg.items || []).slice(0, 5).map(it => `<div class="row"><span class="k">✓ ${it.service_name || it.name || ""}</span><span class="v"></span></div>`).join("")}
               <div class="row"><span class="k">Valor separado</span><span class="v">$${Number(pkg.valor_separado || 0).toLocaleString()}</span></div>
               <div class="row"><span class="k">Ahorras</span><span class="v">$${Number(pkg.ahorro || 0).toLocaleString()}</span></div>
             </div>
           `).join("")}
         </div>
       </div>`
    : "";

  // --- CTA + contacto ---
  const ctaHtml = ficha.cta_texto
    ? `<div class="section">
         <div class="note" style="border-left-color:var(--bid-navy);background:var(--bid-yellow-soft)">
           <div>
             <p style="font-weight:700;color:var(--bid-navy);font-size:var(--fs-h3);margin-bottom:var(--s-2)">${ficha.cta_texto}</p>
             <p style="font-size:var(--fs-small);color:var(--ink-soft)">
               <strong>Tel:</strong> ${BID_CONTACT.phone} · <strong>Email:</strong> ${BID_CONTACT.email}<br>
               <strong>Web:</strong> ${BID_CONTACT.web}
             </p>
           </div>
         </div>
       </div>`
    : "";

  // --- Meta (folio) ---
  const metaHtml = folio
    ? `<div class="meta-grid" style="margin-bottom:var(--s-5)">
         <div class="meta-item"><span class="k">Folio</span><span class="v">${folio}</span></div>
       </div>`
    : "";

  const inner = `
    ${metaHtml}
    <div class="doc-titlebar">
      <div class="doc-title">${ficha.titulo || "Ficha informativa"}</div>
      <span class="doc-type-badge">${segmentoLabel}</span>
    </div>
    ${bajadaHtml}
    ${partyHtml}
    ${introHtml}
    ${incluyeHtml}
    ${pasosHtml}
    ${beneficiosHtml}
    ${planesHtml}
    ${paquetesHtml}
    ${ctaHtml}
  `;

  const html = wrapBidDoc(inner, { family: "fam-comercial", logoUrl: BID_LOGO_URL });
  const subject = `${ficha.titulo || "Ficha informativa"} · BID Soluciones Integrales`;
  const plainText = stripHtml(html);

  return { html, subject, plainText };
}

export function buildFichaEmailHTML(fichaHTML, clientName, publicUrl) {
  const bodyMatch = fichaHTML.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const bodyContent = bodyMatch ? bodyMatch[1] : fichaHTML;
  const styleMatch = fichaHTML.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
  const styleContent = styleMatch ? styleMatch[1] : '';
  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>${styleContent}</style>
</head>
<body style="margin:0;padding:24px;background:#F6F8F9;font-family:'Inter',sans-serif">
${bodyContent}
</body>
</html>`;
}

function stripHtml(html) {
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .trim();
}