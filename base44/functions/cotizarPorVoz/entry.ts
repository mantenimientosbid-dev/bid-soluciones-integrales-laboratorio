import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { buildHTML, serviceLabel, slugify } from '../../shared/cotizacionHTML.js';
import { resolverCostosMateriales } from '../../shared/vozMateriales.js';
import { crearCotizacionBorrador } from '../../shared/cotizacionBuild.js';

// COTIZADOR POR VOZ — nuevo modo de crear una Cotizacion a partir de una nota de voz.
// Reusa la entidad Cotizacion, buildHTML (misma plantilla que generateCotizacion),
// MaterialItem (costos reales del catalogo/inventario) e InvokeLLM (analisis + estimacion).
// SOLO admin o arquitecto (accessInfo). Crea un BORRADOR (status "activa"); NO envia al cliente.
const norm = (s) => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const {
      transcription, client_name, client_email, client_phone,
      service_type, audio_url, lead_id, format_type, conceptos,
    } = body || {};
    if (!transcription || !String(transcription).trim())
      return Response.json({ error: "Falta la transcripcion del audio" }, { status: 400 });
    if (!client_name) return Response.json({ error: "Falta el nombre del cliente" }, { status: 400 });

    const svcType = service_type || "mantenimiento_general";
    const svcLabelStr = serviceLabel(svcType);
    const today = new Date().toISOString().slice(0, 10);

    // 1) Analisis con IA: extrae descripcion, materiales, tiempo, etapas e intro.
    const ai = await sr.integrations.Core.InvokeLLM({
      prompt: `Eres el asistente de cotizaciones de BID Soluciones Integrales (plomeria, electricidad, pintura, impermeabilizacion, carpinteria, cerrajeria, mantenimiento).
A partir de la transcripcion de una nota de voz del responsable de obra, extrae la informacion para armar una cotizacion:
- service_description: descripcion clara y profesional del trabajo (1-2 oraciones).
- materials: lista de materiales mencionados, cada uno {name, quantity (numero, por defecto 1), unit (pieza/metro/kg/litro/bolsa/conexion)}.
- estimated_hours: horas estimadas del trabajo si se mencionan (numero), o 0 si no se mencionan.
- suggested_labor_cost: costo razonable de mano de obra en MXN (estimacion) segun el trabajo descrito.
- stages: 2 a 4 etapas del trabajo, cada una {title, description, bullets:[3-5 trabajos especificos]}.
- ai_intro: parrafo introductorio profesional (2-3 oraciones) para la cotizacion.
Responde SOLO el objeto JSON.
Transcripcion: "${String(transcription).replace(/"/g, "'")}"`,
      response_json_schema: {
        type: "object",
        properties: {
          service_description: { type: "string" },
          materials: { type: "array", items: { type: "object", properties: { name: { type: "string" }, quantity: { type: "number" }, unit: { type: "string" } } } },
          estimated_hours: { type: "number" },
          suggested_labor_cost: { type: "number" },
          stages: { type: "array", items: { type: "object", properties: { title: { type: "string" }, description: { type: "string" }, bullets: { type: "array", items: { type: "string" } } } } },
          ai_intro: { type: "string" },
        },
      },
    }).catch(() => ({}));

    const service_description = ai?.service_description || String(transcription).slice(0, 280);
    const materials = (ai?.materials || []).map(m => ({
      name: String(m.name || "").trim(),
      quantity: Number(m.quantity) || 1,
      unit: String(m.unit || "pieza").trim() || "pieza",
    })).filter(m => m.name);
    const estimated_hours = Number(ai?.estimated_hours) || 0;
    const suggested_labor = Number(ai?.suggested_labor_cost) || 0;
    const stages = (ai?.stages && ai.stages.length ? ai.stages : [
      { title: "Trabajo a realizar", description: service_description, bullets: ["Diagnostico", "Ejecucion", "Pruebas y entrega"] },
    ]).slice(0, 4);
    const aiIntro = ai?.ai_intro || `Estimado(a) ${client_name}, es un gusto presentarle la siguiente propuesta economica para los trabajos de ${svcLabelStr} en su propiedad. En BID Soluciones Integrales nos comprometemos a ofrecer un servicio de alta calidad, con personal certificado y materiales de primera.`;

    // 2-3) Buscar costos reales en el catalogo + estimar faltantes (reusa helper
    // compartido con BIDAI — mismo mecanismo voz -> IA -> InventoryItem).
    const withCosts = await resolverCostosMateriales(sr, materials);

    // 4) Subtotal = materiales + mano de obra.
    const materialsTotal = withCosts.reduce((s, m) => s + (Number(m.cost) || 0) * (Number(m.quantity) || 1), 0);
    const subtotal = Math.round((materialsTotal + suggested_labor) * 100) / 100;

    // 5-7) Crear el BORRADOR de Cotizacion (folio + HTML + entidad) reusando el
    // helper compartido con BIDAI (mismo mecanismo de cotizacion).
    const { cot, folio, token, html, file_name: fileName } = await crearCotizacionBorrador(sr, {
      client_name, client_phone, client_email, service_type: svcType,
      description: service_description, ai_intro: aiIntro, stages,
      materialsWithCosts: withCosts, subtotal, include_iva: false,
      transcription: String(transcription), hours: estimated_hours,
      lead_id: lead_id || "", format_type: format_type || "cotizacion",
      conceptos: Array.isArray(conceptos) ? conceptos : [],
      mano_obra: suggested_labor,
    });

    // BORRADOR: NO mueve el lead a "cotizados". El lead se queda en su etapa con
    // una etiqueta "Borrador de cotización". Solo al ENVIAR (marcarEnviada) el
    // borrador pasa a "activa" y el lead avanza a "cotizados".

    return Response.json({
      cotizacion_id: cot.id,
      folio, token, html, file_name: fileName,
      service_description, ai_intro: aiIntro, stages,
      materials: withCosts,
      materials_total: materialsTotal,
      suggested_labor_cost: suggested_labor,
      estimated_hours,
      subtotal,
      service_type: svcType,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});