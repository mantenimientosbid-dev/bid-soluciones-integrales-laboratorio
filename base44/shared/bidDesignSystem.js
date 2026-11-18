// ============================================================================
// BID DESIGN SYSTEM  ·  Fuente única de verdad de cómo se ve TODO documento BID
// ----------------------------------------------------------------------------
// Cotizaciones, recibos, cronogramas, órdenes, reportes y correos importan este
// archivo para leerse como un solo ecosistema, no como PDFs aislados.
//
// El CSS de abajo es el EXACTO pegado por el cliente — NO modificar tokens,
// colores ni tamaños. Si algo no está definido aquí, AVISAR en lugar de inventar.
//
// Patrón: mismo que base44/shared/cotizacionHTML.js (HTML self-contained con el
// CSS inline). Los documentos usan wrapBidDoc(innerHtml, { family }) para
// construir el HTML completo.
// ============================================================================

// Logo real que ya vive en la app (mismo del PDF de cotización).
export const BID_LOGO_URL =
  "https://media.base44.com/images/public/69b24036f78dc46ce6d92297/a464fda30_LOGOAZUL.png";
export const BID_LOGO_WHITE_URL =
  "https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png";

// Datos de contacto oficiales (usados en .doc-contact y .doc-footer).
export const BID_CONTACT = {
  phone: "+52 446 106 7045",
  email: "mantenimientosbid@gmail.com",
  web: "www.solucionesintegralesbid.com.mx",
  city: "Querétaro",
  slogan: "TU MANTENIMIENTO INTELIGENTE",
};

/* El CSS EXACTO — sin tocar un solo token. */
export const BID_DESIGN_SYSTEM_CSS = `/* ============================================================================
   BID DESIGN SYSTEM  ·  bid-design-system.css
   Soluciones Integrales BID · "Tu mantenimiento inteligente"
   ----------------------------------------------------------------------------
   This is the single source of truth for how EVERY BID document looks.
   Cotizaciones, reportes, órdenes de trabajo, cronogramas, avances de obra
   y correos all import this file so they read as one ecosystem, never as
   isolated PDFs.

   Design intent (the "why"):
   - Navy #013144 is the anchor of authority and trust. It carries structure:
     headers, section labels, the footer bar. It is the voice of the company.
   - Yellow #FFCC16 is a scalpel, not a bucket. It marks the ONE thing the eye
     should land on (a total, a status, a rule under a title). Large yellow
     fills read as cheap / Canva — so the system never uses them.
   - White space is a feature. Generous margins communicate order, process and
     transparency — the feeling that "this company has systems", which is the
     real product BID sells.
   - One typeface, many weights. A single clean technical sans keeps everything
     coherent and modern, never "Word document with colors".
   ============================================================================ */

/* ----------------------------------------------------------------------------
   1. DESIGN TOKENS
   Change a value here and it propagates to every document. Never hardcode a
   hex or a pixel in a template — reach for a token.
---------------------------------------------------------------------------- */
:root {
  /* Brand core */
  --bid-navy:        #013144;   /* primary — authority, structure */
  --bid-navy-deep:   #012534;   /* deeper navy for gradient depth   */
  --bid-navy-line:   #0A4256;   /* hairlines on navy surfaces       */
  --bid-yellow:      #FFCC16;   /* accent — the scalpel             */
  --bid-yellow-deep: #E6B400;   /* yellow text on white (contrast)  */
  --bid-yellow-soft: #FFF6D6;   /* faint highlight background        */

  /* Neutrals — a calm, technical gray scale */
  --paper:      #FFFFFF;
  --surface:    #F6F8F9;   /* zebra rows, quiet panels */
  --surface-2:  #EEF2F4;
  --border:     #DFE6E9;   /* default hairline */
  --border-2:   #C9D3D8;
  --ink:        #0E1E26;   /* body text */
  --ink-soft:   #33474F;   /* secondary text */
  --muted:      #6A7B83;   /* captions, meta labels */

  /* Status palette (chips, progress) */
  --ok:      #1F9D6B;
  --ok-soft: #E4F5EE;
  --warn:      #C98A00;
  --warn-soft: #FBEFD1;
  --info:      #1F6F9D;
  --info-soft: #E3F0F7;
  --danger:      #C0392B;
  --danger-soft: #F9E4E1;

  /* Type scale (print-tuned, in pt for PDF fidelity) */
  --fs-mega:   30pt;
  --fs-h1:     19pt;
  --fs-h2:     13pt;
  --fs-h3:     10.5pt;
  --fs-body:   9.5pt;
  --fs-small:  8.5pt;
  --fs-micro:  7pt;

  /* Spacing scale */
  --s-1: 4px;  --s-2: 8px;  --s-3: 12px; --s-4: 16px;
  --s-5: 24px; --s-6: 32px; --s-7: 48px; --s-8: 64px;

  /* Radii & elevation (restrained — this is a document, not an app) */
  --r-sm: 3px; --r-md: 6px; --r-lg: 10px;
  --shadow: 0 1px 3px rgba(1, 49, 68, 0.08), 0 6px 18px rgba(1, 49, 68, 0.06);

  --font: 'Inter', 'Segoe UI', 'Helvetica Neue', Arial, sans-serif;
}

/* ----------------------------------------------------------------------------
   2. PAGE + RESET (print / PDF)
---------------------------------------------------------------------------- */
@page {
  size: A4;
  margin: 14mm 14mm 16mm 14mm;
}

* { box-sizing: border-box; margin: 0; padding: 0; }

html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }

body {
  font-family: var(--font);
  font-size: var(--fs-body);
  line-height: 1.5;
  color: var(--ink);
  background: var(--paper);
  font-feature-settings: 'tnum' 1, 'lnum' 1; /* tabular figures for money */
}

p { margin: 0 0 var(--s-2); }
strong, b { font-weight: 700; }
a { color: var(--bid-navy); text-decoration: none; }

/* ----------------------------------------------------------------------------
   3. DOCUMENT SHELL
   .doc is the outer frame every document shares.
---------------------------------------------------------------------------- */
.doc { width: 100%; max-width: 190mm; margin: 0 auto; }

/* --- Header: brand lockup left, document meta right --- */
.doc-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding-bottom: var(--s-4);
  border-bottom: 2px solid var(--bid-navy);
  margin-bottom: var(--s-5);
}

.brand-lockup { display: flex; align-items: center; gap: var(--s-3); color: var(--bid-navy); }

/* Official logo lockup: yellow forward-arrow mark (SVG) + serif wordmark.
   The mark's faint echo uses currentColor, so the whole lockup adapts:
   navy on white headers, white on navy bars — set .brand-lockup color per context. */
/* Official logo — real image (color version for light backgrounds).
   The file lives at assets/logo/bid-logo.png; deliverables inline it as a data URI.
   For dark surfaces (navy bars, email) use assets/logo/bid-logo-white.png. */
.brand-logo { height: 58px; width: auto; display: block; flex: 0 0 auto; }
.brand-mark-svg { height: 48px; width: auto; flex: 0 0 auto; }
.brand-id { display: flex; flex-direction: column; line-height: 1; }
.brand-word {
  font-family: Georgia, 'Times New Roman', 'Times', serif;
  font-weight: 700; font-size: 22pt; letter-spacing: 2px; color: inherit;
}
.brand-sub {
  font-size: 7pt; letter-spacing: 3px; text-transform: uppercase;
  color: var(--muted); font-weight: 600; margin-top: 3px;
}

/* Text-only fallback wordmark (used only if the SVG mark is unavailable). */
.brand-mark { font-weight: 800; font-size: 26pt; letter-spacing: 1.5px; color: var(--bid-navy); line-height: 1; }
.brand-mark .dot { color: var(--bid-yellow-deep); }
.brand-meta { display: flex; flex-direction: column; gap: 2px; }
.brand-name  { font-weight: 700; font-size: var(--fs-h3); color: var(--bid-navy); }
.brand-slogan { font-size: var(--fs-micro); letter-spacing: 2px; text-transform: uppercase; color: var(--muted); font-weight: 600; }

.doc-contact {
  text-align: right;
  font-size: var(--fs-small);
  color: var(--ink-soft);
  line-height: 1.6;
}
.doc-contact .label { color: var(--muted); }

/* --- Document title zone --- */
.doc-titlebar {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  margin-bottom: var(--s-5);
}
.doc-title {
  font-size: var(--fs-h1);
  font-weight: 800;
  color: var(--bid-navy);
  letter-spacing: 0.5px;
  position: relative;
  padding-bottom: var(--s-2);
}
/* the signature yellow rule under a title */
.doc-title::after {
  content: "";
  position: absolute;
  left: 0; bottom: 0;
  width: 46px; height: 3px;
  background: var(--bid-yellow);
  border-radius: 2px;
}
.doc-type-badge {
  display: inline-block;
  font-size: var(--fs-micro);
  font-weight: 700;
  letter-spacing: 1.5px;
  text-transform: uppercase;
  color: var(--bid-navy);
  background: var(--bid-yellow-soft);
  border: 1px solid var(--bid-yellow);
  padding: 3px 10px;
  border-radius: 999px;
}

/* --- Meta block (folio / fecha / vigencia) --- */
.meta-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: var(--s-1) var(--s-5);
  text-align: right;
}
.meta-item { display: flex; flex-direction: column; }
.meta-item .k {
  font-size: var(--fs-micro);
  text-transform: uppercase;
  letter-spacing: 1px;
  color: var(--muted);
  font-weight: 600;
}
.meta-item .v { font-size: var(--fs-h3); font-weight: 700; color: var(--bid-navy); }

/* ----------------------------------------------------------------------------
   4. SECTIONS
---------------------------------------------------------------------------- */
.section { margin-bottom: var(--s-5); }
.section-title {
  display: flex;
  align-items: center;
  gap: var(--s-2);
  font-size: var(--fs-h2);
  font-weight: 700;
  color: var(--bid-navy);
  text-transform: uppercase;
  letter-spacing: 0.6px;
  margin-bottom: var(--s-3);
}
/* the yellow tick that opens every section label */
.section-title::before {
  content: "";
  width: 4px; height: 15px;
  background: var(--bid-yellow);
  border-radius: 2px;
  flex: 0 0 auto;
}

/* --- Client / recipient block --- */
.party-block {
  background: var(--surface);
  border-left: 3px solid var(--bid-navy);
  border-radius: 0 var(--r-md) var(--r-md) 0;
  padding: var(--s-3) var(--s-4);
}
.party-block .to    { font-size: var(--fs-micro); text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
.party-block .name  { font-size: var(--fs-h3); font-weight: 700; color: var(--ink); }
.party-block .line  { font-size: var(--fs-small); color: var(--ink-soft); }

/* ----------------------------------------------------------------------------
   5. TABLES  (money, items, schedules)
---------------------------------------------------------------------------- */
.bid-table { width: 100%; border-collapse: collapse; font-size: var(--fs-small); }
.bid-table thead th {
  background: var(--bid-navy);
  color: #fff;
  text-align: left;
  font-weight: 600;
  font-size: var(--fs-micro);
  text-transform: uppercase;
  letter-spacing: 0.8px;
  padding: var(--s-2) var(--s-3);
}
.bid-table thead th.num { text-align: right; }
.bid-table tbody td {
  padding: var(--s-2) var(--s-3);
  border-bottom: 1px solid var(--border);
  vertical-align: top;
}
.bid-table tbody td.num { text-align: right; font-variant-numeric: tabular-nums; }
.bid-table tbody tr:nth-child(even) td { background: var(--surface); }
.bid-table .item-name { font-weight: 600; color: var(--ink); }
.bid-table .item-desc { color: var(--muted); font-size: var(--fs-micro); }

/* ----------------------------------------------------------------------------
   6. SCOPE / INCLUYE LIST  (numbered — signals process)
---------------------------------------------------------------------------- */
.scope { display: flex; flex-direction: column; gap: var(--s-3); }
.scope-item { display: flex; gap: var(--s-3); align-items: flex-start; }
.scope-num {
  flex: 0 0 auto;
  width: 22px; height: 22px;
  border-radius: 50%;
  background: var(--bid-navy);
  color: #fff;
  font-size: var(--fs-micro);
  font-weight: 700;
  display: flex; align-items: center; justify-content: center;
}
.scope-body .t { font-weight: 700; color: var(--ink); }
.scope-body .d { color: var(--ink-soft); font-size: var(--fs-small); }

/* ----------------------------------------------------------------------------
   7. INVESTMENT / COST SUMMARY
---------------------------------------------------------------------------- */
.summary {
  background: var(--bid-navy);
  color: #fff;
  border-radius: var(--r-lg);
  padding: var(--s-4) var(--s-5);
}
.summary .row {
  display: flex; justify-content: space-between; align-items: baseline;
  padding: var(--s-2) 0;
  border-bottom: 1px solid var(--bid-navy-line);
  font-size: var(--fs-small);
}
.summary .row .k { color: #B9CBD3; }
.summary .row .v { font-variant-numeric: tabular-nums; }
.summary .row.total {
  border-bottom: none;
  padding-top: var(--s-3);
  margin-top: var(--s-1);
  align-items: center;
}
.summary .row.total .k {
  color: #fff; font-weight: 700; font-size: var(--fs-h3);
  text-transform: uppercase; letter-spacing: 1px;
}
.summary .row.total .v {
  color: var(--bid-navy);
  background: var(--bid-yellow);
  font-weight: 800; font-size: var(--fs-h2);
  padding: 4px 14px; border-radius: var(--r-sm);
}
.summary .amount-words {
  font-size: var(--fs-micro); color: #9DB3BC; text-align: right;
  margin-top: var(--s-2); font-style: italic;
}

/* Light variant for internal / neutral docs */
.summary.light { background: var(--surface); color: var(--ink); border: 1px solid var(--border); }
.summary.light .row { border-color: var(--border); }
.summary.light .row .k { color: var(--muted); }
.summary.light .row.total .k { color: var(--bid-navy); }

/* ----------------------------------------------------------------------------
   8. STATUS CHIPS
---------------------------------------------------------------------------- */
.chip {
  display: inline-flex; align-items: center; gap: 5px;
  font-size: var(--fs-micro); font-weight: 700;
  text-transform: uppercase; letter-spacing: 0.6px;
  padding: 3px 9px; border-radius: 999px;
}
.chip::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: currentColor; }
.chip.ok      { color: var(--ok);     background: var(--ok-soft); }
.chip.warn    { color: var(--warn);   background: var(--warn-soft); }
.chip.info    { color: var(--info);   background: var(--info-soft); }
.chip.danger  { color: var(--danger); background: var(--danger-soft); }
.chip.neutral { color: var(--ink-soft); background: var(--surface-2); }

/* ----------------------------------------------------------------------------
   9. PROGRESS  (avance de obra)
---------------------------------------------------------------------------- */
.progress-wrap { display: flex; align-items: center; gap: var(--s-3); }
.progress {
  flex: 1; height: 10px; background: var(--surface-2);
  border-radius: 999px; overflow: hidden;
}
.progress > span {
  display: block; height: 100%;
  background: linear-gradient(90deg, var(--bid-navy), #0A6E86);
  border-radius: 999px;
}
.progress-pct { font-weight: 800; color: var(--bid-navy); font-size: var(--fs-h3); min-width: 40px; text-align: right; }

/* ----------------------------------------------------------------------------
   10. PROCESS STRIP  ("tenemos procesos" — the differentiator)
   A horizontal numbered set of stages: Diagnóstico → Ejecución → Entrega.
---------------------------------------------------------------------------- */
.process { display: flex; gap: var(--s-2); }
.stage {
  flex: 1; text-align: center;
  padding: var(--s-3) var(--s-2);
  border: 1px solid var(--border);
  border-top: 3px solid var(--border-2);
  border-radius: var(--r-md);
  background: var(--paper);
}
.stage.done   { border-top-color: var(--ok); }
.stage.active { border-top-color: var(--bid-yellow); background: var(--bid-yellow-soft); }
.stage .n {
  display: inline-flex; align-items: center; justify-content: center;
  width: 20px; height: 20px; border-radius: 50%;
  background: var(--bid-navy); color: #fff; font-weight: 700; font-size: var(--fs-micro);
  margin-bottom: var(--s-1);
}
.stage .lbl { display: block; font-weight: 700; font-size: var(--fs-small); color: var(--ink); }
.stage .sub { font-size: var(--fs-micro); color: var(--muted); }

/* ----------------------------------------------------------------------------
   11. CALLOUTS / NOTES / CONDITIONS
---------------------------------------------------------------------------- */
.note {
  display: flex; gap: var(--s-2);
  background: var(--surface); border-left: 3px solid var(--bid-yellow);
  border-radius: 0 var(--r-md) var(--r-md) 0;
  padding: var(--s-3);
  font-size: var(--fs-small); color: var(--ink-soft);
}
.conditions { list-style: none; display: flex; flex-direction: column; gap: 6px; }
.conditions li {
  position: relative; padding-left: var(--s-4);
  font-size: var(--fs-small); color: var(--ink-soft);
}
.conditions li::before {
  content: ""; position: absolute; left: 0; top: 6px;
  width: 6px; height: 6px; background: var(--bid-yellow); border-radius: 50%;
}

/* ----------------------------------------------------------------------------
   12. SIGNATURE
---------------------------------------------------------------------------- */
.sign-grid { display: flex; gap: var(--s-7); margin-top: var(--s-6); }
.sign { flex: 1; text-align: center; }
.sign .line { border-top: 1.5px solid var(--ink); margin-bottom: 6px; }
.sign .role { font-size: var(--fs-micro); color: var(--muted); text-transform: uppercase; letter-spacing: 1px; }
.sign .who  { font-weight: 700; color: var(--ink); font-size: var(--fs-small); }

/* ----------------------------------------------------------------------------
   13. FOOTER BAR  (slogan — closes every document)
---------------------------------------------------------------------------- */
.doc-footer {
  margin-top: var(--s-6);
  border-top: 2px solid var(--bid-navy);
  padding-top: var(--s-3);
  display: flex; justify-content: space-between; align-items: center;
  font-size: var(--fs-micro); color: var(--muted);
}
.doc-footer .slogan {
  font-weight: 700; letter-spacing: 2.5px; text-transform: uppercase;
  color: var(--bid-navy);
}
.doc-footer .slogan .dot { color: var(--bid-yellow-deep); }

/* ----------------------------------------------------------------------------
   14. UTILITIES
---------------------------------------------------------------------------- */
.row2 { display: grid; grid-template-columns: 1.4fr 1fr; gap: var(--s-5); align-items: start; }
.stack-3 > * + * { margin-top: var(--s-3); }
.muted { color: var(--muted); }
.right { text-align: right; }
.avoid-break { break-inside: avoid; page-break-inside: avoid; }
.mt-4 { margin-top: var(--s-4); } .mt-6 { margin-top: var(--s-6); }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-4); }
.grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--s-4); }
.grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--s-3); }

/* ============================================================================
   PART II — VISUAL FAMILIES + EXTENDED COMPONENT LIBRARY
   Everything above is the shared NÚCLEO (Capa 0). Everything below is Capa 1
   (family modifiers) and the rest of Capa 2 (components). All of it still uses
   only the tokens declared at the top — nothing new is hardcoded.
   ============================================================================ */

/* ----------------------------------------------------------------------------
   15. FAMILY MODIFIERS  (apply ONE to .doc)
   Same DNA, different architecture per purpose. Families change density and
   which components dominate — never the color/type system.
---------------------------------------------------------------------------- */

/* A · COMERCIAL — editorial, airy, persuasive. This is the base look, so the
   modifier mostly documents intent; the default .doc already reads comercial. */
.doc.fam-comercial .section { margin-bottom: var(--s-6); }

/* B · OPERATIVO — utilitario, denso, escaneable. Tighten everything so a
   técnico can read a full work order at a glance. */
.doc.fam-operativo { font-size: var(--fs-small); }
.doc.fam-operativo .section { margin-bottom: var(--s-3); }
.doc.fam-operativo .section-title { font-size: var(--fs-h3); margin-bottom: var(--s-2); }
.doc.fam-operativo .bid-table tbody td { padding: 5px var(--s-2); }
.doc.fam-operativo .doc-header { padding-bottom: var(--s-3); margin-bottom: var(--s-4); }
.doc.fam-operativo .doc-titlebar { margin-bottom: var(--s-3); }
.doc.fam-operativo .sign-grid { margin-top: var(--s-4); }
.doc.fam-operativo .doc-footer { margin-top: var(--s-3); padding-top: var(--s-2); }
.doc.fam-operativo .stage { padding: var(--s-2) var(--s-2); }

/* C · PROYECTOS — analítico, tipo dashboard. Data and status lead. */
.doc.fam-proyectos .dash { display: grid; grid-template-columns: 1.5fr 1fr; gap: var(--s-5); align-items: start; }

/* ----------------------------------------------------------------------------
   16. KPI TILES  (proyectos / financiero)
---------------------------------------------------------------------------- */
.kpi {
  border: 1px solid var(--border);
  border-radius: var(--r-md);
  padding: var(--s-3);
  background: var(--paper);
}
.kpi .k { display: block; font-size: var(--fs-micro); text-transform: uppercase; letter-spacing: .8px; color: var(--muted); font-weight: 600; }
.kpi .v { display: block; margin: 3px 0 1px; font-size: var(--fs-h1); font-weight: 800; color: var(--bid-navy); line-height: 1.05; font-variant-numeric: tabular-nums; }
.kpi .sub { display: block; font-size: var(--fs-micro); color: var(--ink-soft); }
.kpi.accent { border-top: 3px solid var(--bid-yellow); }

/* ----------------------------------------------------------------------------
   17. RESUMEN FINANCIERO  (client-facing project finance card)
   Modeled on BID's real "informe ejecutivo": contract, % paid, balance, IVA.
---------------------------------------------------------------------------- */
.finance {
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  overflow: hidden;
}
.finance-head {
  background: var(--bid-navy); color: #fff;
  padding: var(--s-4) var(--s-5);
  display: flex; justify-content: space-between; align-items: flex-end;
}
.finance-head .label { font-size: var(--fs-micro); text-transform: uppercase; letter-spacing: 1px; color: #9DB3BC; }
.finance-head .amount { font-size: var(--fs-h1); font-weight: 800; font-variant-numeric: tabular-nums; }
.finance-head .paid-pct {
  text-align: right; color: var(--bid-navy);
  background: var(--bid-yellow); border-radius: var(--r-sm);
  padding: 4px 12px; font-weight: 800; font-size: var(--fs-h3);
}
.finance-bar { height: 8px; background: var(--surface-2); }
.finance-bar > span { display: block; height: 100%; background: linear-gradient(90deg, var(--ok), #29b37f); }
.finance-body { padding: var(--s-4) var(--s-5); }
.finance-row {
  display: flex; justify-content: space-between;
  padding: 7px 0; border-bottom: 1px solid var(--border);
  font-size: var(--fs-small);
}
.finance-row:last-child { border-bottom: none; }
.finance-row .k { color: var(--ink-soft); }
.finance-row .v { font-weight: 700; color: var(--ink); font-variant-numeric: tabular-nums; }

/* ----------------------------------------------------------------------------
   18. VERTICAL TIMELINE  (cronograma / bitácora por fechas)
---------------------------------------------------------------------------- */
.timeline { position: relative; padding-left: 26px; }
.timeline::before {
  content: ""; position: absolute; left: 7px; top: 4px; bottom: 4px;
  width: 2px; background: var(--border-2);
}
.tl-item { position: relative; padding-bottom: var(--s-4); }
.tl-item:last-child { padding-bottom: 0; }
.tl-item::before {
  content: ""; position: absolute; left: -23px; top: 3px;
  width: 12px; height: 12px; border-radius: 50%;
  background: var(--paper); border: 2px solid var(--bid-navy);
}
.tl-item.done::before   { background: var(--bid-navy); }
.tl-item.active::before { background: var(--bid-yellow); border-color: var(--bid-yellow-deep); }
.tl-date { font-size: var(--fs-micro); font-weight: 700; text-transform: uppercase; letter-spacing: .8px; color: var(--bid-navy); }
.tl-title { font-weight: 700; color: var(--ink); font-size: var(--fs-small); }
.tl-desc { font-size: var(--fs-small); color: var(--ink-soft); }

/* ----------------------------------------------------------------------------
   19. CHECKLIST  (operativo)
---------------------------------------------------------------------------- */
.checklist { display: flex; flex-direction: column; gap: 6px; }
.check-item {
  display: flex; align-items: flex-start; gap: var(--s-2);
  padding: 7px var(--s-3);
  border: 1px solid var(--border); border-radius: var(--r-sm);
  font-size: var(--fs-small);
}
.check-box {
  flex: 0 0 auto; width: 15px; height: 15px; margin-top: 1px;
  border: 1.5px solid var(--border-2); border-radius: 3px; background: var(--paper);
}
.check-item.done .check-box { background: var(--ok); border-color: var(--ok); position: relative; }
.check-item.done .check-box::after {
  content: "✓"; color: #fff; font-size: 10px; font-weight: 700;
  position: absolute; left: 2px; top: -2px;
}
.check-item.done .check-lbl { color: var(--muted); }

/* ----------------------------------------------------------------------------
   20. BITÁCORA  (log entries — operativo/proyectos)
---------------------------------------------------------------------------- */
.log-entry {
  display: grid; grid-template-columns: 84px 1fr; gap: var(--s-3);
  padding: var(--s-2) 0; border-bottom: 1px solid var(--border);
}
.log-entry .when { font-size: var(--fs-micro); color: var(--muted); font-weight: 600; }
.log-entry .what { font-size: var(--fs-small); color: var(--ink); }
.log-entry .who  { font-size: var(--fs-micro); color: var(--ink-soft); }

/* ----------------------------------------------------------------------------
   21. EVIDENCIA FOTOGRÁFICA  (photo grid + before/after)
   Images are placeholders until real photos are dropped in.
---------------------------------------------------------------------------- */
.evidence { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--s-3); }
.ev-item { border: 1px solid var(--border); border-radius: var(--r-md); overflow: hidden; background: var(--surface); }
.ev-item img, .ev-ph {
  display: block; width: 100%; height: 96px; object-fit: cover;
  background: repeating-linear-gradient(45deg, var(--surface), var(--surface) 10px, var(--surface-2) 10px, var(--surface-2) 20px);
}
.ev-cap { padding: 6px var(--s-2); font-size: var(--fs-micro); color: var(--ink-soft); }
.ev-cap .tag { font-weight: 700; color: var(--bid-navy); text-transform: uppercase; letter-spacing: .5px; }
.ba-pair { display: grid; grid-template-columns: 1fr 1fr; gap: var(--s-2); }

/* ----------------------------------------------------------------------------
   22. NEXT STEPS / PRÓXIMO HITO
---------------------------------------------------------------------------- */
.next {
  display: flex; gap: var(--s-4); align-items: center;
  background: var(--bid-yellow-soft);
  border: 1px solid var(--bid-yellow);
  border-radius: var(--r-md);
  padding: var(--s-3) var(--s-4);
}
.next .icon {
  flex: 0 0 auto; width: 34px; height: 34px; border-radius: 50%;
  background: var(--bid-navy); color: var(--bid-yellow);
  display: flex; align-items: center; justify-content: center;
  font-weight: 800; font-size: var(--fs-h3);
}
.next .k { font-size: var(--fs-micro); text-transform: uppercase; letter-spacing: 1px; color: var(--ink-soft); font-weight: 600; }
.next .v { font-weight: 700; color: var(--bid-navy); font-size: var(--fs-h3); }
.next .date { margin-left: auto; text-align: right; font-size: var(--fs-small); color: var(--ink-soft); }

/* ----------------------------------------------------------------------------
   23. EQUIPO Y PERSONAL  (proyectos)
---------------------------------------------------------------------------- */
.team { display: flex; flex-direction: column; gap: 6px; }
.team-row {
  display: flex; justify-content: space-between; align-items: center;
  padding: 7px var(--s-3); background: var(--surface); border-radius: var(--r-sm);
  font-size: var(--fs-small);
}
.team-row .role { color: var(--ink); font-weight: 600; }
.team-row .count { font-weight: 800; color: var(--bid-navy); font-variant-numeric: tabular-nums; }

/* ----------------------------------------------------------------------------
   24. APROBACIÓN  (approval decision block)
---------------------------------------------------------------------------- */
.approval {
  border: 1px solid var(--border); border-radius: var(--r-md);
  padding: var(--s-4);
}
.approval .q { font-weight: 700; color: var(--bid-navy); margin-bottom: var(--s-3); }
.approval-opts { display: flex; gap: var(--s-3); }
.approve-box {
  flex: 1; display: flex; align-items: center; gap: var(--s-2);
  padding: var(--s-3); border: 1px solid var(--border-2); border-radius: var(--r-sm);
  font-size: var(--fs-small); font-weight: 700;
}
.approve-box .mark { width: 16px; height: 16px; border: 1.5px solid var(--border-2); border-radius: 3px; }
.approve-box.yes { border-color: var(--ok); color: var(--ok); }
.approve-box.no  { border-color: var(--danger); color: var(--danger); }

/* ----------------------------------------------------------------------------
   25. SOLICITUD DE PAGO  (payment request)
---------------------------------------------------------------------------- */
.payment {
  border: 1px solid var(--border); border-left: 4px solid var(--bid-yellow);
  border-radius: var(--r-md); padding: var(--s-4) var(--s-5);
  display: flex; justify-content: space-between; align-items: center;
}
.payment .concept .k { font-size: var(--fs-micro); text-transform: uppercase; letter-spacing: 1px; color: var(--muted); font-weight: 600; }
.payment .concept .v { font-weight: 700; color: var(--ink); font-size: var(--fs-h3); }
.payment .concept .due { font-size: var(--fs-small); color: var(--danger); font-weight: 600; }
.payment .amount { text-align: right; }
.payment .amount .n { font-size: var(--fs-h1); font-weight: 800; color: var(--bid-navy); font-variant-numeric: tabular-nums; }
.payment .amount .m { font-size: var(--fs-micro); color: var(--muted); }

/* ----------------------------------------------------------------------------
   26. PLANES / MEMBRESÍAS  (pricing cards — comercial)
---------------------------------------------------------------------------- */
.plans { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--s-3); align-items: stretch; }
.plan {
  border: 1px solid var(--border); border-radius: var(--r-lg); overflow: hidden;
  display: flex; flex-direction: column; background: var(--paper); position: relative;
}
.plan.featured { border: 2px solid var(--bid-yellow); }
.plan-head { padding: var(--s-4) var(--s-3); text-align: center; background: var(--surface); border-bottom: 1px solid var(--border); }
.plan.featured .plan-head { background: var(--bid-navy); border-bottom-color: var(--bid-navy); }
.plan .name { font-weight: 800; font-size: var(--fs-h2); color: var(--bid-navy); letter-spacing: 1px; }
.plan.featured .name { color: #fff; }
.plan .tier { font-size: var(--fs-micro); text-transform: uppercase; letter-spacing: 1px; color: var(--muted); margin-bottom: var(--s-2); }
.plan.featured .tier { color: #9DB3BC; }
.plan .price { font-size: 21pt; font-weight: 800; color: var(--bid-navy); line-height: 1; }
.plan.featured .price { color: var(--bid-yellow); }
.plan .per { font-size: var(--fs-micro); color: var(--muted); }
.plan.featured .per { color: #9DB3BC; }
.plan-ribbon {
  position: absolute; top: 12px; right: -30px; transform: rotate(45deg);
  background: var(--bid-yellow); color: var(--bid-navy);
  font-size: var(--fs-micro); font-weight: 800; letter-spacing: 1px; text-transform: uppercase;
  padding: 3px 34px;
}
.plan-body { padding: var(--s-3) var(--s-4); flex: 1; }
.plan-feat { list-style: none; display: flex; flex-direction: column; gap: 6px; }
.plan-feat li { position: relative; padding-left: 18px; font-size: var(--fs-small); color: var(--ink-soft); line-height: 1.4; }
.plan-feat li::before { content: "✓"; position: absolute; left: 0; top: 0; color: var(--ok); font-weight: 700; }
.plan-feat li.em { color: var(--ink); font-weight: 600; }

/* ----------------------------------------------------------------------------
   26d. GANTT  (cronograma — barras por etapa sobre una línea de tiempo)
   Uso: define grid-template-columns con N periodos; cada .gantt-bar se posiciona
   con inline style grid-column: <inicio> / <fin+1> (1 = primer periodo).
---------------------------------------------------------------------------- */
.gantt { border: 1px solid var(--border); border-radius: var(--r-md); overflow: hidden; }
.gantt-head { display: grid; background: var(--bid-navy); color: #fff; }
.gantt-head .lbl, .gantt-row .lbl {
  padding: 7px 10px; font-size: var(--fs-small); align-self: center;
}
.gantt-head .lbl { font-size: var(--fs-micro); text-transform: uppercase; letter-spacing: 1px; color: #9DB3BC; }
.gantt-head .per { text-align: center; padding: 7px 4px; font-size: var(--fs-micro);
  text-transform: uppercase; letter-spacing: .5px; border-left: 1px solid var(--bid-navy-line); }
.gantt-row { display: grid; border-top: 1px solid var(--border); min-height: 32px; }
.gantt-row:nth-child(even) { background: var(--surface); }
.gantt-row .lbl { font-weight: 600; color: var(--ink); }
.gantt-track { display: grid; align-items: center; position: relative; }
.gantt-track .cell { border-left: 1px solid var(--border); height: 100%; }
.gantt-bar { grid-row: 1; height: 13px; border-radius: 7px; margin: 0 4px; align-self: center;
  display: flex; align-items: center; justify-content: center; min-width: 8px; }
.gantt-bar .b-lbl { font-size: 6.5pt; font-weight: 700; color: #fff; white-space: nowrap; }
.gantt-bar.done    { background: var(--ok); }
.gantt-bar.active  { background: linear-gradient(90deg, var(--bid-navy), #0A6E86); }
.gantt-bar.pending { background: var(--border-2); }
.gantt-bar.active .b-lbl { color: #fff; }
.gantt-bar.pending .b-lbl { color: var(--ink-soft); }
.gantt-legend { display: flex; gap: var(--s-4); margin-top: var(--s-2); font-size: var(--fs-micro); color: var(--muted); }
.gantt-legend span { display: inline-flex; align-items: center; gap: 5px; }
.gantt-legend i { width: 12px; height: 8px; border-radius: 4px; display: inline-block; }

/* ----------------------------------------------------------------------------
   26c. PAQUETE  (curated service bundle card)
---------------------------------------------------------------------------- */
.pkg { border: 1px solid var(--border); border-radius: var(--r-lg); overflow: hidden;
  display: flex; flex-direction: column; margin-bottom: var(--s-4); break-inside: avoid; page-break-inside: avoid; }
.pkg.featured { border: 2px solid var(--bid-yellow); }
.pkg-head { background: var(--bid-navy); color: #fff; padding: var(--s-3) var(--s-4);
  display: flex; justify-content: space-between; align-items: baseline; gap: var(--s-3); }
.pkg-head .name { font-weight: 800; font-size: var(--fs-h2); letter-spacing: .5px; }
.pkg-head .tag { font-size: var(--fs-small); color: #9DB3BC; text-align: right; }
.pkg-items { padding: var(--s-1) var(--s-4); }
.pkg-item { display: flex; justify-content: space-between; gap: var(--s-3);
  padding: 6px 0; border-bottom: 1px solid var(--border); font-size: var(--fs-small); }
.pkg-item:last-child { border-bottom: none; }
.pkg-item .s { color: var(--ink); }
.pkg-item .s .lvl { color: var(--muted); font-size: var(--fs-micro); }
.pkg-item .p { color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
.pkg-item.flex-slot .s { color: var(--ink-soft); font-style: italic; }
.pkg-foot { display: flex; justify-content: space-between; align-items: center;
  background: var(--surface); padding: var(--s-3) var(--s-4); border-top: 1px solid var(--border); }
.pkg-foot .left { display: flex; flex-direction: column; gap: 3px; }
.pkg-foot .valor { font-size: var(--fs-small); color: var(--muted); text-decoration: line-through; }
.pkg-save { align-self: flex-start; background: var(--ok-soft); color: var(--ok);
  font-weight: 700; font-size: var(--fs-micro); padding: 2px 8px; border-radius: 999px; }
.pkg-foot .right { text-align: right; }
.pkg-foot .plabel { font-size: var(--fs-micro); text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
.pkg-foot .precio { font-size: var(--fs-h1); font-weight: 800; color: var(--bid-navy); line-height: 1; }
.pkg-foot .precio small { font-size: var(--fs-micro); font-weight: 600; color: var(--muted); }

/* ----------------------------------------------------------------------------
   26b. PERSONA / PERFIL  (segment cards — "¿cuál es tu caso?")
---------------------------------------------------------------------------- */
.personas { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--s-3); align-items: stretch; }
.persona { border: 1px solid var(--border); border-radius: var(--r-lg); overflow: hidden; display: flex; flex-direction: column; background: var(--paper); }
.persona-head { background: var(--bid-navy); color: #fff; padding: var(--s-3) var(--s-4); border-bottom: 3px solid var(--bid-yellow); }
.persona-head .n { font-size: var(--fs-micro); text-transform: uppercase; letter-spacing: 1.5px; color: var(--bid-yellow); font-weight: 700; }
.persona-head .t { font-weight: 700; font-size: var(--fs-h3); margin-top: 2px; }
.persona-body { padding: var(--s-3) var(--s-4); flex: 1; display: flex; flex-direction: column; gap: var(--s-3); }
.persona .desc { font-size: var(--fs-small); color: var(--ink-soft); line-height: 1.5; }
.persona .rec { display: flex; align-items: baseline; gap: 6px; padding-top: var(--s-2); border-top: 1px solid var(--border); }
.persona .rec .lbl { font-size: var(--fs-micro); text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
.persona .rec .plan-name { font-weight: 800; color: var(--bid-navy); font-size: var(--fs-h3); }
.persona .svc-label { font-size: var(--fs-micro); text-transform: uppercase; letter-spacing: .8px; color: var(--muted); font-weight: 600; }
.persona .svc { list-style: none; display: flex; flex-direction: column; gap: 4px; margin-top: 4px; }
.persona .svc li { position: relative; padding-left: 16px; font-size: var(--fs-small); color: var(--ink); }
.persona .svc li::before { content: ""; position: absolute; left: 0; top: 6px; width: 5px; height: 5px; background: var(--bid-yellow); border-radius: 50%; }

/* Access marks for catalog tables (✓ incluido / — no) */
.ac { display: inline-block; text-align: center; width: 100%; font-weight: 700; }
.ac.yes { color: var(--ok); }
.ac.no  { color: var(--border-2); }
.bid-table th.ac-col, .bid-table td.ac-col { text-align: center; width: 52px; }

/* Bulletproof-ish CTA for PDF/print (email uses its own inline version) */
.cta {
  display: inline-block; background: var(--bid-navy); color: #fff;
  font-weight: 700; font-size: var(--fs-small);
  padding: 9px 20px; border-radius: var(--r-sm); text-decoration: none;
}
.cta.accent { background: var(--bid-yellow); color: var(--bid-navy); }`;

// Helpers aditivos (NO modifican el CSS). Construyen el header, footer y
// shell del documento usando los tokens del design system.
export function bidHeader({ logoUrl = BID_LOGO_URL } = {}) {
  return `<div class="doc-header">
    <div class="brand-lockup">
      <img class="brand-logo" src="${logoUrl}" alt="BID Soluciones Integrales" />
    </div>
    <div class="doc-contact">
      <div><span class="label">Tel:</span> ${BID_CONTACT.phone}</div>
      <div><span class="label">Email:</span> ${BID_CONTACT.email}</div>
      <div><span class="label">Web:</span> ${BID_CONTACT.web}</div>
      <div><span class="label">Ciudad:</span> ${BID_CONTACT.city}</div>
    </div>
  </div>`;
}

export function bidFooter() {
  return `<div class="doc-footer">
    <span class="slogan">${BID_CONTACT.slogan}<span class="dot">.</span></span>
    <span>${BID_CONTACT.phone} · ${BID_CONTACT.email}</span>
  </div>`;
}

// Construye el HTML self-contained: <style> con el CSS exacto + <div class="doc fam-XXX">
// + header + inner + footer. Mismo patrón que cotizacionHTML.js (CSS inline).
export function wrapBidDoc(inner, { family = "fam-comercial", logoUrl } = {}) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>${BID_DESIGN_SYSTEM_CSS}</style>
</head>
<body>
<div class="doc ${family}">
  ${bidHeader({ logoUrl })}
  ${inner}
  ${bidFooter()}
</div>
</body>
</html>`;
}