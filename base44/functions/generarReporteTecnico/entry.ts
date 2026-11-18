import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { generateReporteTecnico } from '../../shared/reporteTecnico.js';

// Genera un REPORTE TÉCNICO ligado a un proyecto y su visita (ReporteVisita).
// Es el documento formal/imprimible de lo que el RO encontró en su inspección.
// SOLO admin o arquitecto (accessInfo). DOBLE CIEGO: no muestra costo interno,
// pago del técnico ni margen. Solo datos técnicos.
// Aditivo: reusa ReporteVisita (conceptos, fotos, llegada), BidaiReporte
// (recomendaciones) y datos del proyecto. Anti-duplicado por visita_id.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { project_id, visita_id = "" } = body || {};
    if (!project_id) return Response.json({ error: "Falta project_id" }, { status: 400 });

    const result = await generateReporteTecnico(base44, {
      project_id,
      visita_id,
      generated_by_name: acc.name || "BID",
    });

    if (result?.error) {
      return Response.json({ error: result.error }, { status: 400 });
    }

    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});