import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';

// Resumen del condominio para el RESIDENTE. Fail-closed: requiere user.condo_id.
// Devuelve:
//  - info del condominio (nombre, ubicación, amenidades)
//  - avisos del admin (CondoAviso) del condominio
//  - servicios programados / en curso en áreas comunes (CondoReport con status aprobado/en_proceso),
//    SANITIZADOS: sin reporter_email, sin reporter_name, sin precios estimados (doble ciego).
//  - conteo de los propios reportes del residente (por reporter_email)
// El residente solo ve lo de SU condominio. No ve datos de otros residentes ni costos internos.

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    let user = null;
    try { user = await base44.auth.me(); } catch (_) { user = null; }
    if (!user) return Response.json({ error: "auth" }, { status: 401 });

    const condoId = String(user.condo_id || "").trim();
    if (!condoId) return Response.json({ error: "no_condo" }, { status: 403 });

    const sr = base44.asServiceRole;
    const [condos, avisos, reports] = await Promise.all([
      sr.entities.Condo.filter({ id: condoId }).catch(() => []),
      sr.entities.CondoAviso.filter({ condo_id: condoId }).catch(() => []),
      sr.entities.CondoReport.filter({ condo_id: condoId }).catch(() => []),
    ]);
    const condo = (condos || [])[0];
    if (!condo) return Response.json({ error: "condo_not_found" }, { status: 404 });

    const amenidades = [];
    const AM = { has_casa_club: "Casa Club", has_alberca: "Alberca", has_juegos: "Área de Juegos", has_gimnasio: "Gimnasio", has_salon: "Salón", has_vigilancia: "Vigilancia 24h" };
    Object.entries(AM).forEach(([k, v]) => { if (condo[k]) amenidades.push(v); });

    // Avisos activos del condominio (sin PII sensible; el author_name es del admin, público para residentes)
    const avisosOut = (avisos || [])
      .filter(a => a.active !== false)
      .sort((a, b) => String(b.created_date || "").localeCompare(String(a.created_date || "")))
      .slice(0, 20)
      .map(a => ({
        id: a.id,
        title: a.title,
        message: a.message,
        type: a.type || "info",
        created_date: a.created_date,
        author_name: a.author_name || "",
      }));

    // Servicios en curso / programados en el condominio (áreas comunes). SANITIZADOS.
    const ACTIVE = new Set(["aprobado", "en_proceso"]);
    const servicios = (reports || [])
      .filter(r => ACTIVE.has(r.status))
      .sort((a, b) => String(a.scheduled_date || a.created_date || "").localeCompare(String(b.scheduled_date || b.created_date || "")))
      .map(r => ({
        id: r.id,
        area: r.area,
        building: r.building || "",
        unit: r.unit || "",
        issue_title: r.issue_title || "Servicio en área común",
        status: r.status,
        scheduled_date: r.scheduled_date || "",
        is_common_area: r.is_common_area !== false,
        photo: (r.photos && r.photos[0]) || r.image_url || "",
      }));

    // Conteo de los propios reportes del residente
    const mine = (reports || []).filter(r => r.reporter_email === user.email);
    const myActive = mine.filter(r => ["pendiente", "aprobado", "en_proceso"].includes(r.status)).length;
    const myResolved = mine.filter(r => r.status === "resuelto").length;

    return Response.json({
      condo: {
        id: condo.id,
        name: condo.name,
        location: condo.location || "",
        city: condo.city || "",
        amenidades,
      },
      avisos: avisosOut,
      servicios,
      mine: { total: mine.length, activos: myActive, resueltos: myResolved },
    });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});