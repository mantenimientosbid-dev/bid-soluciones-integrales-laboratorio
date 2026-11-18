import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';

// Lista las cotizaciones del cliente logueado. Match por email (todas las del lead)
// y TAMBIÉN por token (accepted_by_user_id). Service-role para saltar el RLS admin-only
// de Cotizacion, devolviendo solo lo del cliente. Doble ciego (sin costo de técnico ni
// margen — la cotización no los guarda). Incluye linked_order_id + schedule resuelta
// (scheduled_date/scheduled_time/order_status) para saber si el servicio ya está agendado.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    let user = null;
    try { user = await base44.auth.me(); } catch (_) { user = null; }
    if (!user || !user.email) {
      return Response.json({ error: "Autenticación requerida" }, { status: 401 });
    }

    const sr = base44.asServiceRole;
    const norm = (s) => (s || "").trim().toLowerCase();
    const normEmail = norm(user.email);
    const uid = user.id;

    // FAIL-CLOSED: sin identificadores utilizables, devolver vacío (nunca "todas").
    if (!normEmail && !uid) return Response.json([]);

    // Fuentes (service-role salta el RLS admin-only; el filtro de dueño se aplica SIEMPRE).
    let byToken = [];
    try {
      byToken = await sr.entities.Cotizacion.filter({ accepted_by_user_id: uid }, "-quote_date", 50);
    } catch (_) { byToken = []; }
    const byEmail = await sr.entities.Cotizacion.filter(
      { client_email: user.email }, "-quote_date", 50
    ).catch(() => []);
    let broad = [];
    try {
      broad = await sr.entities.Cotizacion.list("-created_date", 200);
    } catch (_) { broad = []; }

    // Owner check FAIL-CLOSED (privacidad estricta).
    const owns = (c) =>
      (uid && c.accepted_by_user_id && c.accepted_by_user_id === uid) ||
      (normEmail && norm(c.client_email) === normEmail);

    const seen = new Set();
    const merged = [...(byToken || []), ...(byEmail || []), ...(broad || [])];
    const data = [];
    for (const c of merged) {
      if (!c || seen.has(c.id)) continue;
      if (!owns(c)) continue;
      // Los borradores son internos (no enviados): no se muestran al cliente.
      if (c.status === "borrador") continue;
      seen.add(c.id);
      data.push({
        id: c.id,
        folio: c.folio,
        client_name: c.client_name || "",
        service_label: c.service_label || "",
        service_type: c.service_type || "",
        quote_date: c.quote_date || "",
        vigencia_days: c.vigencia_days ?? 7,
        subtotal: c.subtotal ?? 0,
        total: c.total ?? 0,
        status: c.status || "activa",
        token: c.token || "",
        accepted_at: c.accepted_at || "",
        accepted_by: c.accepted_by || "",
        accepted_signature_url: c.accepted_signature_url || "",
        anticipo_amount: c.anticipo_amount ?? 0,
        anticipo_status: c.anticipo_status || "",
        linked_order_id: c.linked_order_id || "",
        scheduled_date: "",
        scheduled_time: "",
        order_status: "",
      });
    }

    // Resolver schedule de las cotizaciones aceptadas con orden ligada (una sola query).
    const linkedIds = data
      .filter(c => c.status === "aceptada" && c.linked_order_id)
      .map(c => c.linked_order_id);
    const orderMap = {};
    if (linkedIds.length) {
      const orders = await sr.entities.ServiceOrder.filter({ id: { $in: linkedIds } }).catch(() => []);
      for (const o of orders || []) orderMap[o.id] = o;
    }
    for (const c of data) {
      const o = c.linked_order_id ? orderMap[c.linked_order_id] : null;
      if (o) {
        c.scheduled_date = o.service_date || "";
        c.scheduled_time = o.service_time || "";
        c.order_status = o.status || "";
      }
    }

    data.sort((a, b) => (b.quote_date || "").localeCompare(a.quote_date || ""));
    return Response.json(data);
  } catch (error) {
    return Response.json({ error: error.message || "Error al cargar cotizaciones" }, { status: 500 });
  }
});