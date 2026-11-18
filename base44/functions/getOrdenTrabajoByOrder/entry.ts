import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { htmlFromDocumentoRecord } from '../../shared/documentoHTML.js';

// Devuelve la ORDEN DE TRABAJO de una ServiceOrder para que el BIDER la abra
// desde su app en campo. Verifica que el caller sea el técnico asignado a esa
// orden (o admin/arquitecto). Regenera el HTML bajo demanda (sin almacenar el
// HTML pesado en la entidad). Doble ciego: no expone precio al cliente.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { order_id } = body || {};
    if (!order_id) return Response.json({ error: "Falta order_id" }, { status: 400 });

    const me = await base44.auth.me().catch(() => null);
    if (!me) return Response.json({ error: "No autenticado" }, { status: 401 });

    const isAdmin = me.role === "admin";
    const isArq = me.role === "arquitecto";
    const isProj = String(order_id).startsWith("proj:");

    let projectIdForDocs = null;
    if (isProj) {
      // proj:<project_id>: no hay ServiceOrder real. Resolver el proyecto y
      // validar que el bider sea responsable (etapa o asignación).
      const pid = String(order_id).slice(5);
      const proj = await sr.entities.OpProject.get(pid).catch(() => null);
      if (!proj) return Response.json({ error: "Proyecto no encontrado" }, { status: 404 });
      projectIdForDocs = pid;
      if (!isAdmin && !isArq) {
        const techs = await sr.entities.Technician.filter({ user_id: me.id }).catch(() => []);
        const tech = techs?.[0];
        if (!tech) return Response.json({ error: "No tienes acceso a esta orden de trabajo" }, { status: 403 });
        const ownsAssign = (await sr.entities.OpAssignment.filter({ project_id: pid, technician_id: tech.id }).catch(() => []))?.length > 0;
        const ownsStage = (await sr.entities.OpStage.filter({ responsible_technician_id: tech.id, project_id: pid }).catch(() => []))?.length > 0;
        if (!ownsAssign && !ownsStage) return Response.json({ error: "No tienes acceso a esta orden de trabajo" }, { status: 403 });
      }
    } else {
      const order = await sr.entities.ServiceOrder.get(order_id).catch(() => null);
      if (!order) return Response.json({ error: "Orden no encontrada" }, { status: 404 });
      if (!isAdmin && !isArq) {
        if (!order.technician_id) return Response.json({ error: "Sin orden de trabajo disponible" }, { status: 403 });
        const techs = await sr.entities.Technician.filter({ id: order.technician_id }).catch(() => []);
        const tech = techs?.[0];
        if (!tech || tech.user_id !== me.id) {
          return Response.json({ error: "No tienes acceso a esta orden de trabajo" }, { status: 403 });
        }
      }
    }

    // Busca la OT ligada a esta orden (o al proyecto ligado)
    let docs = [];
    if (isProj) {
      docs = await sr.entities.DocumentoProyecto.filter({
        project_id: projectIdForDocs, doc_type: "orden_trabajo",
      }).catch(() => []);
    } else {
      docs = await sr.entities.DocumentoProyecto.filter({
        order_id, doc_type: "orden_trabajo",
      }).catch(() => []);
      // Fallback: buscar por project_id si no hay por order_id
      if (!docs || docs.length === 0) {
        const projs = await sr.entities.OpProject.filter({ order_id }).catch(() => []);
        const pid = projs?.[0]?.id;
        if (pid) {
          docs = await sr.entities.DocumentoProyecto.filter({
            project_id: pid, doc_type: "orden_trabajo",
          }).catch(() => []);
        }
      }
    }

    const doc = (docs || []).sort((a, b) => (b.created_date || "").localeCompare(a.created_date || ""))[0];
    if (!doc) return Response.json({ error: "Aún no se ha generado la orden de trabajo para este trabajo" }, { status: 404 });

    return Response.json({
      folio: doc.folio,
      doc_type: doc.doc_type,
      html: htmlFromDocumentoRecord(doc),
      file_name: doc.file_name || "",
      created_date: doc.created_date || "",
      token: doc.token,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});