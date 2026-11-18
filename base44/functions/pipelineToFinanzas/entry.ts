import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const SERVICE_LABELS = {
  plomeria: "Plomería",
  electricidad: "Electricidad",
  pintura: "Pintura",
  impermeabilizacion: "Impermeabilización",
  carpinteria: "Carpintería",
  cerrajeria: "Cerrajería",
  mantenimiento_general: "Mantenimiento Gral",
};

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { event, data, old_data } = body;

    if (!data) return Response.json({ ok: true, skipped: "no data" });

    // Solo cuando cambia el stage a "completados"
    if (data.stage !== "completados") return Response.json({ ok: true, skipped: "not completados" });
    if (old_data && old_data.stage === "completados") return Response.json({ ok: true, skipped: "already completados" });

    const lead = data;
    const servicioLabel = SERVICE_LABELS[lead.service_type] || lead.service_type || "Servicio";
    const today = new Date().toISOString().split("T")[0];

    // 1. Buscar proyecto existente por leadId (evitar duplicados)
    const existentes = await base44.asServiceRole.entities.FinanzaProyecto.filter({ leadId: lead.id });
    let proyectoId;

    if (existentes && existentes.length > 0) {
      // Ya existe — solo actualizar estado a Cerrado
      proyectoId = existentes[0].id;
      await base44.asServiceRole.entities.FinanzaProyecto.update(proyectoId, { estado: "Cerrado" });
    } else {
      // Crear proyecto nuevo
      const proyecto = await base44.asServiceRole.entities.FinanzaProyecto.create({
        nombre: lead.client_name ? `${servicioLabel} - ${lead.client_name}` : servicioLabel,
        cliente: lead.client_name || "",
        estado: "Cerrado",
        servicio: servicioLabel,
        fecha_inicio: lead.service_date || today,
        direccion: lead.address || "",
        presupuesto: lead.estimated_amount || 0,
        leadId: lead.id,
        pedidoId: lead.linked_order_id || undefined,
      });
      proyectoId = proyecto.id;
    }

    // 2. Verificar si ya existe un movimiento de ingreso para este lead (evitar duplicado)
    const movExistentes = await base44.asServiceRole.entities.FinanzaMovimiento.filter({
      leadId: lead.id,
      tipo: "ing",
    });

    if (movExistentes && movExistentes.length > 0) {
      return Response.json({ ok: true, skipped: "ingreso ya registrado", proyectoId });
    }

    // 3. Crear movimiento de ingreso solo si hay monto
    if (lead.estimated_amount && lead.estimated_amount > 0) {
      await base44.asServiceRole.entities.FinanzaMovimiento.create({
        tipo: "ing",
        fecha: lead.service_date || today,
        descripcion: `Servicio completado: ${servicioLabel} - ${lead.client_name || ""}`,
        categoria: servicioLabel,
        monto: lead.estimated_amount,
        proyectoId,
        leadId: lead.id,
        pedidoId: lead.linked_order_id || undefined,
      });
    }

    return Response.json({ ok: true, proyectoId });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});