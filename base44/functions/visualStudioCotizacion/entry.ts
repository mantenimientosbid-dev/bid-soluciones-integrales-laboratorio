import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { loadAccessProfile, canAccessVisual } from '../../shared/visualStudioAccess.js';

// BID Visual Studio AI → Cotizaciones BID.
// Convierte una propuesta visual aprobada en un borrador de cotización con la
// fotografía original y el render aprobado adjuntos. NO calcula cantidades de
// obra, costos definitivos ni estimaciones estructurales a partir de la imagen:
// las medidas no declaradas quedan marcadas como pendientes de levantamiento.

const TYPE_LABEL = {
  construccion: 'Construcción / ampliación',
  demolicion: 'Demolición / eliminación',
  remodelacion: 'Remodelación y acabados',
  reparacion: 'Reparación y mantenimiento',
};

function folioFor() {
  const d = new Date();
  const ym = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, '0')}`;
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `VIS-${ym}-${rand}`;
}

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { variant_id, notes } = body;
    if (!variant_id) return Response.json({ error: 'variant_id es obligatorio' }, { status: 400 });

    const sr = base44.asServiceRole;
    const variant = await sr.entities.VisualVariant.get(variant_id)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));
    if (!variant) return Response.json({ error: 'Propuesta visual no encontrada' }, { status: 404 });

    const session = variant.visual_session_id
      ? await sr.entities.VisualSession.get(variant.visual_session_id).catch(() => null)
      : null;
    const project = variant.visual_project_id
      ? await sr.entities.VisualProject.get(variant.visual_project_id).catch(() => null)
      : null;
    const obra = project?.project_id
      ? await sr.entities.OpProject.get(project.project_id).catch(() => null)
      : null;

    // Vincular una propuesta con una cotización es una operación de escritura:
    // solo personal interno con relación al proyecto (no el cliente ni el Bider).
    const profile = await loadAccessProfile(base44, user);
    const allowed = await canAccessVisual(base44, user, profile, {
      is_deleted: !!variant.is_deleted,
      project_is_deleted: !!project?.is_deleted,
      project_created_by_id: project?.created_by_id || '',
      client_email: project?.client_email || '',
      project_id: project?.project_id || '',
      responsible_email: obra?.responsible_email || '',
    }, { write: true });
    if (!allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });

    const materials = (variant.materials || []).filter((m) => m && m.name);
    const meas = variant.measurements || {};
    const declared = [
      meas.width_m ? `ancho ${meas.width_m} m` : null,
      meas.height_m ? `alto ${meas.height_m} m` : null,
      meas.depth_m ? `profundidad ${meas.depth_m} m` : null,
    ].filter(Boolean);

    const pending = declared.length
      ? ['Verificación de medidas en sitio antes de cerrar el alcance.']
      : ['Levantamiento técnico de medidas pendiente (no se declararon medidas en la propuesta visual).'];

    const bullets = [
      `Propuesta visual aprobada: ${variant.variant_label}`,
      variant.instructions ? `Alcance solicitado: ${variant.instructions}` : null,
      materials.length ? `Materiales sugeridos: ${materials.map((m) => `${m.name}${m.color_hex ? ` (${m.color_hex})` : ''}`).join(', ')}` : null,
      declared.length ? `Medidas declaradas por el cliente: ${declared.join(', ')}` : null,
      ...pending,
      'Visualización conceptual: sujeta a validación técnica, materiales, medidas y condiciones de obra.',
    ].filter(Boolean);

    const description = [
      `Propuesta visual de ${TYPE_LABEL[variant.intervention_type] || 'intervención'} en ${session?.zone_name || 'el inmueble'}.`,
      variant.instructions || '',
      project?.property_address ? `Ubicación: ${project.property_address}` : '',
      'Alcance y precio sujetos a levantamiento técnico en sitio.',
    ].filter(Boolean).join(' ');

    const cotizacion = await sr.entities.Cotizacion.create({
      folio: folioFor(),
      client_name: project?.client_name || user.full_name || '',
      client_email: project?.client_email || variant.client_email || user.email,
      service_type: 'otro',
      service_label: TYPE_LABEL[variant.intervention_type] || 'Propuesta visual',
      description,
      quote_date: new Date().toISOString().slice(0, 10),
      status: 'borrador',
      format_type: 'propuesta',
      subtotal: 0,
      include_iva: false,
      iva: 0,
      total: 0,
      photos: [variant.source_image_url, variant.image_url].filter(Boolean),
      extra_notes: notes || '',
      stages: [{
        title: 'Trabajos propuestos a partir de la visualización',
        description: 'Alcance preliminar generado desde BID Visual Studio AI.',
        bullets,
      }],
      token: crypto.randomUUID(),
    });

    await sr.entities.VisualVariant.update(variant.id, { cotizacion_id: cotizacion.id });

    return Response.json({
      cotizacion_id: cotizacion.id,
      folio: cotizacion.folio,
      token: cotizacion.token,
      url: `/cotizacion?token=${cotizacion.token}`,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}