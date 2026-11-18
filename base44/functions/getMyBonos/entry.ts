import { createClientFromRequest } from 'npm:@base44/sdk@0.8.38';

const todayStr = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Mexico_City' });
function weekRange(d) {
  const date = new Date(d);
  const day = (date.getDay() + 6) % 7;
  const monday = new Date(date); monday.setDate(date.getDate() - day);
  const sunday = new Date(monday); sunday.setDate(monday.getDate() + 6);
  return { start: monday.toISOString().slice(0, 10), end: sunday.toISOString().slice(0, 10) };
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const techs = await base44.asServiceRole.entities.Technician.filter({ email: user.email });
    if (!techs.length) return Response.json({ total: 0, today: 0, week: 0, month: 0, count: 0, items: [] });
    const tech = techs[0];

    const bonos = await base44.asServiceRole.entities.BonoProductividad.filter({ technician_id: tech.id }, '-date', 200);
    const today = todayStr();
    const { start, end } = weekRange(new Date());
    const monthStr = today.slice(0, 7);

    const items = (bonos || []).map(b => ({
      stage_name: b.stage_name, project_title: b.project_title,
      amount: b.amount || 0, date: b.date, points: b.points || 0,
    })).sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const sum = (arr) => arr.reduce((s, b) => s + (b.amount || 0), 0);

    return Response.json({
      total: sum(bonos || []),
      today: sum((bonos || []).filter(b => b.date === today)),
      week: sum((bonos || []).filter(b => b.date >= start && b.date <= end)),
      month: sum((bonos || []).filter(b => (b.date || '').startsWith(monthStr))),
      count: (bonos || []).length,
      items,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});