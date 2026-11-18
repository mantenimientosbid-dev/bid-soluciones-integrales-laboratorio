import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const SERVICE_TYPE_LABEL = {
  plomeria: "Plomería",
  electricidad: "Electricidad",
  pintura: "Pintura",
  impermeabilizacion: "Impermeabilización",
  carpinteria: "Carpintería",
  cerrajeria: "Cerrajería",
  mantenimiento_general: "Mantenimiento General",
  otro: "Servicio",
};

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Fetch all leads in programados or en_ejecucion without a linked order
    const allLeads = await base44.asServiceRole.entities.PipelineLead.list("-created_date", 500);
    const leadsToProcess = allLeads.filter(l =>
      (l.stage === "programados" || l.stage === "en_ejecucion") && !l.linked_order_id
    );

    const results = [];

    for (const lead of leadsToProcess) {
      const serviceName = SERVICE_TYPE_LABEL[lead.service_type] || "Servicio";
      const orderStatus = lead.stage === "en_ejecucion" ? "en_proceso" : "confirmado";

      const orderData = {
        client_name: lead.client_name || "",
        client_email: lead.client_email || "sin-email@bid.mx",
        client_phone: lead.client_phone || "",
        service_address: lead.address || "",
        service_date: lead.service_date || new Date().toISOString().split("T")[0],
        service_time: lead.service_time || "",
        technician_name: lead.assigned_bider || "",
        services: [
          {
            service_id: lead.service_type || "otro",
            service_name: serviceName,
            price: lead.estimated_amount || 0,
            tokens: 1,
          },
        ],
        total_price: lead.estimated_amount || 0,
        total_tokens: 1,
        status: orderStatus,
        payment_status: "pendiente",
        notes: `Orden generada desde Pipeline (${lead.folio || lead.id}).\n${lead.notes || ""}`.trim(),
      };

      const newOrder = await base44.asServiceRole.entities.ServiceOrder.create(orderData);

      await base44.asServiceRole.entities.PipelineLead.update(lead.id, {
        linked_order_id: newOrder.id,
      });

      results.push({ lead_id: lead.id, folio: lead.folio, order_id: newOrder.id, status: orderStatus });
    }

    return Response.json({
      ok: true,
      processed: results.length,
      results,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});