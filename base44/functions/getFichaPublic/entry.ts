import { createClientFromRequest } from 'npm:@base44/sdk@0.8.41';
import { buildFichaHTML } from '../../shared/fichaInformativaHTML.js';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { token } = body;

    if (!token || typeof token !== 'string' || token.length < 5) {
      return Response.json({ error: 'Token inválido' }, { status: 400 });
    }

    // 1) Buscar el registro FichaEnviada por token
    const fichas = await base44.asServiceRole.entities.FichaEnviada.filter({ token });
    const enviada = Array.isArray(fichas) ? fichas[0] : null;
    if (!enviada) {
      return Response.json({ error: 'Ficha no encontrada' }, { status: 404 });
    }

    // 2) Cargar la FichaInformativa original para regenerar el HTML
    let ficha = null;
    if (enviada.ficha_id) {
      try {
        ficha = await base44.asServiceRole.entities.FichaInformativa.get(enviada.ficha_id);
      } catch (_) {}
    }
    // Fallback: buscar por segmento si la ficha original se borró
    if (!ficha) {
      const bySeg = await base44.asServiceRole.entities.FichaInformativa.filter({ segmento: enviada.segmento });
      ficha = Array.isArray(bySeg) ? bySeg[0] : null;
    }
    if (!ficha) {
      return Response.json({ error: 'Contenido de la ficha no disponible' }, { status: 404 });
    }

    // 3) Cargar planes de membresía y/o paquetes según el segmento
    let paquetes = [];
    const segCheck = enviada.segmento || ficha.segmento;

    // Segmentos que muestran planes de membresía
    const lineaPorSegmento = {
      airbnb_anfitrion: 'Airbnb',
      poliza_mantenimiento: 'Hogar',
    };
    if (lineaPorSegmento[segCheck]) {
      const planes = await base44.asServiceRole.entities.MembresiaPlan.filter(
        { active: true, linea: lineaPorSegmento[segCheck] }, 'order_index', 10
      );
      if (Array.isArray(planes) && planes.length) {
        ficha = { ...ficha, has_planes: true, planes: planes.map(p => ({
          nombre: p.name, precio: p.price,
          periodo: p.periodicity === 'anual' ? '/año' : '/mes',
          caracteristicas: p.benefits || [],
        })) };
      }
    }

    // Segmentos que muestran paquetes cerrados
    if (segCheck === 'airbnb_anfitrion') {
      const pkgs = await base44.asServiceRole.entities.Paquete.filter({ active: true, segmento: 'airbnb' }, 'order_index', 20);
      paquetes = Array.isArray(pkgs) ? pkgs : [];
    } else if (segCheck === 'individual') {
      const [casaNueva, renovacion] = await Promise.all([
        base44.asServiceRole.entities.Paquete.filter({ active: true, segmento: 'casa_nueva' }, 'order_index', 20),
        base44.asServiceRole.entities.Paquete.filter({ active: true, segmento: 'renovacion_gradual' }, 'order_index', 20),
      ]);
      paquetes = [...(Array.isArray(casaNueva) ? casaNueva : []), ...(Array.isArray(renovacion) ? renovacion : [])];
    }

    // 4) Regenerar el HTML con los datos del envío (clientName, folio)
    const { html } = buildFichaHTML(ficha, {
      clientName: enviada.client_name || '',
      folio: enviada.folio || '',
      paquetes,
    });

    return Response.json({
      html,
      client_name: enviada.client_name,
      folio: enviada.folio,
      ficha_titulo: enviada.ficha_titulo,
      segmento: enviada.segmento,
      sent_at: enviada.sent_at,
    });
  } catch (error) {
    return Response.json({ error: error.message || 'Error interno' }, { status: 500 });
  }
}