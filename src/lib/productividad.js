export const LEVELS = [
  { name: "Bronce", min: 0, color: "#B45309", icon: "🥉" },
  { name: "Plata", min: 10, color: "#64748B", icon: "🥈" },
  { name: "Oro", min: 25, color: "#D97706", icon: "🥇" },
  { name: "Platino", min: 50, color: "#0891B2", icon: "💎" },
  { name: "Diamante", min: 100, color: "#7C3AED", icon: "💠" },
];

export function nivelFromPuntos(p) {
  let lvl = LEVELS[0];
  for (const l of LEVELS) if ((p || 0) >= l.min) lvl = l;
  return lvl;
}

export function nivelBackend(p) {
  if (p >= 100) return "Diamante";
  if (p >= 50) return "Platino";
  if (p >= 25) return "Oro";
  if (p >= 10) return "Plata";
  return "Bronce";
}