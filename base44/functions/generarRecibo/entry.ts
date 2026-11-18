import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { buildReciboHTML, reciboFileName } from '../../shared/documentoHTML.js';

// Genera un RECIBO DE PAGO ligado al proyecto, usando el Design System oficial de BID.
// SOLO admin o arquitecto (accessInfo). Crea un DocumentoProyecto y devuelve el HTML
// self-contained para que el frontend lo convierta a PDF (misma vía que cotizaciones).
// IVA es parámetro por documento: 0% (servicios/mantenimiento) o 16% (obra/proyectos).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const {
      project_id, payment_concept, amount, iva_rate,
      payment_method, notes, saldo_pendiente, status,
    } = body || {};
    if (!project_id) return Response.json({ error: "Falta project_id" }, { status: 400 });

    const project = await sr.entities.OpProject.get(project_id).catch(() => null);
    if (!project) return Response.json({ error: "Proyecto no encontrado" }, { status: 404 });

    // Resolver cliente desde la orden ligada si existe.
    let clientName = project.client_name || "Cliente";
    let clientEmail = "";
    let clientPhone = "";
    if (project.order_id) {
      const order = await sr.entities.ServiceOrder.get(project.order_id).catch(() => null);
      if (order) {
        clientName = order.client_name || clientName;
        clientEmail = order.client_email || "";
        clientPhone = order.client_phone || order.client_whatsapp || "";
      }
    }

    const amt = Number(amount || 0);
    const rate = Number(iva_rate || 0);
    const ivaAmount = Math.round(amt * (rate / 100) * 100) / 100;
    const total = Math.round((amt + ivaAmount) * 100) / 100;

    // Folio REC-YYMM-NN
    const today = new Date().toISOString().slice(0, 10);
    const yy = today.slice(2, 4), mm = today.slice(5, 7);
    const prefix = `REC-${yy}${mm}-`;
    const existing = await sr.entities.DocumentoProyecto.list(1000).catch(() => []);
    const n = (existing || []).filter((d) => String(d.folio || '').startsWith(prefix)).length + 1;
    const folio = `${prefix}${String(n).padStart(2, '0')}`;
    const token = crypto.randomUUID();

    const html = buildReciboHTML({
      folio, fecha: today, clientName, clientPhone,
      projectTitle: project.title || "",
      payment_concept: payment_concept || "Abono",
      amount: amt, ivaRate: rate, ivaAmount, total,
      payment_method: payment_method || "",
      status: status || "pagado",
      saldoPendiente: Number(saldo_pendiente || 0),
      notes: notes || "",
      generatedByName: acc.name || "BID",
    });

    const fileName = reciboFileName(folio, clientName);

    const doc = await sr.entities.DocumentoProyecto.create({
      project_id, order_id: project.order_id || "",
      doc_type: "recibo", folio, token, file_name: fileName,
      client_name: clientName, client_email: clientEmail, client_phone: clientPhone,
      project_title: project.title || "",
      amount: amt, payment_concept: payment_concept || "Abono",
      iva_rate: rate, iva_amount: ivaAmount, total,
      payment_method: payment_method || "", status: status || "pagado",
      saldo_pendiente: Number(saldo_pendiente || 0), notes: notes || "",
      generated_by_name: acc.name || "BID",
      client_visible: true,
    });

    return Response.json({
      document_id: doc.id, folio, token, html, file_name: fileName, doc_type: "recibo",
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});