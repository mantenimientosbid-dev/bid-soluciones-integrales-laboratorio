import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { buildBitacoraHTML, bitacoraFileName } from '../../shared/documentoHTML.js';

// Genera la BITÁCORA DE OBRA — un registro FIEL de lo que pasó en la obra,
// día por día, quién hizo qué. Sin adornos ni interpretación.
// Toma las entradas REALES de WorkLogEntry del proyecto dentro del periodo
// seleccionado y los materiales entregados (OpMaterial) SIN costos.
// Fam-operativo. SIN IVA (no lleva montos). SOLO admin o arquitecto.
// Aditivo: no modifica los registros originales del técnico.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { project_id, periodo_start, periodo_end } = body || {};
    if (!project_id) return Response.json({ error: "Falta project_id" }, { status: 400 });

    const project = await sr.entities.OpProject.get(project_id).catch(() => null);
    if (!project) return Response.json({ error: "Proyecto no encontrado" }, { status: 404 });

    // Resolver cliente desde la orden ligada si existe.
    let clientName = project.client_name || "Cliente";
    let clientEmail = "";
    let clientPhone = "";
    let serviceAddress = project.address || "";
    if (project.order_id) {
      const order = await sr.entities.ServiceOrder.get(project.order_id).catch(() => null);
      if (order) {
        clientName = order.client_name || clientName;
        clientEmail = order.client_email || "";
        clientPhone = order.client_phone || order.client_whatsapp || "";
        serviceAddress = order.service_address || serviceAddress;
      }
    }

    // Periodo: por defecto todo el proyecto (start_date a hoy).
    const pStart = periodo_start || project.actual_start || project.start_date || "";
    const pEnd = periodo_end || project.actual_end || project.end_date || new Date().toISOString().slice(0, 10);

    const inPeriod = (dateStr) => {
      if (!dateStr) return false;
      const d = String(dateStr).slice(0, 10);
      if (pStart && d < pStart) return false;
      if (pEnd && d > pEnd) return false;
      return true;
    };

    // ── Entradas de bitácora (WorkLogEntry) ──────────────────────────────
    // Se buscan por project_id y también por order_id (las entradas antiguas
    // usan order_id). Se filtra por periodo usando created_date.
    const logQueries = [{ project_id }];
    if (project.order_id) logQueries.push({ order_id: project.order_id });
    const logResults = await Promise.all(
      logQueries.map(f => sr.entities.WorkLogEntry.filter(f).catch(() => []))
    );
    const allLogs = [...(logResults[0] || []), ...(logResults[1] || [])];
    const seenLogIds = new Set();
    const logEntries = allLogs
      .filter(e => !seenLogIds.has(e.id) && seenLogIds.add(e.id))
      .filter(e => inPeriod(e.created_date))
      .sort((a, b) => new Date(a.created_date || 0) - new Date(b.created_date || 0));

    // Snapshot de entradas (registro fiel — sin editar el contenido).
    const entriesSnapshot = logEntries.map(e => ({
      when: e.created_date || "",
      text: e.text || "",
      technician_name: e.technician_name || "",
      audio_url: e.audio_url || "",
      category: e.category || "trabajo",
      photos: [],
    }));

    // Incidencias: entradas con category "complicacion".
    const incidenciasSnapshot = logEntries
      .filter(e => (e.category || "") === "complicacion")
      .map(e => ({
        when: e.created_date || "",
        text: e.text || "",
        technician_name: e.technician_name || "",
      }));

    // ── Material utilizado (OpMaterial entregado en el periodo, SIN costos) ──
    const materials = await sr.entities.OpMaterial.filter({ project_id }).catch(() => []);
    const materialsLogSnapshot = (materials || [])
      .filter(m => (m.status || "") === "entregado")
      .filter(m => inPeriod(m.delivery_date || m.purchase_date))
      .sort((a, b) => new Date(a.delivery_date || a.purchase_date || 0) - new Date(b.delivery_date || b.purchase_date || 0))
      .map(m => ({
        material: m.material || "",
        quantity: m.quantity || 0,
        unit: m.unit || "",
        date: m.delivery_date || m.purchase_date || "",
      }));

    // Folio BIT-YYMM-NN
    const today = new Date().toISOString().slice(0, 10);
    const yy = today.slice(2, 4), mm = today.slice(5, 7);
    const prefix = `BIT-${yy}${mm}-`;
    const existing = await sr.entities.DocumentoProyecto.list(1000).catch(() => []);
    const n = (existing || []).filter((d) => String(d.folio || '').startsWith(prefix)).length + 1;
    const folio = `${prefix}${String(n).padStart(2, '0')}`;
    const token = crypto.randomUUID();

    // Etiqueta de periodo legible.
    const fmtFecha = (s) => {
      if (!s) return "—";
      const [y, m, d] = s.slice(0, 10).split("-");
      return `${d}/${m}/${y}`;
    };
    const periodoLabel = `Del ${fmtFecha(pStart)} al ${fmtFecha(pEnd)}`;

    const html = buildBitacoraHTML({
      folio,
      fecha: today,
      periodoStart: pStart,
      periodoEnd: pEnd,
      periodoLabel,
      clientName,
      projectTitle: project.title || "",
      serviceAddress,
      entries: entriesSnapshot,
      incidencias: incidenciasSnapshot,
      materialsLog: materialsLogSnapshot,
      generatedByName: acc.name || "BID",
    });

    const fileName = bitacoraFileName(folio, clientName);

    const doc = await sr.entities.DocumentoProyecto.create({
      project_id,
      order_id: project.order_id || "",
      doc_type: "bitacora",
      folio,
      token,
      file_name: fileName,
      client_name: clientName,
      client_email: clientEmail,
      client_phone: clientPhone,
      project_title: project.title || "",
      service_address: serviceAddress,
      generated_by_name: acc.name || "BID",
      client_visible: true,
      periodo_start: pStart,
      periodo_end: pEnd,
      entries_snapshot: entriesSnapshot,
      incidencias_snapshot: incidenciasSnapshot,
      materials_log_snapshot: materialsLogSnapshot,
    });

    return Response.json({
      document_id: doc.id,
      folio,
      token,
      html,
      file_name: fileName,
      doc_type: "bitacora",
      entries_count: entriesSnapshot.length,
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});