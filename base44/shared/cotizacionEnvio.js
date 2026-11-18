// Helper compartido para marcar una cotización como ENVIADA al cliente.
// Flips borrador -> activa y, si nace de un lead, avanza el lead a "cotizados".
// Aditivo: si la cotización ya está activa/aceptada, no hace nada (idempotente).
// Un borrador es interno hasta que se envía; este helper es el único punto que
// "publica" la cotización al mover el lead y cambiar el status.
export async function marcarEnviada(sr, cot) {
  if (!cot) return { enviada: false };
  const updates = {};
  if (cot.status === 'borrador') updates.status = 'activa';

  // Mover el lead a "cotizados" solo si la cotización nace de un lead.
  if (cot.lead_id) {
    try {
      let lead = null;
      try { lead = await sr.entities.PipelineLead.get(cot.lead_id); } catch (_) { lead = null; }
      // Solo avanza si el lead sigue en "leads" (no sobreescribir etapas avanzadas:
      // programados/en_ejecucion/completados). No tocar perdidos.
      if (lead && lead.stage === 'leads') {
        await sr.entities.PipelineLead.update(cot.lead_id, {
          stage: 'cotizados',
          stage_entered_at: new Date().toISOString(),
        });
      }
    } catch (_) { /* no bloquea el envío */ }
  }

  if (Object.keys(updates).length) {
    try { await sr.entities.Cotizacion.update(cot.id, updates); } catch (_) {}
  }
  return { enviada: !!updates.status };
}

// Inverso de marcarEnviada: regresa una cotización a BORRADOR (si se compartió
// por error) y devuelve el lead de "cotizados" a "leads". Solo revierte si la
// cotización está activa (no toca aceptada/expirada/cancelada/reemplazada) y
// solo devuelve el lead si sigue en "cotizados" (no sobreescribe etapas avanzadas).
export async function desmarcarEnviada(sr, cot) {
  if (!cot) return { revertida: false };
  const updates = {};
  if (cot.status === 'activa') updates.status = 'borrador';
  if (cot.lead_id) {
    try {
      let lead = null;
      try { lead = await sr.entities.PipelineLead.get(cot.lead_id); } catch (_) { lead = null; }
      if (lead && lead.stage === 'cotizados') {
        await sr.entities.PipelineLead.update(cot.lead_id, {
          stage: 'leads',
          stage_entered_at: new Date().toISOString(),
        });
      }
    } catch (_) { /* no bloquea */ }
  }
  if (Object.keys(updates).length) {
    try { await sr.entities.Cotizacion.update(cot.id, updates); } catch (_) {}
  }
  return { revertida: !!updates.status };
}