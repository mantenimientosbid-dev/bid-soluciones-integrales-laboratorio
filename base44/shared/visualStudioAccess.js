// Autorización de BID Visual Studio AI — módulo único usado por todas las
// operaciones del módulo (archivos, generación, cotización, retención).
//
// Principios:
//  - La autorización se calcula desde relaciones confiables del backend, no
//    desde campos que el solicitante pueda enviar en la petición.
//  - Un registro con eliminación lógica (is_deleted) ya no entrega archivos ni
//    permite operar, para nadie (ni el admin): así se revoca el acceso de
//    inmediato sin borrar el archivo físico.
//  - admin: todo.
//  - arquitecto: solo proyectos cuyo responsable es él; si el proyecto no tiene
//    responsable asignado, aplica el arquitecto configurado en OpSettings.
//  - dueño del proyecto visual: lectura y escritura.
//  - cliente: solo lectura de SU proyecto (correo registrado por el staff).
//  - Bider: solo lectura de obras donde tiene asignación vigente.
//  - El autor de un registro no obtiene acceso por sí mismo: su acceso depende
//    de la relación con el proyecto, que el admin puede revocar.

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

export async function loadOpProject(base44, projectId, cache) {
  if (!projectId) return null;
  if (!cache.projects) cache.projects = {};
  if (cache.projects[projectId] !== undefined) return cache.projects[projectId];
  let project = null;
  try {
    project = await base44.asServiceRole.entities.OpProject.get(projectId);
  } catch (_) {
    project = null;
  }
  cache.projects[projectId] = project;
  return project;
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

// ctx: {
//   is_deleted,                    estado del propio registro
//   project_is_deleted,            estado del proyecto visual
//   project_created_by_id,         dueño del proyecto visual
//   client_email,                  correo del cliente registrado en el proyecto
//   project_id,                    ID del OpProject (obra) asociado
//   responsible_email,             responsable de obra del OpProject
// }
export async function canAccessVisual(base44, user, profile, ctx = {}, opts = {}) {
  const cache = opts.cache || {};
  if (!user || !profile) return false;
  if (ctx.is_deleted || ctx.project_is_deleted) return false;
  if (profile.isAdmin) return true;

  if (profile.isArquitecto) {
    const responsible = String(ctx.responsible_email || "").trim().toLowerCase();
    return !responsible || responsible === profile.email;
  }

  if (ctx.project_created_by_id && ctx.project_created_by_id === user.id) return true;

  // Escritura: solo personal interno con relación al proyecto.
  if (opts.write) return false;

  const clientEmail = String(ctx.client_email || "").trim().toLowerCase();
  if (clientEmail && profile.email && clientEmail === profile.email) return true;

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

// Enmascara enlaces y tokens antes de guardar o devolver un mensaje de error.
export function sanitizeMessage(message, max = 600) {
  return String(message || "")
    .replace(/https?:\/\/\S+/g, "[enlace omitido]")
    .replace(/token=[^\s&"']+/gi, "token=[omitido]")
    .slice(0, max);
}

// Resuelve sesión → proyecto visual → obra y aplica las mismas reglas de acceso
// del módulo. Devuelve { session, project, obra } o { error, status }.
// Se usa desde las funciones nuevas (escena maestra) sin duplicar la lógica.
export async function resolveVisualTarget(base44, user, sessionId, opts = {}) {
  const sr = base44.asServiceRole;
  const session = sessionId
    ? await sr.entities.VisualSession.get(sessionId).catch((e) => (e.status === 404 ? null : Promise.reject(e)))
    : null;
  if (!session) return { error: "Sesión visual no encontrada", status: 404 };

  const project = session.visual_project_id
    ? await sr.entities.VisualProject.get(session.visual_project_id).catch(() => null)
    : null;
  const obra = project?.project_id
    ? await sr.entities.OpProject.get(project.project_id).catch(() => null)
    : null;

  const profile = await loadAccessProfile(base44, user);
  const allowed = await canAccessVisual(base44, user, profile, {
    is_deleted: !!session.is_deleted,
    project_is_deleted: !!project?.is_deleted,
    project_created_by_id: project?.created_by_id || "",
    client_email: project?.client_email || "",
    project_id: project?.project_id || "",
    responsible_email: obra?.responsible_email || "",
  }, { write: !!opts.write });

  if (!allowed) return { error: "Forbidden", status: 403 };
  return { session, project, obra };
}