import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { FileText, Receipt, Calendar, Download, MessageCircle, Plus, Loader2, ClipboardList, TrendingUp, FileCheck2, CheckCircle2, Send, FileSearch, BookOpen, ListChecks, Briefcase, PenLine, RefreshCw } from "lucide-react";
import ReciboFormModal from "./ReciboFormModal";
import ReporteAvanceModal from "./ReporteAvanceModal";
import SolicitudExtraModal from "./SolicitudExtraModal";
import BitacoraModal from "./BitacoraModal";
import ChecklistModal from "./ChecklistModal";
import AdministracionModal from "./AdministracionModal";
import CronogramaEditorModal from "./CronogramaEditorModal";
import { appUrl } from "@/lib/compartirWhatsApp";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

// Pestaña "Documentos" del proyecto (admin/arquitecto): genera recibo y cronograma
// con el Design System de BID, lista los ya generados y permite descargar PDF / WhatsApp.
export default function TabDocumentos({ projectId, project }) {
  const qc = useQueryClient();
  const [reciboOpen, setReciboOpen] = useState(false);
  const [genCrg, setGenCrg] = useState(false);
  const [genOT, setGenOT] = useState(false);
  const [repAvOpen, setRepAvOpen] = useState(false);
  const [solExtraOpen, setSolExtraOpen] = useState(false);
  const [genConf, setGenConf] = useState(false);
  const [genPS, setGenPS] = useState(false);
  const [genRT, setGenRT] = useState(false);
  const [bitacoraOpen, setBitacoraOpen] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [cronogramaEditId, setCronogramaEditId] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ["docs-proyecto", projectId],
    queryFn: async () => {
      const r = await base44.functions.invoke("getDocumentosProyecto", { project_id: projectId });
      return r?.data ?? r;
    },
    enabled: !!projectId,
  });

  // Confirmaciones de servicio (entidad separada): se fetchan por project_id u order_id
  const { data: confData } = useQuery({
    queryKey: ["confirmaciones", projectId],
    queryFn: async () => {
      const queries = [{ project_id: projectId }];
      if (project?.order_id) queries.push({ order_id: project.order_id });
      const results = await Promise.all(
        queries.map(f => base44.entities.ConfirmacionServicio.filter(f).catch(() => []))
      );
      const all = [...(results[0] || []), ...(results[1] || [])];
      const seen = new Set();
      return all.filter(c => !seen.has(c.id) && seen.add(c.id));
    },
    enabled: !!projectId,
  });

  // Mensajes post-servicio (entidad separada): se fetchan por project_id u order_id
  const { data: psData } = useQuery({
    queryKey: ["mensajes-post", projectId],
    queryFn: async () => {
      const queries = [{ project_id: projectId }];
      if (project?.order_id) queries.push({ order_id: project.order_id });
      const results = await Promise.all(
        queries.map(f => base44.entities.MensajePostServicio.filter(f).catch(() => []))
      );
      const all = [...(results[0] || []), ...(results[1] || [])];
      const seen = new Set();
      return all.filter(p => !seen.has(p.id) && seen.add(p.id));
    },
    enabled: !!projectId,
  });

  function refresh() {
    qc.invalidateQueries({ queryKey: ["docs-proyecto", projectId] });
    qc.invalidateQueries({ queryKey: ["confirmaciones", projectId] });
    qc.invalidateQueries({ queryKey: ["mensajes-post", projectId] });
  }

  async function reemplazarCronograma(docId) {
    if (!confirm("¿Generar una nueva versión del cronograma? La versión actual quedará como reemplazada y deberás firmarla de nuevo.")) return;
    try {
      const r = await base44.functions.invoke("reemplazarCronograma", { document_id: docId });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      refresh();
      setCronogramaEditId(d.document_id);
    } catch (e) {
      alert("No se pudo generar la nueva versión: " + (e?.message || e));
    }
  }

  async function generarCronograma() {
    setGenCrg(true);
    try {
      const r = await base44.functions.invoke("generarCronograma", { project_id: projectId });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      refresh();
      abrirPDF(d.html, d.file_name);
    } catch (e) {
      alert("No se pudo generar el cronograma: " + (e?.message || e));
    } finally { setGenCrg(false); }
  }

  async function generarOrdenTrabajo() {
    setGenOT(true);
    try {
      const r = await base44.functions.invoke("generarOrdenTrabajo", { project_id: projectId });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      refresh();
      abrirPDF(d.html, d.file_name);
    } catch (e) {
      alert("No se pudo generar la orden de trabajo: " + (e?.message || e));
    } finally { setGenOT(false); }
  }

  async function generarConfirmacion() {
    setGenConf(true);
    try {
      const r = await base44.functions.invoke("generarConfirmacionServicio", {
        project_id: projectId,
        order_id: project?.order_id || "",
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      refresh();
      abrirPDF(d.html, d.file_name);
    } catch (e) {
      alert("No se pudo generar la confirmación: " + (e?.message || e));
    } finally { setGenConf(false); }
  }

  async function generarReporteTecnico() {
    setGenRT(true);
    try {
      const r = await base44.functions.invoke("generarReporteTecnico", {
        project_id: projectId,
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      refresh();
      abrirPDF(d.html, d.file_name);
    } catch (e) {
      alert("No se pudo generar el reporte técnico: " + (e?.message || e));
    } finally { setGenRT(false); }
  }

  async function generarMensajePost() {
    setGenPS(true);
    try {
      const r = await base44.functions.invoke("generarMensajePostServicio", {
        project_id: projectId,
        order_id: project?.order_id || "",
      });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      refresh();
      abrirPDF(d.html, d.file_name);
    } catch (e) {
      alert("No se pudo generar el mensaje post-servicio: " + (e?.message || e));
    } finally { setGenPS(false); }
  }

  function abrirPDF(html, fileName) {
    const w = window.open("", "_blank");
    if (!w) { alert("Permite pop-ups para descargar"); return; }
    const fname = (fileName || "documento").replace(/\.pdf$/i, "");
    w.document.open();
    w.document.write(html + `<script>window.onload=function(){document.title=${JSON.stringify(fname)};setTimeout(function(){try{window.print()}catch(e){}},400)}<\/script>`);
    w.document.close();
  }

  async function descargarDoc(doc) {
    try {
      const fn = doc.isConfirmacion ? "getConfirmacionPublic" : doc.isPS ? "getMensajePostServicioPublic" : doc.doc_type === "cronograma" ? "getCronogramaPublic" : "getDocumentoPublic";
      const r = await base44.functions.invoke(fn, { token: doc.token });
      const d = r?.data ?? r;
      if (d?.error) throw new Error(d.error);
      abrirPDF(d.html, doc.file_name);
    } catch (e) {
      alert("No se pudo cargar el documento: " + (e?.message || e));
    }
  }

  function whatsappLink(token, folio, clientName, isConfirmacion, isPS, isCRG) {
    const phone = (project?.client_phone || "").replace(/\D/g, "");
    const path = isConfirmacion ? "/confirmacion-servicio" : isPS ? "/mensaje-post-servicio" : isCRG ? "/cronograma" : "/documento";
    const link = appUrl(`${path}?token=${token}`);
    const msg = encodeURIComponent(`Hola ${clientName || ""} 👋, aquí está tu documento ${folio}. ${link} — Equipo BID`);
    return `https://wa.me/52${phone}?text=${msg}`;
  }

  const docs = [
    ...(data?.documents || []),
    ...(confData || []).map(c => ({ ...c, doc_type: "confirmacion_servicio", isConfirmacion: true })),
    ...(psData || []).map(p => ({ ...p, doc_type: "mensaje_post_servicio", isPS: true })),
  ].sort((a, b) => new Date(b.created_date || 0) - new Date(a.created_date || 0));

  return (
    <div className="pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h2 className="font-bold text-sm text-gray-500 uppercase tracking-wide">
          {docs.length} documento(s)
        </h2>
        <div className="flex gap-2">
          <button onClick={() => setReciboOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-colors"
            style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
            <Plus className="w-4 h-4" /> Recibo de pago
          </button>
          <button onClick={generarCronograma} disabled={genCrg}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50"
            style={{ backgroundColor: BID_GOLD, color: BID_NAVY }}>
            {genCrg ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />} Cronograma
          </button>
          <button onClick={generarOrdenTrabajo} disabled={genOT}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 border-2"
            style={{ borderColor: BID_NAVY, color: BID_NAVY }}>
            {genOT ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardList className="w-4 h-4" />} Orden de trabajo
          </button>
          <button onClick={() => setRepAvOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-colors"
            style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
            <TrendingUp className="w-4 h-4" /> Reporte de avance
          </button>
          <button onClick={() => setSolExtraOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-colors border-2"
            style={{ borderColor: BID_GOLD, color: BID_NAVY }}>
            <FileCheck2 className="w-4 h-4" /> Solicitar trabajo extra
          </button>
          <button onClick={generarConfirmacion} disabled={genConf}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50"
            style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}>
            {genConf ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Confirmación
          </button>
          <button onClick={generarMensajePost} disabled={genPS}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 border-2"
            style={{ borderColor: BID_NAVY, color: BID_NAVY }}>
            {genPS ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Post-servicio
          </button>
          <button onClick={generarReporteTecnico} disabled={genRT}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 border-2"
            style={{ borderColor: BID_NAVY, color: BID_NAVY }}>
            {genRT ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSearch className="w-4 h-4" />} Reporte técnico
          </button>
          <button onClick={() => setBitacoraOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-colors border-2"
            style={{ borderColor: BID_GOLD, color: BID_NAVY, backgroundColor: "#FFF6D6" }}>
            <BookOpen className="w-4 h-4" /> Bitácora
          </button>
          <button onClick={() => setChecklistOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-colors border-2"
            style={{ borderColor: BID_NAVY, color: BID_NAVY, backgroundColor: "#E3F0F7" }}>
            <ListChecks className="w-4 h-4" /> Checklist
          </button>
          <button onClick={() => setAdminOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold transition-colors border-2"
            style={{ borderColor: "#C0392B", color: "#C0392B", backgroundColor: "#F9E4E1" }}>
            <Briefcase className="w-4 h-4" /> Administración
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-gray-400" /></div>
      ) : docs.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-8 text-center text-gray-400">
          <FileText className="w-8 h-8 mx-auto mb-2 opacity-40" />
          Aún no hay documentos. Genera un recibo o un cronograma.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {docs.map((d) => {
            const isRecibo = d.doc_type === "recibo";
            const isOT = d.doc_type === "orden_trabajo";
            const isRA = d.doc_type === "reporte_avance";
            const isCS = d.doc_type === "confirmacion_servicio";
            const isPS = d.doc_type === "mensaje_post_servicio";
            const isRT = d.doc_type === "reporte_tecnico";
            const isBIT = d.doc_type === "bitacora";
            const isCHK = d.doc_type === "checklist";
            const isAP = d.doc_type === "administracion";
            const isCRG = d.doc_type === "cronograma";
            const Icon = isRecibo ? Receipt : isOT ? ClipboardList : isRA ? TrendingUp : isCS ? CheckCircle2 : isPS ? Send : isRT ? FileSearch : isBIT ? BookOpen : isCHK ? ListChecks : isAP ? Briefcase : Calendar;
            return (
              <div key={d.id} className="bg-white rounded-xl border border-gray-100 px-4 py-3 flex flex-wrap items-center gap-3 shadow-sm">
                <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: isRA ? "#E3F0F7" : isRecibo ? "#FFF6D6" : isOT ? "#E4F5EE" : isCS ? "#E4F5EE" : "#E3F0F7" }}>
                  <Icon className="w-4 h-4" style={{ color: isRecibo ? "#946800" : BID_NAVY }} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-sm" style={{ color: BID_NAVY }}>{d.folio}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase"
                      style={{ backgroundColor: "#F4F6F8", color: "#6A7B83" }}>
                      {d.doc_type}
                    </span>
                    {isRecibo && d.status && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold"
                        style={{ backgroundColor: d.status === "pagado" ? "#E4F5EE" : "#FBEFD1", color: d.status === "pagado" ? "#1F9D6B" : "#C98A00" }}>
                        {d.status}
                      </span>
                    )}
                    {isCRG && d.cronograma_status && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold"
                        style={{
                          backgroundColor: d.cronograma_status === "vigente" ? "#E4F5EE" : d.cronograma_status === "firmado_bid" ? "#E3F0F7" : d.cronograma_status === "reemplazado" ? "#EEF2F4" : "#FFF6D6",
                          color: d.cronograma_status === "vigente" ? "#1F9D6B" : d.cronograma_status === "firmado_bid" ? "#0284C7" : d.cronograma_status === "reemplazado" ? "#6A7B83" : "#C98A00"
                        }}>
                        {d.cronograma_status === "vigente" ? "Vigente" : d.cronograma_status === "firmado_bid" ? "Firmado BID" : d.cronograma_status === "reemplazado" ? "Reemplazado" : "Borrador"}
                      </span>
                    )}
                    {isCRG && d.cronograma_version > 1 && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold" style={{ backgroundColor: "#F4F6F8", color: "#6A7B83" }}>v{d.cronograma_version}</span>
                    )}
                  </div>
                  <div className="text-xs text-gray-400 mt-0.5">
                    {d.client_name || "—"}{isRecibo && d.total ? ` · $${Number(d.total).toLocaleString("es-MX")}` : ""}
                    {isOT && d.technician_name ? ` · ${d.technician_name}` : ""}
                    {isRA && d.avance_fisico_pct != null ? ` · ${d.avance_fisico_pct}% avance` : ""}
                    {isCS && d.service_date ? ` · ${d.service_date}${d.service_time ? " " + d.service_time : ""}` : ""}
                    {isCS && d.reschedule_count > 0 ? ` · reagendada (${d.reschedule_count}x)` : ""}
                    {isPS && d.service_date ? ` · ${d.service_date}` : ""}
                    {isPS && d.status ? ` · ${d.status}` : ""}
                    {isRT && d.inspector_name ? ` · ${d.inspector_name}` : ""}
                    {isRT && d.hallazgos_snapshot ? ` · ${d.hallazgos_snapshot.length} hallazgo(s)` : ""}
                    {isBIT && d.entries_count != null ? ` · ${d.entries_count} entrada(s)` : ""}
                    {isBIT && d.periodo_start ? ` · ${d.periodo_start}${d.periodo_end ? " al " + d.periodo_end : ""}` : ""}
                    {isCHK && d.checklist_mode ? ` · ${d.checklist_mode === "blank" ? "en blanco" : "llenado"}` : ""}
                    {isCHK && d.items_count != null ? ` · ${d.items_count} punto(s)` : ""}
                    {isCHK && d.checklist_mode === "filled" && d.checklist_progress_pct != null ? ` · ${d.checklist_progress_pct}%` : ""}
                    {isAP && d.admin_salud ? ` · ${d.admin_salud === "ok" ? "en tiempo" : d.admin_salud === "warn" ? "con retraso" : "crítico"}` : ""}
                    {isAP && d.admin_utilidad != null ? ` · utilidad $${Number(d.admin_utilidad).toLocaleString("es-MX")}` : ""}
                    {isAP && d.admin_margen_pct != null ? ` · ${d.admin_margen_pct}% margen` : ""}
                    {d.generated_by_name ? ` · ${d.generated_by_name}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {isCRG && (d.cronograma_status === "borrador" || d.cronograma_status === "firmado_bid") && (
                    <button onClick={() => setCronogramaEditId(d.id)} title="Editar y firmar"
                      className="p-2 rounded-lg hover:bg-blue-50 transition-colors" style={{ color: BID_NAVY }}>
                      <PenLine className="w-4 h-4" />
                    </button>
                  )}
                  {isCRG && d.cronograma_status === "vigente" && (
                    <button onClick={() => reemplazarCronograma(d.id)} title="Generar nueva versión"
                      className="p-2 rounded-lg hover:bg-amber-50 transition-colors" style={{ color: "#C98A00" }}>
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  )}
                  <button onClick={() => descargarDoc(d)} title="Descargar PDF"
                    className="p-2 rounded-lg hover:bg-gray-100 transition-colors" style={{ color: BID_NAVY }}>
                    <Download className="w-4 h-4" />
                  </button>
                  {!isAP && (
                    <a href={whatsappLink(d.token, d.folio, d.client_name, d.isConfirmacion, d.isPS, isCRG)} target="_blank" rel="noreferrer"
                      title="Compartir por WhatsApp"
                      className="p-2 rounded-lg hover:bg-green-50 transition-colors text-green-600">
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {reciboOpen && (
        <ReciboFormModal projectId={projectId} project={project}
          onClose={() => setReciboOpen(false)} onDone={refresh} onPdf={abrirPDF} />
      )}
      {repAvOpen && (
        <ReporteAvanceModal projectId={projectId} project={project}
          onClose={() => setRepAvOpen(false)} onDone={refresh} onPdf={abrirPDF} />
      )}
      {solExtraOpen && (
        <SolicitudExtraModal projectId={projectId} project={project}
          onClose={() => setSolExtraOpen(false)} onDone={refresh} onPdf={abrirPDF} />
      )}
      {bitacoraOpen && (
        <BitacoraModal projectId={projectId} project={project}
          onClose={() => setBitacoraOpen(false)} onDone={refresh} onPdf={abrirPDF} />
      )}
      {checklistOpen && (
        <ChecklistModal projectId={projectId} project={project}
          onClose={() => setChecklistOpen(false)} onDone={refresh} onPdf={abrirPDF} />
      )}
      {adminOpen && (
        <AdministracionModal projectId={projectId} project={project}
          onClose={() => setAdminOpen(false)} onDone={refresh} onPdf={abrirPDF} />
      )}
      {cronogramaEditId && (
        <CronogramaEditorModal
          documentId={cronogramaEditId}
          onClose={() => setCronogramaEditId(null)}
          onDone={refresh}
        />
      )}
    </div>
  );
}