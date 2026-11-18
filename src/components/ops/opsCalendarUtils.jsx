export const STATUS_COLOR = {
  programado:      "#1E6F92",
  en_tiempo:       "#2E9E5B",
  riesgo:          "#FFCC16",
  retraso_menor:   "#F08C00",
  retraso_critico: "#E03131",
  espera_material: "#7048E8",
  finalizado:      "#868E96",
};

export function projectsForDay(projects, dateStr) {
  return projects.filter(p => {
    if (!p.start_date) return false;
    const end = p.end_date || p.start_date;
    return p.start_date <= dateStr && end >= dateStr;
  });
}

export function toDateStr(date) {
  return date.toISOString().slice(0, 10);
}

export function weekStart(date) {
  const d = new Date(date);
  d.setDate(d.getDate() - d.getDay());
  return d;
}