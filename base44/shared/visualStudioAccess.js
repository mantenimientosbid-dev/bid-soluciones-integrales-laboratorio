// Control de acceso a los archivos de BID Visual Studio AI.
// Los archivos (fotografías originales, máscaras, renders y fotografías de
// seguimiento) viven en almacenamiento privado. Nadie recibe una URL sin pasar
// por aquí: la función visualStudioArchivo valida permisos y solo entonces
// emite una URL firmada de duración limitada.
//
// Reglas (fail-closed: si no se identifica al usuario, no hay acceso):
//  - admin y arquitecto: todo.
//  - autor del registro y dueño del proyecto visual: sus archivos.
//  - cliente: solo su propuesta (client_email del registro o del proyecto).
//  - Bider/técnico: solo obras donde tiene una asignación (OpAssignment).

const ADMIN_EMAIL = "mantenimientosbid@gmail.com";

export async function loadAccessProfile(base44, user) {
  let arqEmail = "";
  try {
    const settings = (await base44.asServiceRole.entities.OpSettings.list().catch(() => []))[0];
    arqEmail = settings?.notify_arquitecto_email
      ? String(settings.notify_arquitecto_email).trim().toLowerCase()
      : "";
  } catch (_) {
    arqEmail = "";
  }
  const email = String(user?.email || "").trim().toLowerCase();
  return {
    email,
    isAdmin: user?.role === "admin" || email === ADMIN_EMAIL,
    isArquitecto: (!!arqEmail && email === arqEmail) || user?.role === "arquitecto",
  };
}

async function technicianIdFor(base44, user, cache) {
  if (cache.technicianId !== undefined) return cache.technicianId;
  let tech = null;
  try {
    const byUser = await base44.asServiceRole.entities.Technician.filter({ user_id: user.id });
    tech = byUser?.[0] || null;
  } catch (_) {
    tech = null;
  }
  if (!tech && user.email) {
    try {
      const byEmail = await base44.asServiceRole.entities.Technician.filter({ email: user.email });
      tech = byEmail?.[0] || null;
    } catch (_) {
      tech = null;
    }
  }
  cache.technicianId = tech?.id || "";
  return cache.technicianId;
}

async function hasAssignment(base44, projectId, technicianId, cache) {
  if (!projectId || !technicianId) return false;
  const key = `${projectId}|${technicianId}`;
  if (!cache.assignments) cache.assignments = {};
  if (cache.assignments[key] !== undefined) return cache.assignments[key];
  let ok = false;
  try {
    const rows = await base44.asServiceRole.entities.OpAssignment.filter({
      project_id: projectId,
      technician_id: technicianId,
    });
    ok = Array.isArray(rows) && rows.length > 0;
  } catch (_) {
    ok = false;
  }
  cache.assignments[key] = ok;
  return ok;
}

// ctx: { created_by_id, client_email, project_id (OpProject), project_client_email, project_created_by_id }
export async function canReadVisual(base44, user, profile, ctx, cache = {}) {
  if (!user || !profile) return false;
  if (profile.isAdmin || profile.isArquitecto) return true;
  if (ctx.created_by_id && ctx.created_by_id === user.id) return true;
  if (ctx.project_created_by_id && ctx.project_created_by_id === user.id) return true;

  const owners = [ctx.client_email, ctx.project_client_email]
    .map((v) => String(v || "").trim().toLowerCase())
    .filter(Boolean);
  if (profile.email && owners.includes(profile.email)) return true;

  const techId = await technicianIdFor(base44, user, cache);
  return hasAssignment(base44, ctx.project_id, techId, cache);
}

export async function signVisualFile(base44, fileUri, expiresIn = 900) {
  if (!fileUri) return "";
  try {
    const res = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({
      file_uri: fileUri,
      expires_in: expiresIn,
    });
    return res?.signed_url || res?.data?.signed_url || "";
  } catch (_) {
    return "";
  }
}