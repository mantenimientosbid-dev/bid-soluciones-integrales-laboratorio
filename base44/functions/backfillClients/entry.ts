import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

/**
 * Backfill inicial: recorre Users (clientes), PipelineLeads y ServiceOrders
 * y hace upsert en Client aplicando la regla anti-duplicados.
 */
async function upsertClient(base44, data, source) {
  const { email, phone, whatsapp, full_name } = data;
  if (!email && !phone && !whatsapp) return { skipped: true };

  const queries = [];
  if (email) queries.push(base44.asServiceRole.entities.Client.filter({ email }));
  if (phone) queries.push(base44.asServiceRole.entities.Client.filter({ phone }));
  if (whatsapp) queries.push(base44.asServiceRole.entities.Client.filter({ whatsapp }));

  const results = await Promise.all(queries);
  const existing = results.flat().find(c => c && c.id);

  if (!existing) {
    return await base44.asServiceRole.entities.Client.create({
      email: email || null,
      full_name: full_name || null,
      phone: phone || null,
      whatsapp: whatsapp || null,
      source,
      active: true,
    });
  }

  const updates = {};
  if (email && !existing.email) updates.email = email;
  if (full_name && !existing.full_name) updates.full_name = full_name;
  if (phone && !existing.phone) updates.phone = phone;
  if (whatsapp && !existing.whatsapp) updates.whatsapp = whatsapp;

  if (Object.keys(updates).length === 0) return existing;
  return await base44.asServiceRole.entities.Client.update(existing.id, updates);
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    let created = 0, updated = 0, skipped = 0;
    const seen = new Set();

    // 1. Users con rol "user" (clientes, no admin/técnico/bider)
    let users = [];
    try {
      users = await base44.asServiceRole.entities.User.list("-created_date", 500);
    } catch { /* User list might be restricted */ }

    for (const u of users) {
      if (u.role && u.role !== 'user') continue;
      if (!u.email) continue;
      try {
        const result = await upsertClient(base44, {
          email: u.email, full_name: u.full_name, phone: u.phone || null, whatsapp: u.whatsapp || null,
        }, 'Usuario web');
        if (result.id && !seen.has(result.id)) { seen.add(result.id); created++; }
        else updated++;
      } catch { skipped++; }
    }

    // 2. PipelineLeads
    let leads = [];
    try {
      leads = await base44.asServiceRole.entities.PipelineLead.list("-created_date", 500);
    } catch { /* */ }

    for (const lead of leads) {
      try {
        const result = await upsertClient(base44, {
          email: lead.client_email, full_name: lead.client_name, phone: lead.client_phone, whatsapp: null,
        }, 'Pipeline');
        if (result.id && !seen.has(result.id)) { seen.add(result.id); created++; }
        else updated++;
      } catch { skipped++; }
    }

    // 3. ServiceOrders
    let orders = [];
    try {
      orders = await base44.asServiceRole.entities.ServiceOrder.list("-created_date", 500);
    } catch { /* */ }

    for (const order of orders) {
      try {
        const result = await upsertClient(base44, {
          email: order.client_email, full_name: order.client_name,
          phone: order.client_phone, whatsapp: order.client_whatsapp,
        }, 'Orden');
        if (result.id && !seen.has(result.id)) { seen.add(result.id); created++; }
        else updated++;
      } catch { skipped++; }
    }

    return Response.json({ success: true, created, updated, skipped });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});