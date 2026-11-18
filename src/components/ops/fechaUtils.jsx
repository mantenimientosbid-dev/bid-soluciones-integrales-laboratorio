// Formatea una fecha al formato "26 jun 2026" en español, zona horaria America/Mexico_City.
// Si conHora=true, devuelve "26 jun 2026, 14:30".
// Devuelve "—" si el valor está vacío o es inválido.
export function formatearFecha(fecha, conHora = false) {
  if (!fecha) return "—";
  // Si es solo fecha (YYYY-MM-DD sin hora), interpretar como local para evitar desfase UTC
  const d = typeof fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(fecha)
    ? new Date(fecha + "T00:00:00")
    : new Date(fecha);
  if (isNaN(d.getTime())) return "—";

  const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const day = d.toLocaleString("en-US", { day: "numeric", timeZone: "America/Mexico_City" });
  const monthIdx = parseInt(
    d.toLocaleString("en-US", { month: "numeric", timeZone: "America/Mexico_City" })
  ) - 1;
  const year = d.toLocaleString("en-US", { year: "numeric", timeZone: "America/Mexico_City" });

  const base = `${day} ${months[monthIdx]} ${year}`;

  if (conHora) {
    const time = d.toLocaleString("es-MX", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "America/Mexico_City",
    });
    return `${base}, ${time}`;
  }

  return base;
}