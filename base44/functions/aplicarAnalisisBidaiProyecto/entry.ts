import { createClientFromRequest } from 'npm:@base44/sdk@0.8.39';
import { accessInfo } from '../../shared/obraAccess.js';
import { consolidarProyectoObra } from '../../shared/consolidarProyectoObra.js';
import { materializarPropuestaObra } from '../../shared/materializarPropuestaObra.js';

// Aplica el análisis de BIDAI (o la cotización) al proyecto de obra: consolida
// duplicados en UNO, materializa OpStage + OpMaterial ligados al canonical,
// reconecta análisis huérfanos (BidaiKnowledge/BidaiReporte.project_id). SOLO
// admin o arquitecto. ADITIVO: no borra etapas/materiales/análisis existentes;
// solo elimina OpProjects duplicados VACÍOS (sin datos propios).
Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const acc = await accessInfo(base44);
    if (!acc.canAccess) return Response.json({ error: 'Forbidden' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const { project_id } = body || {};
    if (!project_id) return Response.json({ error: 'Falta project_id' }, { status: 400 });

    const cons = await consolidarProyectoObra(base44, { project_id });
    if (cons?.error) return Response.json({ error: cons.error }, { status: 400 });

    const mat = await materializarPropuestaObra(base44, { project_id: cons.canonical_project_id });

    return Response.json({
      ok: true,
      canonical_project_id: cons.canonical_project_id,
      redirected: cons.redirected,
      duplicates_removed: cons.duplicates,
      moved: cons.moved,
      materializado: mat,
    });
  } catch (error) {
    return Response.json({ error: error.message || 'Error' }, { status: 500 });
  }
});