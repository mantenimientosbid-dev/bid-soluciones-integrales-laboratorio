import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

/**
 * Upsert anti-duplicados en el maestro Client.
 * Busca por email o teléfono; si encuentra, actualiza; si no, crea.
 */
async function upsertClient(base44, data, source) {
  const { email, phone, whatsapp, full_name } = data;
  if (!email && !phone && !whatsapp) return { skipped: 'no contact data' };

  // Buscar por email o teléfono/whatsapp
  const queries = [];
  if (email) queries.push(base44.asServiceRole.entities.Client.filter({ email }));
  if (phone) queries.push(base44.asServiceRole.entities.Client.filter({ phone }));
  if (whatsapp) queries.push(base44.asServiceRole.entities.Client.filter({ whatsapp }));

  const results = await Promise.all(queries);
  const existing = results.flat().find(c => c && c.id);
  if (!existing) {
    // Crear nuevo
    return await base44.asServiceRole.entities.Client.create({
      email: email || null,
      full_name: full_name || null,
      phone: phone || null,
      whatsapp: whatsapp || null,
      source,
      active: true,
    });
  }

  // Actualizar: solo rellenar campos vacíos, no sobrescribir existentes
  const updates = {};
  if (email && !existing.email) updates.email = email;
  if (full_name && !existing.full_name) updates.full_name = full_name;
  if (phone && !existing.phone) updates.phone = phone;
  if (whatsapp && !existing.whatsapp) updates.whatsapp = whatsapp;

  if (Object.keys(updates).length === 0) return existing;
  return await base44.asServiceRole.entities.Client.update(existing.id, updates);
}

/**
 * Enriquece el maestro Client con datos existentes en PipelineLead / ServiceOrder
 * / Cotizacion del mismo email. SOLO rellena campos vacíos (aditivo, no sobrescribe).
 */
async function enrichClientFromRecords(base44, email, client) {
  if (!email || !client?.id) return client;
  const sr = base44.asServiceRole;
  const leads = await sr.entities.PipelineLead.filter({ client_email: email }).catch(() => []);
  const orders = await sr.entities.ServiceOrder.filter({ client_email: email }).catch(() => []);
  const cotizs = await sr.entities.Cotizacion.filter({ client_email: email }).catch(() => []);
  const pick = (arr, field) => arr.find(x => x && x[field])?.[field];

  const updates = {};
  if (!client.full_name) {
    const name = pick(leads, 'client_name') || pick(orders, 'client_name') || pick(cotizs, 'client_name');
    if (name) updates.full_name = name;
  }
  if (!client.phone) {
    const phone = pick(leads, 'client_phone') || pick(orders, 'client_phone');
    if (phone) updates.phone = phone;
  }
  if (!client.whatsapp) {
    const wa = pick(orders, 'client_whatsapp');
    if (wa) updates.whatsapp = wa;
  }
  if (!client.address) {
    const addr = pick(leads, 'address') || pick(orders, 'service_address');
    if (addr) updates.address = addr;
  }
  if (Object.keys(updates).length === 0) return client;
  try {
    return await sr.entities.Client.update(client.id, updates);
  } catch (e) {
    return client;
  }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const payload = await req.json();

    // ── FUENTE 0: automatización de entidad (entity event) ──
    // Las automatizaciones entity disparan con { event: { type, entity_name, entity_id }, data, old_data }.
    // Mapear entity_name al flujo correspondiente (mismo upsert que los sources manuales).
    if (payload?.event?.entity_name) {
      const ent = payload.event.entity_name;
      const rec = payload.data || null;
      if (ent === 'PipelineLead' && rec) {
        const result = await upsertClient(base44, {
          email: rec.client_email, full_name: rec.client_name, phone: rec.client_phone, whatsapp: null,
        }, 'Pipeline');
        return Response.json({ success: true, source: 'lead', client_id: result.id });
      }
      if (ent === 'ServiceOrder' && rec) {
        const result = await upsertClient(base44, {
          email: rec.client_email, full_name: rec.client_name, phone: rec.client_phone, whatsapp: rec.client_whatsapp,
        }, 'Orden');
        return Response.json({ success: true, source: 'order', client_id: result.id });
      }
      // Entidad no manejada por este sync: no es error, ignorar.
      return Response.json({ skipped: `entity ${ent} not handled` });
    }

    // ── FUENTE 1: usuario cliente (login) — auto-claim aditivo por email ──
    if (payload.source === 'user') {
      const user = payload.user;
      if (!user) return Response.json({ skipped: 'no user' });
      if (user.role && user.role !== 'user') {
        return Response.json({ skipped: `role ${user.role} excluded` });
      }
      // Excluir técnicos (tienen su propio flujo Bider)
      try {
        const techs = await base44.asServiceRole.entities.Technician.filter({ email: user.email });
        if (techs && techs.length) return Response.json({ skipped: 'technician excluded' });
      } catch (e) {}

      let client = await upsertClient(base44, {
        email: user.email,
        full_name: user.full_name,
        phone: user.phone || null,
        whatsapp: user.whatsapp || null,
      }, 'Usuario web');
      client = await enrichClientFromRecords(base44, user.email, client);

      // Marcar cuenta como reclamada (solo primera vez) — aditivo
      const first_login = user.client_claimed !== true;
      if (first_login) {
        const userUpdates = { client_claimed: true, linked_client_id: client.id };
        if (!user.phone && client.phone) userUpdates.phone = client.phone;
        if (!user.whatsapp && client.whatsapp) userUpdates.whatsapp = client.whatsapp;
        try {
          await base44.asServiceRole.entities.User.update(user.id, userUpdates);
        } catch (e) {}
      } else if (!user.linked_client_id && client.id) {
        try {
          await base44.asServiceRole.entities.User.update(user.id, { linked_client_id: client.id });
        } catch (e) {}
      }

      return Response.json({
        success: true,
        source: 'user',
        client_id: client.id,
        first_login,
        onboarding_needed: user.onboarding_completed !== true,
        client_summary: {
          full_name: client.full_name || user.full_name || null,
          phone: client.phone || user.phone || null,
          whatsapp: client.whatsapp || user.whatsapp || null,
          address: client.address || null,
        },
      });
    }

    // ── FUENTE 2: nuevo lead del pipeline ──
    if (payload.source === 'lead') {
      const lead = payload.lead || payload.data;
      if (!lead) return Response.json({ skipped: 'no lead' });
      const result = await upsertClient(base44, {
        email: lead.client_email,
        full_name: lead.client_name,
        phone: lead.client_phone,
        whatsapp: null,
      }, 'Pipeline');
      return Response.json({ success: true, source: 'lead', client_id: result.id });
    }

    // ── FUENTE 3: nueva orden de servicio ──
    if (payload.source === 'order') {
      const order = payload.order || payload.data;
      if (!order) return Response.json({ skipped: 'no order' });
      const result = await upsertClient(base44, {
        email: order.client_email,
        full_name: order.client_name,
        phone: order.client_phone,
        whatsapp: order.client_whatsapp,
      }, 'Orden');
      return Response.json({ success: true, source: 'order', client_id: result.id });
    }

    return Response.json({ error: 'unknown source' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});