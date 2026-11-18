// Utilidades para OpsResources: rango de días y cálculo de utilización

export function getWeekStart(date = new Date()) {
  const d = new Date(date);
  const day = d.getDay(); // 0 Sun ... 6 Sat
  const diff = day === 0 ? -6 : 1 - day; // Lunes como inicio
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function formatDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

// Devuelve arreglo de objetos Date para cada día del rango [start, start + days-1]
export function getRangeDays(start, days) {
  const arr = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    arr.push(d);
  }
  return arr;
}

// Días laborables (lunes a viernes) dentro del rango
export function getWorkingDays(days) {
  return days.filter(d => d.getDay() !== 0 && d.getDay() !== 6).length;
}

// Cálculo de utilización: (jornadas_completas + 0.5 * medias_jornadas) / días laborables
export function calcUtilization(assignments, workingDays) {
  if (!workingDays) return 0;
  const full = assignments.filter(a => a.shift === "jornada_completa").length;
  const half = assignments.filter(a => a.shift === "media_jornada").length;
  return (full + 0.5 * half) / workingDays;
}

export const STATUS_COLOR = {
  programado:      "#1E6F92",
  en_tiempo:       "#2E9E5B",
  riesgo:          "#FFCC16",
  retraso_menor:   "#F08C00",
  retraso_critico: "#E03131",
  espera_material: "#7048E8",
  finalizado:      "#868E96",
};

export const STATUS_LABEL = {
  programado:      "Programado",
  en_tiempo:       "En tiempo",
  riesgo:          "Riesgo",
  retraso_menor:   "Retraso menor",
  retraso_critico: "Retraso crítico",
  espera_material: "Espera material",
  finalizado:      "Finalizado",
};

export const DOW_ES = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];