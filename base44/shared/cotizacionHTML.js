// Generador de HTML para cotizaciones — compartido por generateCotizacion y actualizarCotizacion

export function numberToWords(n) {
  const ones = ["", "UN", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE",
    "DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISEIS", "DIECISIETE", "DIECIOCHO", "DIECINUEVE"];
  const tens = ["", "", "VEINTE", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA"];
  const hundreds = ["", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS",
    "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS"];
  if (n === 0) return "CERO";
  if (n < 0) return "MENOS " + numberToWords(-n);
  let result = "";
  if (n >= 1000000) { result += numberToWords(Math.floor(n / 1000000)) + " MILLON "; n %= 1000000; }
  if (n >= 1000) {
    const t = Math.floor(n / 1000);
    result += (t === 1 ? "MIL" : numberToWords(t) + " MIL") + " ";
    n %= 1000;
  }
  if (n >= 100) { result += (n === 100 ? "CIEN" : hundreds[Math.floor(n / 100)]) + " "; n %= 100; }
  if (n >= 20) {
    result += tens[Math.floor(n / 10)];
    if (n % 10) result += " Y " + ones[n % 10];
  } else if (n > 0) {
    result += ones[n];
  }
  return result.trim();
}

export function amountToWords(amount) {
  const int = Math.floor(amount);
  const cents = Math.round((amount - int) * 100);
  return `${numberToWords(int)} PESOS ${String(cents).padStart(2, "0")}/100 M.N.`;
}

export function formatDateMX(dateStr) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-");
  const months = ["enero","febrero","marzo","abril","mayo","junio",
    "julio","agosto","septiembre","octubre","noviembre","diciembre"];
  return `${parseInt(d)} de ${months[parseInt(m) - 1]} de ${y}`;
}

export function serviceLabel(val) {
  const map = {
    plomeria: "Plomeria", electricidad: "Electricidad", pintura: "Pintura",
    impermeabilizacion: "Impermeabilizacion", carpinteria: "Carpinteria",
    cerrajeria: "Cerrajeria", mantenimiento_general: "Mantenimiento General", otro: "Otro",
  };
  return map[val] || val;
}

export function slugify(str) {
  return (str || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function getDefaultStages(serviceType) {
  const map = {
    plomeria: [
      { title: "Diagnostico y evaluacion", bullets: ["Inspeccion del sistema hidraulico", "Deteccion de fugas y fallas", "Reporte fotografico del estado actual"] },
      { title: "Suministro de materiales", bullets: ["Tuberia y conexiones certificadas", "Llaves de paso y accesorios", "Materiales de sello y fijacion"] },
      { title: "Instalacion y pruebas", bullets: ["Reparacion o instalacion del sistema", "Prueba hidrostatica de presion", "Limpieza del area de trabajo"] },
    ],
    electricidad: [
      { title: "Diagnostico electrico", bullets: ["Revision del tablero y circuitos", "Medicion de voltaje y continuidad", "Identificacion de fallas"] },
      { title: "Suministro de materiales", bullets: ["Cable calibre certificado", "Contactos, interruptores y protecciones", "Canaletas y accesorios"] },
      { title: "Instalacion y pruebas", bullets: ["Instalacion de circuitos y equipos", "Conexion a tierra y protecciones", "Pruebas de funcionamiento"] },
    ],
    pintura: [
      { title: "Preparacion de superficie", bullets: ["Limpieza y eliminacion de pintura en mal estado", "Resane de grietas y fisuras", "Aplicacion de sellador y fondo"] },
      { title: "Suministro de materiales", bullets: ["Pintura de alta calidad certificada", "Rodillos, brochas y equipo de aplicacion", "Cinta de enmascarado y protectores"] },
      { title: "Aplicacion y acabados", bullets: ["Primera y segunda mano de pintura", "Revision de uniformidad de color", "Limpieza final y retiro de materiales"] },
    ],
    impermeabilizacion: [
      { title: "Preparacion de la losa", bullets: ["Limpieza de suciedad y vegetacion", "Sellado de grietas con mortero flexible", "Reperfilado de pendientes si aplica"] },
      { title: "Suministro de materiales", bullets: ["Impermeabilizante elastomerico certificado", "Malla de refuerzo en juntas", "Selladores y masillas especializadas"] },
      { title: "Aplicacion y acabados", bullets: ["Aplicacion de 2 o mas capas de impermeabilizante", "Refuerzo en bordes y bajantes", "Prueba de estanqueidad con agua"] },
    ],
    carpinteria: [
      { title: "Medicion y diseno", bullets: ["Levantamiento de medidas en sitio", "Propuesta de diseno y materiales", "Validacion con el cliente"] },
      { title: "Fabricacion e insumos", bullets: ["Madera o material seleccionado", "Herrajes, bisagras y jaladeras", "Preparacion en taller"] },
      { title: "Instalacion y acabados", bullets: ["Instalacion y ajuste en sitio", "Aplicacion de barniz o pintura", "Revision final de funcionamiento"] },
    ],
    cerrajeria: [
      { title: "Diagnostico", bullets: ["Evaluacion del sistema de cierre actual", "Deteccion de fallas mecanicas", "Recomendacion de solucion"] },
      { title: "Suministro de materiales", bullets: ["Cerradura o chapa de alta seguridad", "Herrajes y accesorios necesarios", "Kit de llaves maestras si aplica"] },
      { title: "Instalacion", bullets: ["Montaje y ajuste del sistema", "Prueba de cierre y llave", "Entrega de duplicados"] },
    ],
    mantenimiento_general: [
      { title: "Inspeccion general", bullets: ["Recorrido visual de todas las areas", "Identificacion de necesidades urgentes", "Reporte de hallazgos"] },
      { title: "Suministro de materiales", bullets: ["Insumos segun los trabajos detectados", "Refacciones y accesorios necesarios", "Herramienta especializada"] },
      { title: "Ejecucion de trabajos", bullets: ["Realizacion de mantenimientos preventivos", "Reparaciones menores identificadas", "Limpieza y orden al finalizar"] },
    ],
    otro: [
      { title: "Evaluacion inicial", bullets: ["Visita tecnica al sitio", "Diagnostico del problema", "Elaboracion de propuesta"] },
      { title: "Suministro de materiales", bullets: ["Materiales necesarios para el trabajo", "Herramienta y equipo especializado"] },
      { title: "Ejecucion y entrega", bullets: ["Realizacion del trabajo segun especificaciones", "Prueba y verificacion de calidad", "Limpieza y entrega formal"] },
    ],
  };
  return map[serviceType] || map.otro;
}

export function buildHTML({ folio, clientName, clientPhone, quoteDate, serviceType, aiIntro, stages, subtotal, includeIva, description, photosBase64, extraNotes }) {
  const iva = includeIva ? subtotal * 0.16 : 0;
  const total = subtotal + iva;
  const fmtMXN = (n) => "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2 });
  const fechaFormateada = formatDateMX(quoteDate);
  const tituloTrabajo = serviceType === "otro"
    ? (description || "").trim().split(/\s+/).slice(0, 5).join(" ") || "Servicio Especial"
    : serviceLabel(serviceType);
  const totalLetras = amountToWords(total);

  const stagesList = stages.slice(0, 3);
  const photos = photosBase64 || [];

  const allPhotos = photos;

  const etapasHTML = stagesList.map((stage, idx) => {
    const start = idx * 2;
    const stagePhotos = allPhotos.slice(start, start + 2);
    const photosHTML = stagePhotos.length
      ? `<div style="display:flex;gap:6px;margin-top:8px;">
          ${stagePhotos.map(p => `<img src="${p}" style="width:65px;height:48px;object-fit:cover;border-radius:3px;" />`).join("")}
        </div>`
      : "";
    const bulletsHTML = (stage.bullets || [])
      .map(b => `<div style="display:flex;align-items:flex-start;gap:4px;margin:2px 0;">
        <span style="color:#FFCC16;font-weight:bold;flex-shrink:0;margin-top:1px;">✓</span>
        <span style="font-size:9.5px;color:#333;line-height:1.4;">${b}</span>
      </div>`)
      .join("");
    return `
      <div style="border:1px solid #ddd;border-radius:5px;margin-bottom:7px;overflow:hidden;">
        <div style="background:#013144;color:white;padding:5px 10px;display:flex;align-items:center;gap:6px;">
          <span style="background:#FFCC16;color:#013144;border-radius:50%;width:17px;height:17px;display:inline-flex;align-items:center;justify-content:center;font-size:9px;font-weight:bold;flex-shrink:0;">🔧</span>
          <span style="font-size:11px;font-weight:bold;letter-spacing:0.5px;">SERVICIO ${idx + 1}: ${(stage.title || "").toUpperCase()}</span>
        </div>
        <div style="padding:7px 10px;">
          ${stage.description ? `<p style="font-size:9.5px;color:#444;margin-bottom:4px;line-height:1.4;">${stage.description}</p>` : ""}
          <div style="font-size:9.5px;font-weight:bold;color:#e6a800;margin-bottom:3px;">INCLUYE:</div>
          ${bulletsHTML}
          ${photosHTML}
        </div>
      </div>
    `;
  }).join("");

  const resumenServicios = `
    <div style="margin-bottom:10px;">
      <div style="font-size:10px;font-weight:bold;color:#013144;margin-bottom:4px;">${tituloTrabajo.toUpperCase()}</div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:#555;margin-bottom:2px;"><span>Subtotal</span><span>${fmtMXN(subtotal)}</span></div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:#555;margin-bottom:6px;"><span>IVA (${includeIva ? "16%" : "0%"})</span><span>${includeIva ? fmtMXN(iva) : "$0.00"}</span></div>
      <div style="background:#013144;color:white;display:flex;justify-content:space-between;padding:6px 10px;border-radius:4px;font-weight:bold;font-size:13px;">
        <span>TOTAL</span><span style="color:#FFCC16;">${fmtMXN(total)}</span>
      </div>
      <div style="font-size:9px;color:#777;font-style:italic;margin-top:3px;">${totalLetras}</div>
    </div>
  `;

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; background: white; color: #222; }
  @media print {
    body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    @page { margin: 10mm; size: A4; }
  }
</style>
</head>
<body>
<div style="width:100%;max-width:794px;margin:0 auto;padding:8mm 10mm 6mm 10mm;background:white;font-family:Arial,Helvetica,sans-serif;font-size:11px;">

  <!-- HEADER -->
  <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:8px;border-bottom:2px solid #013144;margin-bottom:10px;">
    <div>
      <img src="https://media.base44.com/images/public/69b24036f78dc46ce6d92297/a464fda30_LOGOAZUL.png" style="height:150px;width:auto;" />
    </div>
    <div style="font-size:9.5px;color:#444;line-height:1.8;">
      <div style="display:flex;align-items:center;gap:4px;"><span style="color:#013144;font-weight:bold;">📞</span> +52 446 106 7045</div>
      <div style="display:flex;align-items:center;gap:4px;"><span style="color:#013144;font-weight:bold;">✉</span> mantenimientosbid@gmail.com</div>
      <div style="display:flex;align-items:center;gap:4px;"><span style="color:#013144;font-weight:bold;">🌐</span> www.solucionesintegralesbid.com.mx</div>
      <div style="display:flex;align-items:center;gap:4px;"><span style="color:#013144;font-weight:bold;">📍</span> Querétaro</div>
    </div>
  </div>

  <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:8px;">
    <div>
      <div style="font-size:26px;font-weight:900;color:#013144;letter-spacing:2px;line-height:1;">COTIZACIÓN</div>
      <div style="height:3px;width:60px;background:#FFCC16;margin-top:3px;"></div>
    </div>
    <div style="font-size:10px;line-height:1.8;color:#333;text-align:right;">
      <div style="display:flex;gap:12px;justify-content:flex-end;"><span style="font-weight:bold;color:#555;">COTIZACIÓN NO.</span><span style="font-weight:bold;color:#b8960a;">${folio}</span></div>
      <div style="display:flex;gap:12px;justify-content:flex-end;"><span style="font-weight:bold;color:#555;">FECHA:</span><span>${fechaFormateada}</span></div>
      <div style="display:flex;gap:12px;justify-content:flex-end;"><span style="font-weight:bold;color:#555;">VIGENCIA:</span><span>7 días naturales</span></div>
    </div>
  </div>

  <div style="margin-bottom:8px;">
    <div style="font-size:9px;font-weight:bold;color:#013144;text-transform:uppercase;margin-bottom:2px;">PARA:</div>
    <div style="font-size:17px;font-weight:900;color:#013144;border-bottom:2px solid #013144;padding-bottom:3px;">${clientName}</div>
    <div style="font-size:10px;color:#555;margin-top:2px;font-style:italic;">Presente</div>
  </div>

  <div style="font-size:10px;color:#444;margin-bottom:10px;line-height:1.6;">${aiIntro}</div>

  <div style="display:flex;gap:10px;align-items:flex-start;">
    <div style="flex:0 0 58%;max-width:58%;">
      ${etapasHTML}
    </div>
    <div style="flex:1;display:flex;flex-direction:column;gap:0;">
      <div style="border:1px solid #ddd;border-radius:5px;overflow:hidden;margin-bottom:8px;">
        <div style="background:#013144;color:white;padding:6px 10px;font-weight:bold;font-size:10px;letter-spacing:1px;text-align:center;">RESUMEN DE INVERSIÓN</div>
        <div style="padding:8px 10px;">
          ${resumenServicios}
        </div>
      </div>
      <div style="background:#FFF8E6;border:1px solid #FFCC16;border-radius:4px;padding:5px 8px;margin-bottom:6px;font-size:9px;color:#555;">
        <span style="color:#FFCC16;font-weight:bold;">ℹ</span> ${includeIva ? "Precio incluye IVA 16%." : "Precio sin IVA."}
      </div>
      <div style="text-align:center;margin-top:4px;">
        <div style="font-size:10px;color:#444;margin-bottom:6px;">Agradecemos la oportunidad de<br/>poder colaborar en su proyecto.</div>
        <div style="font-size:9px;color:#555;margin-bottom:4px;">Atentamente,</div>
        <img src="https://media.base44.com/images/public/69b24036f78dc46ce6d92297/a464fda30_LOGOAZUL.png" style="height:120px;width:auto;" />
      </div>
    </div>
  </div>

  <div style="margin-top:8px;border-top:1.5px solid #013144;padding-top:6px;">
    <div style="font-weight:bold;font-size:9px;color:#013144;margin-bottom:4px;">CONDICIONES GENERALES</div>
    <div style="font-size:9px;color:#555;line-height:1.6;">
      <div>• <strong>Forma de pago:</strong> 50% al comenzar el trabajo y 50% al finalizar el trabajo.</div>
      <div>• La cotización no incluye trabajos adicionales no especificados en esta propuesta.</div>
      <div>• En caso de requerir permisos o autorizaciones, correrán por cuenta del cliente.</div>
      <div>• <strong>Vigencia de la cotización:</strong> 7 días naturales a partir de la fecha indicada.</div>
      ${extraNotes ? `<div style="margin-top:4px;">• ${extraNotes}</div>` : ""}
    </div>
  </div>

  <div style="margin-top:8px;background:#013144;color:white;padding:6px 12px;display:flex;justify-content:space-between;align-items:center;border-radius:4px;">
    <div style="font-size:11px;letter-spacing:3px;font-weight:bold;color:white;">TU  MANTENIMIENTO  INTELIGENTE</div>
    <div style="text-align:center;line-height:1.2;">
      <div style="font-size:13px;font-weight:900;color:#FFCC16;letter-spacing:2px;">BID</div>
      <div style="font-size:7px;font-weight:bold;color:white;letter-spacing:1px;">SOLUCIONES INTEGRALES</div>
    </div>
  </div>

</div>
</body>
</html>`;
}

export function buildEmailHTML({ folio, clientName, quoteDate, vigenciaDays, serviceLabelStr, aiIntro, stages, subtotal, includeIva, iva, total, extraNotes, link, appLink }) {
  const fmtMXN = (n) => "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2 });
  const fecha = formatDateMX(quoteDate);
  const LOGO_BLANCO = "https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png";

  const serviciosHTML = stages.slice(0, 3).map((s, i) => {
    const bullets = (s.bullets || []).map((b) =>
      `<tr><td style="padding:3px 0;"><span style="color:#FFCC16;font-weight:bold;">✓</span> <span style="font-size:14px;color:#444;line-height:1.5;">${b}</span></td></tr>`
    ).join("");
    return `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:14px;">
        <tr><td style="background:#013144;padding:10px 14px;border-radius:8px 8px 0 0;">
          <span style="display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;background:#FFCC16;color:#013144;border-radius:50%;font-size:12px;font-weight:bold;margin-right:8px;">${i + 1}</span>
          <span style="color:#ffffff;font-size:15px;font-weight:bold;">${s.title || ""}</span>
        </td></tr>
        <tr><td style="border:1px solid #e5e7eb;border-top:none;padding:12px 14px;border-radius:0 0 8px 8px;">
          ${s.description ? `<p style="font-size:13px;color:#666;margin:0 0 8px 0;line-height:1.5;">${s.description}</p>` : ""}
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${bullets}</table>
        </td></tr>
      </table>`;
  }).join("");

  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#EAF1F6;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EAF1F6;">
<tr><td align="center" style="padding:16px 10px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:12px;overflow:hidden;">

  <tr><td style="background:#FFCC16;line-height:0;font-size:0;height:4px;">&nbsp;</td></tr>

  <tr><td style="background:#013144;padding:18px 20px;">
    <img src="${LOGO_BLANCO}" alt="BID Soluciones Integrales" style="display:block;height:40px;margin-bottom:10px;" />
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      <tr>
        <td style="color:#ffffff;font-size:22px;font-weight:bold;letter-spacing:1px;">COTIZACIÓN</td>
        <td align="right" style="color:#ffffff;font-size:13px;line-height:1.7;">
          <div><span style="opacity:.7;">Folio: </span><b style="color:#FFCC16;">${folio}</b></div>
          <div><span style="opacity:.7;">Fecha: </span>${fecha}</div>
          <div><span style="opacity:.7;">Vigencia: </span>${vigenciaDays} días</div>
        </td>
      </tr>
    </table>
  </td></tr>

  <tr><td style="padding:20px;">
    <p style="font-size:11px;font-weight:bold;color:#013144;margin:0 0 2px 0;text-transform:uppercase;">Para:</p>
    <p style="font-size:18px;font-weight:bold;color:#013144;margin:0 0 4px 0;">${clientName}</p>
    ${serviceLabelStr ? `<p style="font-size:13px;color:#666;margin:0 0 14px 0;">${serviceLabelStr}</p>` : `<p style="font-size:13px;color:#666;margin:0 0 14px 0;">&nbsp;</p>`}
    <p style="font-size:14px;color:#444;line-height:1.6;margin:0 0 18px 0;">${aiIntro}</p>

    <p style="font-size:12px;font-weight:bold;color:#013144;margin:0 0 10px 0;text-transform:uppercase;letter-spacing:.5px;">Servicios</p>
    ${serviciosHTML}

    <p style="font-size:12px;font-weight:bold;color:#013144;margin:18px 0 10px 0;text-transform:uppercase;letter-spacing:.5px;">Resumen de inversión</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
      <tr><td style="padding:12px 14px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr><td style="font-size:14px;color:#555;padding:4px 0;">Subtotal</td><td align="right" style="font-size:14px;color:#555;padding:4px 0;">${fmtMXN(subtotal)}</td></tr>
          <tr><td style="font-size:14px;color:#555;padding:4px 0;">IVA (${includeIva ? "16%" : "0%"})</td><td align="right" style="font-size:14px;color:#555;padding:4px 0;">${fmtMXN(iva)}</td></tr>
          <tr><td colspan="2" style="padding:10px 0 0 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#013144;border-radius:8px;">
              <tr><td style="padding:10px 14px;font-size:16px;font-weight:bold;color:#ffffff;">TOTAL</td><td align="right" style="padding:10px 14px;font-size:18px;font-weight:bold;color:#FFCC16;">${fmtMXN(total)}</td></tr>
            </table>
          </td></tr>
        </table>
      </td></tr>
    </table>

    <p style="font-size:12px;color:#666;margin:10px 0 18px 0;line-height:1.5;">${includeIva ? "Precio incluye IVA 16%." : "Precio sin IVA."}${extraNotes ? `<br>• ${extraNotes}` : ""}</p>

    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 10px 0;">
      <tr><td align="center">
        <a href="${link}" style="display:inline-block;background:#FFCC16;color:#013144;font-size:16px;font-weight:bold;text-decoration:none;padding:14px 30px;border-radius:10px;">Ver mi cotización</a>
      </td></tr>
      <tr><td align="center" style="padding:6px 0 0 0;font-size:13px;color:#666;">También puedes verla desde tu perfil en la <a href="${appLink}" style="color:#013144;font-weight:bold;text-decoration:none;">app de BID</a>.</td></tr>
    </table>

    <p style="font-size:12px;font-weight:bold;color:#013144;margin:18px 0 6px 0;">Condiciones generales</p>
    <p style="font-size:12px;color:#666;line-height:1.6;margin:0;">• Forma de pago: 50% al comenzar y 50% al finalizar.<br>• No incluye trabajos adicionales no especificados.<br>• Vigencia de ${vigenciaDays} días naturales.</p>
  </td></tr>

  <tr><td style="background:#013144;padding:14px 20px;">
    <p style="font-size:13px;letter-spacing:2px;font-weight:bold;color:#ffffff;margin:0;">TU MANTENIMIENTO INTELIGENTE</p>
    <p style="font-size:12px;color:#ffffff;margin:6px 0 0 0;">+52 446 106 7045 · mantenimientosbid@gmail.com</p>
    <p style="font-size:12px;color:#ffffff;margin:2px 0 0 0;">www.solucionesintegralesbid.com.mx · Querétaro</p>
  </td></tr>

</table>
</td></tr>
</table>
</body>
</html>`;
}