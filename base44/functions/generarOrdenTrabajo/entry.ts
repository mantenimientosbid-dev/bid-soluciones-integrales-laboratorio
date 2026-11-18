import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { buildOrdenTrabajoHTML, ordenTrabajoFileName } from '../../shared/documentoHTML.js';

// Genera una ORDEN DE TRABAJO ligada al proyecto/orden, usando el Design System
// oficial de BID (fam-operativo). SOLO admin o arquitecto (accessInfo).
// Documento INTERNO: SIN IVA, SIN precio al cliente (doble ciego). Muestra la
// jornada del técnico (su pago del día). Reusa OpStage (tareas), OpMaterial
// (materiales sin costo) y Technician (asignado). No duplica lógica existente.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });
    const sr = base44.asServiceRole;

    const body = await req.json().catch(() => ({}));
    const { project_id, order_id } = body || {};
    if (!project_id && !order_id) {
      return Response.json({ error: "Falta project_id u order_id" }, { status: 400 });
    }

    // Resuelve el proyecto desde project_id u order_id
    let project = null;
    if (project_id) {
      project = await sr.entities.OpProject.get(project_id).catch(() => null);
    } else if (order_id) {
      const projs = await sr.entities.OpProject.filter({ order_id }).catch(() => []);
      project = projs?.[0] || null;
    }
    if (!project) return Response.json({ error: "Proyecto no encontrado" }, { status: 404 });
    const pid = project.id;

    // Carga paralela: orden ligada, etapas, materiales
    let order = null;
    if (project.order_id) {
      order = await sr.entities.ServiceOrder.get(project.order_id).catch(() => null);
    }

    const [stages, materials] = await Promise.all([
      sr.entities.OpStage.filter({ project_id: pid }).catch(() => []),
      sr.entities.OpMaterial.filter({ project_id: pid }).catch(() => []),
    ]);

    // Datos del cliente (desde la orden o el proyecto)
    const clientName = order?.client_name || project.client_name || "Cliente";
    const clientPhone = order?.client_phone || order?.client_whatsapp || "";
    const serviceAddress = order?.service_address || project.address || "";
    const serviceDate = order?.service_date || project.start_date || "";
    const serviceTime = order?.service_time || "";

    // Técnico asignado (desde la orden o la asignación más reciente)
    let techName = order?.technician_name || "";
    let techSpecialty = "";
    let shiftLabel = order?.shift || "jornada_completa";
    if (order?.technician_id) {
      const techs = await sr.entities.Technician.filter({ id: order.technician_id }).catch(() => []);
      const tech = techs?.[0];
      if (tech) {
        techName = tech.name || techName;
        techSpecialty = (tech.specialties || []).join(", ") || tech.city || "";
      }
    }
    if (!techName) {
      // Fallback: asignación más reciente del proyecto
      const assigns = await sr.entities.OpAssignment.filter({ project_id: pid }).catch(() => []);
      const latest = (assigns || []).sort((a, b) => (b.date || "").localeCompare(a.date || ""))[0];
      if (latest) {
        techName = latest.technician_name || "";
        shiftLabel = latest.shift || shiftLabel;
      }
    }

    // Prioridad del proyecto
    const priority = project.priority || "media";

    // Instrucciones de acceso (notas del proyecto + notas de la orden)
    const accessNotes = [project.notes, order?.notes].filter(Boolean).join(" · ") || "";

    // Snapshot de etapas (tareas + avance)
    const stagesSnap = (stages || [])
      .sort((a, b) => (a.order_index || 0) - (b.order_index || 0))
      .map(s => ({
        name: s.name,
        status: s.status,
        notes: s.notes || "",
      }));

    // Snapshot de materiales SIN costos (doble ciego)
    const matsSnap = (materials || [])
      .filter(m => m.status !== "cancelado")
      .map(m => ({
        material: m.material,
        quantity: m.quantity,
        unit: "",
        notes: [m.supplier ? `Prov: ${m.supplier}` : "", m.status].filter(Boolean).join(" · "),
      }));

    // Folio OT-YYMM-NN
    const today = new Date().toISOString().slice(0, 10);
    const yy = today.slice(2, 4), mm = today.slice(5, 7);
    const prefix = `OT-${yy}${mm}-`;
    const existing = await sr.entities.DocumentoProyecto.list(1000).catch(() => []);
    const n = (existing || []).filter((d) => String(d.folio || '').startsWith(prefix)).length + 1;
    const folio = `${prefix}${String(n).padStart(2, '0')}`;
    const token = crypto.randomUUID();

    const html = buildOrdenTrabajoHTML({
      folio, fecha: today,
      clientName, clientPhone, serviceAddress,
      technicianName: techName, technicianSpecialty: techSpecialty,
      shiftLabel, serviceDate, serviceTime, priority,
      projectTitle: project.title || "",
      stages: stagesSnap, materials: matsSnap, accessNotes,
    });

    const fileName = ordenTrabajoFileName(folio, clientName);

    const doc = await sr.entities.DocumentoProyecto.create({
      project_id: pid, order_id: project.order_id || order_id || "",
      doc_type: "orden_trabajo", folio, token, file_name: fileName,
      client_name: clientName, client_email: order?.client_email || "",
      client_phone: clientPhone,
      project_title: project.title || "",
      technician_name: techName, technician_specialty: techSpecialty,
      shift_label: shiftLabel, service_date: serviceDate, service_time: serviceTime,
      priority, service_address: serviceAddress, access_notes: accessNotes,
      stages_snapshot: stagesSnap, materials_snapshot: matsSnap,
      generated_by_name: acc.name || "BID",
      client_visible: true,
    });

    return Response.json({
      document_id: doc.id, folio, token, html, file_name: fileName, doc_type: "orden_trabajo",
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});