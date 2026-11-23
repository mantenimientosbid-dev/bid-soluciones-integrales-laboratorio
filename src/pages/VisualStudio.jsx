import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Layers, ChevronRight, Loader2, AlertTriangle, Sparkles } from "lucide-react";
import { TYPE_LABEL } from "@/lib/visualStudio";
import { useVisualFiles, pickFile } from "@/lib/visualStudioFiles";
import useVisualViewport from "@/hooks/useVisualViewport";
import EnvironmentBadge from "@/components/visualstudio/EnvironmentBadge";

const STATUS_STYLE = {
  captura: { label: "Captura", bg: "#E5E7EB", color: "#374151" },
  edicion: { label: "En edición", bg: "#FEF3C7", color: "#92400E" },
  generada: { label: "Con propuesta", bg: "#DBEAFE", color: "#1E40AF" },
  aprobada: { label: "Aprobada", bg: "#DCFCE7", color: "#166534" },
};

export default function VisualStudio() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const params = new URLSearchParams(window.location.search);
  const projectIdParam = params.get("project_id") || "";

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    title: "", zone_name: "", zone_description: "", location_hint: "",
    project_id: projectIdParam, client_name: "", client_email: "", property_address: "",
  });

  // Alto y desplazamiento reales del área visible mientras el formulario está abierto.
  useVisualViewport(open);

  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ["visual-sessions"],
    queryFn: () => base44.entities.VisualSession.filter({}, "-updated_date", 50),
  });

  const { data: visualProjects = [] } = useQuery({
    queryKey: ["visual-projects"],
    queryFn: () => base44.entities.VisualProject.filter({}, "-updated_date", 50),
  });

  const { data: obras = [] } = useQuery({
    queryKey: ["visual-obras"],
    queryFn: () => base44.entities.OpProject.filter({}, "-created_date", 100),
  });

  useEffect(() => {
    if (!projectIdParam || obras.length === 0) return;
    const obra = obras.find((o) => o.id === projectIdParam);
    if (!obra) return;
    setForm((f) => ({
      ...f,
      project_id: obra.id,
      title: f.title || obra.title || "",
      client_name: f.client_name || obra.client_name || "",
      property_address: f.property_address || obra.address || "",
      location_hint: f.location_hint || obra.city || "",
    }));
  }, [projectIdParam, obras]);

  const projectById = visualProjects.reduce((acc, p) => ({ ...acc, [p.id]: p }), {});

  // Miniaturas con URL firmada: las fotografías son privadas.
  const { map: fileMap } = useVisualFiles(
    sessions.slice(0, 40).map((s) => ({ kind: "source", id: s.active_source_image_id })),
  );

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const createSession = async () => {
    if (!form.title.trim() || !form.zone_name.trim()) {
      setError("El nombre de la propuesta y la zona son obligatorios.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const user = await base44.auth.me().catch(() => null);
      const obra = obras.find((o) => o.id === form.project_id);
      const project = await base44.entities.VisualProject.create({
        title: form.title.trim(),
        project_id: form.project_id || "",
        order_id: obra?.order_id || "",
        client_name: form.client_name || obra?.client_name || "",
        client_email: form.client_email || "",
        property_address: form.property_address || obra?.address || "",
        city: obra?.city || "",
        status: "activo",
        sessions_count: 1,
        created_by_name: user?.full_name || user?.email || "",
      });
      const session = await base44.entities.VisualSession.create({
        visual_project_id: project.id,
        project_id: form.project_id || "",
        client_email: form.client_email || "",
        zone_name: form.zone_name.trim(),
        zone_description: form.zone_description,
        location_hint: form.location_hint,
        status: "captura",
        created_by_name: user?.full_name || user?.email || "",
      });
      queryClient.invalidateQueries({ queryKey: ["visual-sessions"] });
      queryClient.invalidateQueries({ queryKey: ["visual-projects"] });
      setOpen(false);
      navigate(`/visual-studio/sesion?id=${session.id}`);
    } catch (e) {
      setError(e?.message || "No se pudo crear la propuesta visual.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] pb-24">
      <div className="max-w-5xl mx-auto px-4 pt-4">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0" style={{ backgroundColor: "#013144" }}>
              <Layers className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-extrabold text-gray-900 leading-none">BID Visual Studio AI</h1>
              <p className="text-xs md:text-sm text-gray-500 mt-1">Visualiza la intervención antes de contratarla</p>
              <EnvironmentBadge className="mt-1.5" />
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-white text-xs font-bold shrink-0"
            style={{ backgroundColor: "#013144" }}
          >
            <Plus className="w-4 h-4" /> Nueva
          </button>
        </div>

        <div className="flex items-start gap-2 rounded-2xl bg-amber-50 border border-amber-200 p-3 mb-4">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-[11px] leading-snug text-amber-800">
            Visualización conceptual. El resultado final puede variar y está sujeto a validación técnica, materiales, medidas y condiciones de obra.
          </p>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
        ) : sessions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center">
            <Sparkles className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            <p className="font-bold text-gray-800 text-sm">Aún no hay propuestas visuales</p>
            <p className="text-xs text-gray-500 mt-1 mb-4">Toma una foto del inmueble, marca la zona y genera la visualización.</p>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="px-4 py-2.5 rounded-xl text-white text-xs font-bold"
              style={{ backgroundColor: "#013144" }}
            >
              Crear la primera propuesta
            </button>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {sessions.map((s) => {
              const st = STATUS_STYLE[s.status] || STATUS_STYLE.captura;
              const project = projectById[s.visual_project_id];
              const thumb = pickFile(fileMap, "source", s.active_source_image_id, s.active_source_image_url);
              return (
                <Link
                  key={s.id}
                  to={`/visual-studio/sesion?id=${s.id}`}
                  className="bg-white rounded-2xl border border-gray-200 overflow-hidden hover:shadow-lg transition-shadow flex"
                >
                  {thumb ? (
                    <img src={thumb} alt={s.zone_name} className="w-24 h-full object-cover shrink-0" />
                  ) : (
                    <div className="w-24 shrink-0 bg-gray-100 flex items-center justify-center">
                      <Layers className="w-6 h-6 text-gray-300" />
                    </div>
                  )}
                  <div className="p-3 min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-sm text-gray-900 truncate">{s.zone_name}</p>
                      <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold" style={{ backgroundColor: st.bg, color: st.color }}>{st.label}</span>
                    </div>
                    <p className="text-[11px] text-gray-500 truncate">{project?.title || s.zone_description || "Propuesta visual"}</p>
                    <p className="text-[10px] text-gray-400 mt-1">{TYPE_LABEL[s.intervention_type]}</p>
                    <span className="flex items-center gap-0.5 text-[11px] font-bold mt-2" style={{ color: "#013144" }}>
                      Abrir editor <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto bid-sheet-movil">
          <DialogHeader className="bid-sheet-cabecera">
            <DialogTitle>Nueva propuesta visual</DialogTitle>
          </DialogHeader>
          <div className="space-y-2.5 bid-sheet-cuerpo">
            <div>
              <label className="text-[11px] font-bold text-gray-500">Nombre de la propuesta *</label>
              <input value={form.title} onChange={set("title")} placeholder="Ej. Fachada principal" className="w-full h-10 px-3 rounded-xl border border-gray-200 text-base sm:text-sm mt-1" />
            </div>
            <div>
              <label className="text-[11px] font-bold text-gray-500">Proyecto / obra asociada</label>
              <select value={form.project_id} onChange={set("project_id")} className="w-full h-10 px-3 rounded-xl border border-gray-200 text-base sm:text-sm mt-1 bg-white">
                <option value="">Sin proyecto (propuesta independiente)</option>
                {obras.map((o) => <option key={o.id} value={o.id}>{o.title}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-gray-500">Zona del inmueble *</label>
              <input value={form.zone_name} onChange={set("zone_name")} placeholder="Ej. Sala, baño, patio" className="w-full h-10 px-3 rounded-xl border border-gray-200 text-base sm:text-sm mt-1" />
            </div>
            <div>
              <label className="text-[11px] font-bold text-gray-500">Descripción de la zona</label>
              <textarea value={form.zone_description} onChange={set("zone_description")} rows={2} className="w-full p-3 rounded-xl border border-gray-200 text-base sm:text-sm mt-1 resize-none" />
            </div>
            <div>
              <label className="text-[11px] font-bold text-gray-500">Ubicación dentro del inmueble</label>
              <input value={form.location_hint} onChange={set("location_hint")} placeholder="Ej. Planta baja, ala norte" className="w-full h-10 px-3 rounded-xl border border-gray-200 text-base sm:text-sm mt-1" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] font-bold text-gray-500">Cliente</label>
                <input value={form.client_name} onChange={set("client_name")} className="w-full h-10 px-3 rounded-xl border border-gray-200 text-base sm:text-sm mt-1" />
              </div>
              <div>
                <label className="text-[11px] font-bold text-gray-500">Correo del cliente</label>
                <input value={form.client_email} onChange={set("client_email")} className="w-full h-10 px-3 rounded-xl border border-gray-200 text-base sm:text-sm mt-1" />
              </div>
            </div>
            <div>
              <label className="text-[11px] font-bold text-gray-500">Dirección del inmueble</label>
              <input value={form.property_address} onChange={set("property_address")} className="w-full h-10 px-3 rounded-xl border border-gray-200 text-base sm:text-sm mt-1" />
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <button
              type="button"
              onClick={createSession}
              disabled={saving}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-white text-sm font-bold disabled:opacity-60"
              style={{ backgroundColor: "#013144" }}
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />} Crear y abrir editor
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}