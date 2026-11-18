// Acceso a la bandeja de asignación de obras: admin o arquitecto/responsable de obra.
// El arquitecto se configura por email en OpSettings.notify_arquitecto_email.
// Fail-closed: si no se identifica al usuario, no hay acceso.

const ADMIN_EMAIL = "mantenimientosbid@gmail.com";

export async function accessInfo(base44) {
  let user = null;
  try { user = await base44.auth.me(); } catch (_) { user = null; }
  if (!user) return { canAccess: false, role: "none", name: "", userId: "", arqEmail: "" };

  let arqEmail = "";
  try {
    const settings = (await base44.asServiceRole.entities.OpSettings.list().catch(() => []))[0];
    arqEmail = settings?.notify_arquitecto_email ? String(settings.notify_arquitecto_email).trim().toLowerCase() : "";
  } catch (_) {}

  const email = String(user.email || "").trim().toLowerCase();
  const isAdmin = user.role === "admin" || email === ADMIN_EMAIL;
  const isArq = (!!arqEmail && email === arqEmail) || user.role === "arquitecto";

  // Auto-promoción a rol 'arquitecto' si fue configurado por email en OpSettings
  // y aún tiene rol 'user', para que el RLS de Operaciones le permita ver los
  // mismos datos que el admin (recursos, calendario, ruta crítica, materiales, etc.).
  if (!isAdmin && isArq && user.role === "user") {
    try {
      await base44.asServiceRole.entities.User.update(user.id, { role: "arquitecto" });
      user = { ...user, role: "arquitecto" };
    } catch (_) {}
  }

  if (isAdmin) return { canAccess: true, role: "admin", name: user.full_name || user.email, userId: user.id, arqEmail };
  if (isArq) return { canAccess: true, role: "arquitecto", name: user.full_name || user.email, userId: user.id, arqEmail };
  return { canAccess: false, role: "none", name: user.full_name || "", userId: user.id, arqEmail };
}