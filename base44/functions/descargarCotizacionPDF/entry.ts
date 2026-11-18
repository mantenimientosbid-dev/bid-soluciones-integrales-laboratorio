import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// ── Helpers ───────────────────────────────────────────────────────────────────

function numberToWords(n) {
  const ones = ["", "UN", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE",
    "DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISEIS", "DIECISIETE", "DIECIOCHO", "DIECINUEVE"];
  const tens = ["", "", "VEINTE", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA"];
  const hundreds = ["", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS",
    "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS"];
  if (n === 0) return "CERO";
  if (n < 0) return "MENOS " + numberToWords(-n);
  let result = "";
  if (n >= 1000000) { result += numberToWords(Math.floor(n / 1000000)) + " MILLÓN "; n %= 1000000; }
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

function amountToWords(amount) {
  const int = Math.floor(amount);
  const cents = Math.round((amount - int) * 100);
  return `${numberToWords(int)} PESOS ${String(cents).padStart(2, "0")}/100 M.N.`;
}

function formatDateMX(dateStr) {
  const [y, m, d] = dateStr.split("-");
  const months = ["enero","febrero","marzo","abril","mayo","junio",
    "julio","agosto","septiembre","octubre","noviembre","diciembre"];
  return `${parseInt(d)} de ${months[parseInt(m) - 1]} de ${y}`;
}

function serviceLabel(val) {
  const map = {
    plomeria: "Plomería", electricidad: "Electricidad", pintura: "Pintura",
    impermeabilizacion: "Impermeabilización", carpinteria: "Carpintería",
    cerrajeria: "Cerrajería", mantenimiento_general: "Mantenimiento General", otro: "Otro",
  };
  return map[val] || val;
}

function slugify(str) {
  return (str || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function getDefaultStages(serviceType) {
  const map = {
    plomeria: [
      { title: "Diagnóstico y evaluación", bullets: ["Inspección del sistema hidráulico", "Detección de fugas y fallas", "Reporte fotográfico del estado actual"] },
      { title: "Suministro de materiales", bullets: ["Tubería y conexiones certificadas", "Llaves de paso y accesorios", "Materiales de sello y fijación"] },
      { title: "Instalación y pruebas", bullets: ["Reparación o instalación del sistema", "Prueba hidrostática de presión", "Limpieza del área de trabajo"] },
    ],
    electricidad: [
      { title: "Diagnóstico eléctrico", bullets: ["Revisión del tablero y circuitos", "Medición de voltaje y continuidad", "Identificación de fallas"] },
      { title: "Suministro de materiales", bullets: ["Cable calibre certificado", "Contactos, interruptores y protecciones", "Canaletas y accesorios"] },
      { title: "Instalación y pruebas", bullets: ["Instalación de circuitos y equipos", "Conexión a tierra y protecciones", "Pruebas de funcionamiento"] },
    ],
    pintura: [
      { title: "Preparación de superficie", bullets: ["Limpieza y eliminación de pintura en mal estado", "Resane de grietas y fisuras", "Aplicación de sellador y fondo"] },
      { title: "Suministro de materiales", bullets: ["Pintura de alta calidad certificada", "Rodillos, brochas y equipo de aplicación", "Cinta de enmascarado y protectores"] },
      { title: "Aplicación y acabados", bullets: ["Primera y segunda mano de pintura", "Revisión de uniformidad de color", "Limpieza final y retiro de materiales"] },
    ],
    impermeabilizacion: [
      { title: "Preparación de la losa", bullets: ["Limpieza de suciedad y vegetación", "Sellado de grietas con mortero flexible", "Reperfilado de pendientes si aplica"] },
      { title: "Suministro de materiales", bullets: ["Impermeabilizante elastomérico certificado", "Malla de refuerzo en juntas", "Selladores y masillas especializadas"] },
      { title: "Aplicación y acabados", bullets: ["Aplicación de 2 o más capas de impermeabilizante", "Refuerzo en bordes y bajantes", "Prueba de estanqueidad con agua"] },
    ],
    carpinteria: [
      { title: "Medición y diseño", bullets: ["Levantamiento de medidas en sitio", "Propuesta de diseño y materiales", "Validación con el cliente"] },
      { title: "Fabricación e insumos", bullets: ["Madera o material seleccionado", "Herrajes, bisagras y jaladeras", "Preparación en taller"] },
      { title: "Instalación y acabados", bullets: ["Instalación y ajuste en sitio", "Aplicación de barniz o pintura", "Revisión final de funcionamiento"] },
    ],
    cerrajeria: [
      { title: "Diagnóstico", bullets: ["Evaluación del sistema de cierre actual", "Detección de fallas mecánicas", "Recomendación de solución"] },
      { title: "Suministro de materiales", bullets: ["Cerradura o chapa de alta seguridad", "Herrajes y accesorios necesarios", "Kit de llaves maestras si aplica"] },
      { title: "Instalación", bullets: ["Montaje y ajuste del sistema", "Prueba de cierre y llave", "Entrega de duplicados"] },
    ],
    mantenimiento_general: [
      { title: "Inspección general", bullets: ["Recorrido visual de todas las áreas", "Identificación de necesidades urgentes", "Reporte de hallazgos"] },
      { title: "Suministro de materiales", bullets: ["Insumos según los trabajos detectados", "Refacciones y accesorios necesarios", "Herramienta especializada"] },
      { title: "Ejecución de trabajos", bullets: ["Realización de mantenimientos preventivos", "Reparaciones menores identificadas", "Limpieza y orden al finalizar"] },
    ],
    otro: [
      { title: "Evaluación inicial", bullets: ["Visita técnica al sitio", "Diagnóstico del problema", "Elaboración de propuesta"] },
      { title: "Suministro de materiales", bullets: ["Materiales necesarios para el trabajo", "Herramienta y equipo especializado"] },
      { title: "Ejecución y entrega", bullets: ["Realización del trabajo según especificaciones", "Prueba y verificación de calidad", "Limpieza y entrega formal"] },
    ],
  };
  return map[serviceType] || map.otro;
}

// ── HTML Builder con fixes: UTF-8, fotos base64, espaciado profesional ────────
function buildHTML({ folio, clientName, quoteDate, serviceType, aiIntro, stages, subtotal, description, photosBase64 }) {
  const iva = subtotal * 0.16;
  const total = subtotal * 1.16;
  const fmtMXN = (n) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2 }) + " MXN";
  const fechaFormateada = formatDateMX(quoteDate);
  const tituloTrabajo = serviceType === "otro"
    ? (description || "").trim().split(/\s+/).slice(0, 3).join(" ") || "Servicio Especial"
    : serviceLabel(serviceType);
  const totalLetras = amountToWords(total);

  const stagesList = stages.slice(0, 3);
  const photos = photosBase64 || [];

  const etapasHTML = stagesList.map((stage, idx) => {
    const bulletsHTML = (stage.bullets || [])
      .map(b => `<div style="font-size:12px;margin:2px 0 2px 8px;color:#333;line-height:1.9;">- ${b}</div>`)
      .join("");
    const photoHTML = photos[idx]
      ? `<img src="${photos[idx]}" style="width:110px;height:80px;object-fit:cover;border-radius:4px;flex-shrink:0;" />`
      : "";
    return `
      <div style="margin-bottom:14px;">
        <div style="background:#013144;color:white;border-radius:4px;padding:7px 10px;font-size:13px;font-weight:bold;">${idx + 1}. ${stage.title}</div>
        <div style="font-size:11px;color:#FFCC16;font-weight:bold;margin:3px 0 2px 4px;background:#013144;display:inline-block;padding:1px 5px;border-radius:2px;">INCLUYE:</div>
        <div style="display:flex;gap:8px;align-items:flex-start;">
          <div style="flex:1;">${bulletsHTML}</div>
          ${photoHTML}
        </div>
      </div>
    `;
  }).join("");

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Type" content="text/html; charset=utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; background: white; }
  #cotizacion { width: 100%; max-width: 794px; margin: 0 auto; padding: 20mm; background: white; color: #222; font-family: Arial, Helvetica, sans-serif; }
  @media (max-width: 600px) {
    #cotizacion { padding: 16px 12px; }
    .two-col { flex-direction: column !important; }
    .col-left { max-width: 100% !important; flex: 1 1 100% !important; }
    .col-right { flex: 1 1 100% !important; }
  }
</style>
</head>
<body>
<div id="cotizacion" style="font-family: Arial, Helvetica, sans-serif;">

  <!-- HEADER -->
  <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;border-bottom:3px solid #013144;padding-bottom:8px;margin-bottom:10px;width:100%;box-sizing:border-box;font-family:Arial,Helvetica,sans-serif;">
    <div style="flex:0 0 auto;">
      <div style="font-size:26px;font-weight:900;color:#013144;letter-spacing:2px;line-height:1;font-family:Arial,Helvetica,sans-serif;">BID</div>
      <div style="font-size:7px;letter-spacing:2px;color:#013144;font-weight:bold;margin-top:2px;font-family:Arial,Helvetica,sans-serif;">SOLUCIONES INTEGRALES</div>
    </div>
    <div style="text-align:right;font-size:11px;color:#555;line-height:1.8;white-space:nowrap;min-width:200px;font-family:Arial,Helvetica,sans-serif;">
      <div><strong>Tel:</strong> +52 446 106 7045</div>
      <div><strong>Email:</strong> mantenimientosbid@gmail.com</div>
      <div><strong>Web:</strong> solucionesintegralesbid.com.mx</div>
      <div><strong>Loc:</strong> Querétaro, México</div>
    </div>
  </div>

  <!-- TITULO + FOLIO -->
  <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:10px;gap:10px;">
    <div>
      <div style="font-size:26px;font-weight:900;color:#013144;letter-spacing:2px;font-family:Arial,Helvetica,sans-serif;">COTIZACIÓN</div>
      <div style="height:3px;width:60px;background:#FFCC16;margin-top:3px;"></div>
    </div>
    <div style="text-align:right;font-size:11px;line-height:2;color:#333;white-space:nowrap;font-family:Arial,Helvetica,sans-serif;">
      <div><strong>COTIZACIÓN NO.</strong> <span style="color:#b8960a;font-weight:bold;font-size:12px;">${folio}</span></div>
      <div><strong>FECHA:</strong> ${fechaFormateada}</div>
      <div><strong>VIGENCIA:</strong> 7 días naturales</div>
    </div>
  </div>

  <!-- PARA -->
  <div style="margin-bottom:8px;">
    <div style="font-size:11px;color:#FFCC16;font-weight:bold;background:#013144;display:inline-block;padding:1px 6px;border-radius:2px;font-family:Arial,Helvetica,sans-serif;">PARA:</div>
    <div style="font-size:18px;font-weight:bold;color:#013144;border-bottom:1.5px solid #013144;padding-bottom:3px;margin-top:3px;font-family:Arial,Helvetica,sans-serif;">${clientName}</div>
  </div>

  <!-- INTRO -->
  <div style="font-size:12px;color:#444;margin-bottom:18px;line-height:1.8;font-family:Arial,Helvetica,sans-serif;">${aiIntro}</div>

  <!-- CUERPO: 2 columnas -->
  <div class="two-col" style="display:flex;gap:14px;align-items:flex-start;">

    <!-- COLUMNA IZQUIERDA: 60% -->
    <div class="col-left" style="flex:0 0 60%;max-width:60%;font-family:Arial,Helvetica,sans-serif;">
      ${etapasHTML}
    </div>

    <!-- COLUMNA DERECHA: 40% -->
    <div class="col-right" style="flex:0 0 calc(40% - 14px);display:flex;flex-direction:column;gap:8px;font-family:Arial,Helvetica,sans-serif;">

      <!-- RESUMEN DE INVERSION -->
      <div style="background:#013144;color:white;border-radius:6px;padding:14px;font-family:Arial,Helvetica,sans-serif;">
        <div style="font-weight:bold;font-size:11px;border-bottom:1px solid #FFCC16;padding-bottom:4px;margin-bottom:7px;text-align:center;letter-spacing:1px;">RESUMEN DE INVERSIÓN</div>
        <div style="font-size:11px;font-weight:bold;color:#FFCC16;margin-bottom:6px;text-align:center;">${tituloTrabajo}</div>
        <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:3px;color:#ddd;"><span>SUBTOTAL</span><span>${fmtMXN(subtotal)}</span></div>
        <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:7px;color:#ddd;"><span>IVA (16%)</span><span>${fmtMXN(iva)}</span></div>
        <div style="background:#FFCC16;color:#013144;display:flex;justify-content:space-between;padding:6px 8px;border-radius:4px;font-weight:bold;font-size:15px;"><span>TOTAL</span><span>${fmtMXN(total)}</span></div>
        <div style="font-size:10px;color:#aaa;margin-top:5px;font-style:italic;line-height:1.3;">${totalLetras}</div>
      </div>

      <!-- FORMA DE PAGO -->
      <div style="border:1.5px solid #013144;border-radius:6px;padding:8px;font-family:Arial,Helvetica,sans-serif;">
        <div style="font-weight:bold;font-size:11px;color:#013144;margin-bottom:4px;">FORMA DE PAGO</div>
        <div style="font-size:11px;color:#333;line-height:1.7;">
          <div>50% anticipo para comenzar el proyecto.</div>
          <div>50% al finalizar el trabajo.</div>
        </div>
      </div>

      <!-- GARANTIA -->
      <div style="border:1.5px solid #013144;border-radius:6px;padding:8px;font-family:Arial,Helvetica,sans-serif;">
        <div style="font-weight:bold;font-size:11px;color:#013144;margin-bottom:4px;">GARANTÍA</div>
        <div style="font-size:11px;color:#333;line-height:1.4;">1 año por defectos de materiales y mano de obra.</div>
      </div>

    </div>
  </div>

  <!-- CONDICIONES GENERALES -->
  <div style="margin-top:14px;border-top:1px solid #ddd;padding-top:6px;font-family:Arial,Helvetica,sans-serif;">
    <div style="font-weight:bold;font-size:10px;color:#013144;margin-bottom:3px;">CONDICIONES GENERALES</div>
    <div style="font-size:10px;color:#555;line-height:1.65;">
      La cotización incluye materiales, mano de obra y equipo para la ejecución del proyecto.
      No incluye mobiliario, decoración ni permisos (si se requieren).
      Cualquier cambio o modificación al alcance del trabajo podrá ajustarse en costo y tiempo.
      En caso de requerir permisos o autorizaciones, correrán por cuenta del cliente.
      Vigencia de la cotización: 7 días naturales a partir de la fecha indicada.
    </div>
  </div>

  <!-- FOOTER -->
  <div style="margin-top:16px;border-top:2px solid #013144;padding-top:6px;display:flex;justify-content:space-between;align-items:center;font-family:Arial,Helvetica,sans-serif;">
    <div style="font-size:11px;letter-spacing:2px;color:#013144;font-weight:bold;">TU MANTENIMIENTO INTELIGENTE</div>
    <div style="text-align:right;">
      <div style="font-size:14px;font-weight:900;color:#013144;line-height:1;">BID</div>
      <div style="font-size:6px;letter-spacing:1.5px;color:#013144;font-weight:bold;">SOLUCIONES INTEGRALES</div>
    </div>
  </div>

</div>
</body>
</html>`;
}

// ── Handler ──────────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || user.role !== "admin") {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const {
      lead_id, folio, client_name, client_email, client_phone,
      quote_date, service_type, description, photos_base64, subtotal, extra_notes,
    } = body;

    const svcLabelMap = {
      plomeria: "plomería", electricidad: "electricidad", pintura: "pintura",
      impermeabilizacion: "impermeabilización", carpinteria: "carpintería",
      cerrajeria: "cerrajería", mantenimiento_general: "mantenimiento general", otro: "servicios",
    };
    const svcLabel = svcLabelMap[service_type] || "mantenimiento";

    let aiIntro = `Estimado(a) ${client_name}, es un gusto presentarle la siguiente propuesta económica para los trabajos de ${svcLabel} en su propiedad. En BID Soluciones Integrales nos comprometemos a ofrecer un servicio de alta calidad, con personal certificado y materiales de primera, garantizando resultados duraderos y a su entera satisfacción.`;
    let aiStages = null;

    try {
      const aiRes = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: `Eres el sistema de cotizaciones de BID Soluciones Integrales.
Genera para un cliente:
1. Un párrafo introductorio profesional de 2-3 oraciones para una cotización de ${svcLabel}.
   El trabajo es: "${description}".
2. Exactamente 3 etapas del trabajo, específicas a la descripción dada. Sin emojis ni caracteres especiales.

Responde EXACTAMENTE en este formato JSON sin texto adicional:
{"intro":"parrafo aqui sin saltos de linea","stages":[{"title":"Nombre etapa","bullets":["bullet 1","bullet 2","bullet 3"]},{"title":"...","bullets":["..."]},{"title":"...","bullets":["..."]}]}`,
        response_json_schema: null,
      });

      const text = typeof aiRes === "string" ? aiRes : (aiRes?.result || aiRes?.text || "");
      const jsonMatch = text.match(/\{[\s\S]+\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.intro) aiIntro = parsed.intro;
        if (parsed.stages?.length) aiStages = parsed.stages;
      }
    } catch (_) {
      // use defaults
    }

    const stages = (aiStages?.length ? aiStages : getDefaultStages(service_type)).slice(0, 3);

    // Nombre del archivo
    let tipoServicioSlug;
    if (service_type === "otro") {
      tipoServicioSlug = slugify((description || "").trim().split(/\s+/).slice(0, 2).join(" "));
    } else {
      tipoServicioSlug = slugify(serviceLabel(service_type));
    }
    const fileName = `${slugify(client_name)}-${slugify(folio)}-${tipoServicioSlug}.pdf`;

    // Generar HTML con los 3 fixes aplicados
    const html = buildHTML({
      folio, clientName: client_name, quoteDate: quote_date,
      serviceType: service_type, aiIntro, stages,
      subtotal: Number(subtotal) || 0,
      description,
      photosBase64: photos_base64 || [],
    });

    // Retornar HTML + fileName para que el frontend lo convierta a PDF con html2pdf.js
    return Response.json({ html, file_name: fileName });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});