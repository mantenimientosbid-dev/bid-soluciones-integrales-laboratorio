// Alcance del rol ARQUITECTO / RESPONSABLE DE OBRA.
// Aditivo: el admin mantiene acceso completo; esto solo acota al arquitecto.
// El arquitecto ve SOLO: su dashboard, Pipeline, Trabajos por asignar y todo
// lo de Operaciones. El resto de rutas admin/BID OS se bloquean tambien por URL.
export const ARQ_ALLOWED_PATHS = [
  "/arquitecto",
  "/arquitecto/proyecto",
  "/arquitecto/finanzas",
  "/admin/pipeline",
  "/admin/trabajos-por-asignar",
  "/OpsCalendar",
  "/OpsResources",
  "/OpsCriticalPath",
  "/OpsMaterials",
  "/OpsProjectDetail",
  "/materiales/inteligencia",
  "/aprendizaje-bidai",
  "/admin/techmap",
  "/admin/notifications",
  "/OpsAudit",
  "/admin/tiempos",
  "/visual-studio",
];

export function isArqPathAllowed(pathname) {
  if (!pathname) return false;
  return ARQ_ALLOWED_PATHS.some(p => pathname === p || pathname.startsWith(p + "/"));
}