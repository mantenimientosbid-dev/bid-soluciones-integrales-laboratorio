import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Layers, Loader2 } from "lucide-react";
import AdminSidebar from "@/components/AdminSidebar";
import { base44 } from "@/api/base44Client";
import SystemList from "@/components/biblioteca/SystemList";
import SystemEditor from "@/components/biblioteca/SystemEditor";

// Administración de la biblioteca constructiva versionada.
// Cada versión publicada es inmutable; los cambios se hacen en un borrador y se
// publican como versión nueva. Las secuencias existentes conservan su versión.
export default function AdminBibliotecaConstructiva() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [conflict, setConflict] = useState(null);

  const isNew = selectedId === "new";

  const { data: listData, isLoading } = useQuery({
    queryKey: ["construction-library"],
    queryFn: async () => {
      const res = await base44.functions.invoke("constructionLibrary", { action: "list" });
      return res?.data ?? res;
    },
  });

  const { data: detail, isLoading: loadingDetail } = useQuery({
    queryKey: ["construction-system", selectedId],
    queryFn: async () => {
      const res = await base44.functions.invoke("constructionLibrary", { action: "detail", system_id: selectedId });
      return res?.data ?? res;
    },
    enabled: !!selectedId && !isNew,
  });

  const call = async (payload, label) => {
    setBusy(label);
    setError("");
    setNotice("");
    setConflict(null);
    try {
      const res = await base44.functions.invoke("constructionLibrary", payload);
      const data = res?.data ?? res;
      if (data?.error) throw new Error(data.detail || data.error);
      return data;
    } catch (e) {
      const failure = e?.response?.data || {};
      setConflict(failure.conflict || null);
      setError(failure.detail || failure.error || e?.message || "No se pudo completar la operación.");
      return null;
    } finally {
      setBusy("");
    }
  };

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ["construction-library"] });
    queryClient.invalidateQueries({ queryKey: ["construction-system"] });
  };

  const handleSave = async (payload) => {
    const data = await call({ action: "save_system", ...payload }, "save");
    if (!data) return;
    setNotice("Borrador guardado. Revisa las dependencias y publica cuando esté listo.");
    refreshAll();
    if (!payload.system_id) setSelectedId(data.system.id);
  };

  const handlePublish = async (systemId) => {
    const data = await call({ action: "publish_system", system_id: systemId }, "publish");
    if (!data) return;
    setNotice(`Versión ${data.system.version} publicada. Las secuencias nuevas usarán esta versión.`);
    refreshAll();
  };

  const handleDuplicate = async (systemId) => {
    const data = await call({ action: "duplicate_system", system_id: systemId }, "duplicate");
    if (!data) return;
    setNotice(`Nueva versión ${data.system.version} creada como borrador.`);
    refreshAll();
    setSelectedId(data.system.id);
  };

  const handleArchive = async (systemId) => {
    const data = await call({ action: "archive_system", system_id: systemId, reason: "Archivado desde la biblioteca" }, "archive");
    if (!data) return;
    setNotice("Sistema archivado. No se borra: deja de ofrecerse en secuencias nuevas.");
    refreshAll();
  };

  const systems = listData?.systems || [];
  const legacy = listData?.legacy || [];
  const canManage = !!listData?.can_manage;

  return (
    <div className="flex min-h-screen" style={{ backgroundColor: "#F4F6F8" }}>
      <AdminSidebar />
      <div className="flex-1 flex flex-col min-w-0 md:ml-[220px] pt-16 md:pt-0">
        <div className="w-full max-w-6xl mx-auto px-3 md:px-5 py-4 space-y-3">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-400">
              <Layers className="w-3.5 h-3.5" /> BID Construction Engine
            </p>
            <h1 className="text-lg font-extrabold text-gray-900 leading-tight">Biblioteca constructiva</h1>
            <p className="text-xs text-gray-500">
              Sistemas versionados, etapas con dependencias y elementos con reglas de visibilidad.
            </p>
          </div>

          <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-2.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-[10px] leading-snug text-amber-800">
              Una versión publicada no se edita. Los proyectos que ya usan una versión siguen con ella: para cambiar algo se duplica y se publica una versión nueva.
            </p>
          </div>

          {notice && (
            <div className="flex items-start gap-2 rounded-xl bg-green-50 border border-green-200 p-2.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
              <p className="text-[10px] leading-snug text-green-800">{notice}</p>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-[11px] text-red-700">{error}</div>
          )}

          {isLoading ? (
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Cargando biblioteca…
            </div>
          ) : (
            <div className="grid lg:grid-cols-[320px_minmax(0,1fr)] gap-3 items-start">
              <SystemList
                systems={systems}
                legacy={legacy}
                selectedId={selectedId}
                canManage={canManage}
                onSelect={(id) => { setSelectedId(id); setNotice(""); setError(""); }}
                onCreate={() => { setSelectedId("new"); setNotice(""); setError(""); }}
              />

              <div>
                {selectedId ? (
                  loadingDetail && !isNew ? (
                    <div className="bg-white rounded-2xl border border-gray-200 p-6 flex items-center gap-2 text-xs text-gray-500">
                      <Loader2 className="w-4 h-4 animate-spin" /> Cargando sistema…
                    </div>
                  ) : (
                    <SystemEditor
                      detail={isNew ? null : detail}
                      isNew={isNew}
                      busy={!!busy}
                      onSave={handleSave}
                      onPublish={handlePublish}
                      onDuplicate={handleDuplicate}
                      onArchive={handleArchive}
                      conflict={conflict}
                      onReload={() => {
                        setConflict(null);
                        setError("");
                        queryClient.invalidateQueries({ queryKey: ["construction-system", selectedId] });
                      }}
                    />
                  )
                ) : (
                  <div className="bg-white rounded-2xl border border-gray-200 p-6 text-center">
                    <Layers className="w-7 h-7 text-gray-300 mx-auto mb-2" />
                    <p className="text-sm font-bold text-gray-700">Elige un sistema o crea uno nuevo</p>
                    <p className="text-xs text-gray-500 mt-1">
                      Aquí se definen las etapas, sus dependencias y los elementos que aparecen, se ocultan o se retiran.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}