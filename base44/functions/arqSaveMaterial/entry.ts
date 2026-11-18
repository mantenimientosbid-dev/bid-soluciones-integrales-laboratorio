import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';

// Crea o actualiza un material (OpMaterial) del proyecto. SOLO admin o arquitecto.
// Reusa la gestión de materiales existente (mismos campos que TabMateriales). Aditivo.
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: "Forbidden" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { project_id, material, id } = body || {};
    if (!project_id) return Response.json({ error: "Falta project_id" }, { status: 400 });
    if (!material || !material.material) return Response.json({ error: "Falta nombre del material" }, { status: 400 });

    const sr = base44.asServiceRole;
    const num = (v) => (v === "" || v == null ? undefined : Number(v));
    const today = new Date().toISOString().slice(0, 10);
    const payload = {
      material: String(material.material).trim(),
      supplier: material.supplier || "",
      quantity: num(material.quantity),
      cost_estimated: num(material.cost_estimated),
      cost_real: num(material.cost_real),
      status: material.status || "por_pedir",
      purchase_date: material.purchase_date || today,
    };

    if (id) {
      const updated = await sr.entities.OpMaterial.update(id, payload);
      return Response.json({ ok: true, material: updated });
    }
    const created = await sr.entities.OpMaterial.create({ ...payload, project_id });
    return Response.json({ ok: true, material: created });
  } catch (error) {
    return Response.json({ error: error.message || "Error" }, { status: 500 });
  }
});