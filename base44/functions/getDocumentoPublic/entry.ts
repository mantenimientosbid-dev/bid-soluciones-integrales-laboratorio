import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { htmlFromDocumentoRecord } from '../../shared/documentoHTML.js';

// Lectura PÚBLICA de un documento (recibo/cronograma) por TOKEN único.
// No requiere auth: el token es inadivinable y único. Regenera el HTML desde
// los datos guardados (no se almacena el HTML pesado en la entidad).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { token } = body || {};
    if (!token || typeof token !== "string") {
      return Response.json({ error: "Enlace inválido" }, { status: 400 });
    }

    const found = await base44.asServiceRole.entities.DocumentoProyecto.filter({ token });
    const doc = found?.[0] || null;
    if (!doc) return Response.json({ error: "Documento no encontrado" }, { status: 404 });

    // SEGURIDAD: Administración de proyecto es INTERNO — bloquear acceso público.
    if (doc.doc_type === "administracion") {
      return Response.json({ error: "Documento no disponible" }, { status: 403 });
    }

    return Response.json({
      folio: doc.folio,
      doc_type: doc.doc_type,
      client_name: doc.client_name || "",
      project_title: doc.project_title || "",
      html: htmlFromDocumentoRecord(doc),
      file_name: doc.file_name || "",
      created_date: doc.created_date || "",
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});