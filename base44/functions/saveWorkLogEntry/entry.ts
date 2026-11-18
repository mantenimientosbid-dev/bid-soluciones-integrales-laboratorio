import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { resolveTechOrder } from '../../shared/techOrderAccess.js';

// El técnico agrega una entrada a la BITÁCORA de un trabajo (texto y/o nota de voz).
// Validación fail-closed: solo si la orden es del técnico (directa o vía OpAssignment).
// NO toca WorkProof ni el flujo de cierre/evidencia: es bitácora de AVANCE, distinta.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user || !user.email) return Response.json({ error: "Autenticación requerida" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { order_id, text, audio_url, category } = body || {};
    if (!order_id) return Response.json({ error: "Falta order_id" }, { status: 400 });
    const hasContent = (text && String(text).trim()) || (audio_url && String(audio_url).trim());
    if (!hasContent) return Response.json({ error: "Agrega texto o una nota de voz" }, { status: 400 });

    const techs = await base44.asServiceRole.entities.Technician.filter({ email: user.email }).catch(() => []);
    if (!techs.length) return Response.json({ error: "No tienes perfil de técnico" }, { status: 403 });
    const tech = techs[0];

    const access = await resolveTechOrder(base44, tech, order_id);
    if (!access.allowed) return Response.json({ error: access.reason || "No tienes asignado este trabajo" }, { status: 403 });

    const validCats = ["trabajo", "material", "complicacion", "solucion", "extra"];
    const cat = validCats.includes(category) ? category : "trabajo";

    const entry = await base44.asServiceRole.entities.WorkLogEntry.create({
      order_id,
      project_id: access.projectId || "",
      technician_id: tech.id,
      technician_name: tech.name || "",
      text: String(text || "").trim(),
      audio_url: audio_url || "",
      category: cat,
    });

    return Response.json({ ok: true, entry });
  } catch (error) {
    return Response.json({ error: error.message || "Error al guardar la bitácora" }, { status: 500 });
  }
});