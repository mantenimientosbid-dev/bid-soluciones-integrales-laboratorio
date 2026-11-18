// Helpers para cálculo de fechas del cronograma de ejecución.
// Salta domingos si skipSundays=true (configurable en OpSettings.cronograma_skip_sundays).
// Las etapas son secuenciales: cada una inicia al día siguiente de la anterior.

// Calcula start_date y end_date de una etapa que toma durationDays días
// partiendo de startDateStr. Si skipSundays, los domingos no cuentan como días
// de trabajo (se saltan).
export function calcStageDates(startDateStr, durationDays, skipSundays) {
  const start = new Date(startDateStr + "T00:00:00");
  const end = new Date(start);
  let workingDays = 1;
  const dur = Math.max(1, Number(durationDays) || 1);
  while (workingDays < dur) {
    end.setDate(end.getDate() + 1);
    if (!skipSundays || end.getDay() !== 0) {
      workingDays++;
    }
  }
  return {
    start_date: start.toISOString().slice(0, 10),
    end_date: end.toISOString().slice(0, 10),
  };
}

// Devuelve la fecha del día siguiente a dateStr (en formato YYYY-MM-DD).
export function nextDay(dateStr) {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

// Suma N días calendario a una fecha (formato YYYY-MM-DD).
export function addDays(dateStr, days) {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// Toma un array de etapas (con duration_days) y una fecha de inicio, y calcula
// las fechas start_date/end_date de cada una en secuencia, saltando domingos
// si skipSundays=true. Devuelve el array con las fechas calculadas.
export function calcCronogramaStages(stages, startDateStr, skipSundays) {
  let currentDate = startDateStr;
  // Saltar domingo en la fecha de inicio inicial
  if (skipSundays) {
    while (new Date(currentDate + "T00:00:00").getDay() === 0) {
      currentDate = nextDay(currentDate);
    }
  }
  return (stages || []).map((s) => {
    const duration = Number(s.duration_days) || 1;
    const { start_date, end_date } = calcStageDates(currentDate, duration, skipSundays);
    currentDate = nextDay(end_date);
    // Saltar domingo para el inicio de la siguiente etapa
    if (skipSundays) {
      while (new Date(currentDate + "T00:00:00").getDay() === 0) {
        currentDate = nextDay(currentDate);
      }
    }
    return {
      name: s.name || s.title || "Etapa",
      start_date,
      end_date,
      status: "pending",
      progress: 0,
      notes: s.notes || s.description || "",
    };
  });
}