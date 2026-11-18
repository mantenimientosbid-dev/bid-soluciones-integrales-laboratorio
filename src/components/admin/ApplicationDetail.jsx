import React, { useState } from "react";
import { base44 } from "@/api/base44Client";
import {
  X, Phone, Mail, MessageCircle, MapPin, Clock, FileText,
  Download, ExternalLink, CheckCircle2, XCircle, ArrowRight, Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import ApproveBiderModal from "./ApproveBiderModal";

const STATUS_LABELS = {
  recibida: "Recibida", en_revision: "En revisión", en_prueba: "En prueba",
  aprobado: "Aprobado", rechazado: "Rechazado",
};
const STATUS_COLORS = {
  recibida: "#013144", en_revision: "#0EA5E9", en_prueba: "#F59E0B",
  aprobado: "#16a34a", rechazado: "#dc2626",
};
const DOC_LABELS = {
  ine: "INE / Identificación", comprobante: "Comprobante de domicilio",
  foto: "Foto", certificado: "Certificados / Cartas", otro: "Otro",
};

function InfoRow({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="w-4 h-4 shrink-0" style={{ color: "#013144", opacity: 0.6 }} />
      <div className="min-w-0">
        <p className="text-xs text-gray-400">{label}</p>
        <p className="text-sm font-medium text-gray-800 truncate">{value || "—"}</p>
      </div>
    </div>
  );
}

function ActionBtn({ onClick, loading, icon: Icon, label, variant }) {
  const styles = {
    approve: { backgroundColor: "#16a34a", color: "white" },
    reject: { backgroundColor: "#dc2626", color: "white" },
    advance: { backgroundColor: "#FFCC16", color: "#013144" },
  }[variant] || { backgroundColor: "#013144", color: "white" };
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className="flex items-center gap-2 px-5 py-3 rounded-xl text-sm font-bold transition-opacity hover:opacity-90 disabled:opacity-50"
      style={styles}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Icon className="w-4 h-4" />}
      {label}
    </button>
  );
}

export default function ApplicationDetail({ application, onClose, onRefresh }) {
  const [testNotes, setTestNotes] = useState(application.test_notes || "");
  const [testPassed, setTestPassed] = useState(!!application.test_passed);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(null);
  const [showApprove, setShowApprove] = useState(false);
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState(application.rejection_reason || "");
  const [error, setError] = useState("");

  const updateStatus = async (status, extra = {}) => {
    setBusy(status);
    setError("");
    try {
      await base44.entities.BiderApplication.update(application.id, { status, ...extra });
      onRefresh();
    } catch (e) { setError(e.message); }
    setBusy(null);
  };

  const saveTest = async () => {
    setSaving(true);
    setError("");
    try {
      await base44.entities.BiderApplication.update(application.id, { test_notes: testNotes, test_passed: testPassed });
      onRefresh();
    } catch (e) { setError(e.message); }
    setSaving(false);
  };

  const doReject = async () => {
    setBusy("rechazado");
    setError("");
    try {
      await base44.entities.BiderApplication.update(application.id, { status: "rechazado", rejection_reason: rejectReason });
      setShowReject(false);
      onRefresh();
    } catch (e) { setError(e.message); }
    setBusy(null);
  };

  const isTerminal = application.status === "aprobado" || application.status === "rechazado";
  const docs = application.documents || [];

  return (
    <div className="fixed inset-0 z-[100] bg-black/50 flex items-start justify-center overflow-auto p-4">
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl my-8">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 rounded-t-2xl" style={{ backgroundColor: "#013144" }}>
          <div>
            <h3 className="text-white font-bold text-lg">{application.full_name}</h3>
            <span className="inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-bold text-white" style={{ backgroundColor: STATUS_COLORS[application.status] }}>
              {STATUS_LABELS[application.status] || application.status}
            </span>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg text-white hover:bg-white/10"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-6 space-y-6">
          {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}

          {/* Datos del aspirante */}
          <section>
            <h4 className="text-sm font-bold mb-3" style={{ color: "#013144" }}>Datos del aspirante</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InfoRow icon={Phone} label="Teléfono" value={application.phone} />
              <InfoRow icon={Mail} label="Email" value={application.email} />
              <InfoRow icon={MessageCircle} label="WhatsApp" value={application.whatsapp} />
              <InfoRow icon={MapPin} label="Zona" value={application.work_zone} />
              <InfoRow icon={Clock} label="Experiencia" value={application.years_experience ? `${application.years_experience} años` : "—"} />
            </div>
            {application.skills && (
              <div className="mt-3 p-3 rounded-lg bg-gray-50">
                <p className="text-xs font-bold text-gray-400 uppercase mb-1">Aptitudes / Experiencia declaradas</p>
                <p className="text-sm text-gray-700 whitespace-pre-wrap">{application.skills}</p>
              </div>
            )}
          </section>

          {/* Documentos */}
          <section>
            <h4 className="text-sm font-bold mb-3" style={{ color: "#013144" }}>Documentos</h4>
            {docs.length === 0 ? (
              <p className="text-sm text-gray-400">Sin documentos subidos.</p>
            ) : (
              <div className="space-y-2">
                {docs.map((doc, i) => (
                  <div key={i} className="flex items-center justify-between p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 shrink-0" style={{ color: "#013144" }} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{DOC_LABELS[doc.type] || doc.type || "Documento"}</p>
                        <p className="text-xs text-gray-400 truncate">{doc.name}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <a href={doc.url} target="_blank" rel="noopener noreferrer" className="p-2 rounded-lg hover:bg-gray-100"><ExternalLink className="w-4 h-4" /></a>
                      <a href={doc.url} download={doc.name} className="p-2 rounded-lg hover:bg-gray-100"><Download className="w-4 h-4" /></a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Resultado de prueba */}
          {!isTerminal && (
            <section>
              <h4 className="text-sm font-bold mb-3" style={{ color: "#013144" }}>Resultado de prueba / entrevista</h4>
              <Textarea value={testNotes} onChange={e => setTestNotes(e.target.value)} placeholder="Notas de la prueba o entrevista..." rows={3} />
              <div className="flex items-center gap-4 mt-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={testPassed} onChange={e => setTestPassed(e.target.checked)} className="w-4 h-4" />
                  <span className="text-sm">Aprobado en prueba</span>
                </label>
                <Button onClick={saveTest} disabled={saving} size="sm" style={{ backgroundColor: "#FFCC16", color: "#013144" }}>
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Guardar"}
                </Button>
              </div>
            </section>
          )}

          {/* Botones de avance / aprobar / rechazar */}
          {!isTerminal && !showReject && (
            <section className="flex flex-wrap gap-2">
              {application.status === "recibida" && (
                <ActionBtn onClick={() => updateStatus("en_revision")} loading={busy === "en_revision"} icon={ArrowRight} label="Pasar a revisión" variant="advance" />
              )}
              {application.status === "en_revision" && (
                <ActionBtn onClick={() => updateStatus("en_prueba")} loading={busy === "en_prueba"} icon={ArrowRight} label="Pasar a prueba" variant="advance" />
              )}
              {application.status === "en_prueba" && (
                <ActionBtn onClick={() => setShowApprove(true)} icon={CheckCircle2} label="APROBAR" variant="approve" />
              )}
              <ActionBtn onClick={() => setShowReject(true)} icon={XCircle} label="RECHAZAR" variant="reject" />
            </section>
          )}

          {/* Panel de rechazo */}
          {!isTerminal && showReject && (
            <section className="p-4 rounded-xl bg-red-50 border border-red-200">
              <h4 className="text-sm font-bold mb-2 text-red-700">Motivo de rechazo</h4>
              <Textarea value={rejectReason} onChange={e => setRejectReason(e.target.value)} placeholder="Escribe el motivo del rechazo..." rows={2} />
              <div className="flex gap-2 mt-2">
                <Button onClick={doReject} disabled={busy === "rechazado" || !rejectReason} style={{ backgroundColor: "#dc2626", color: "white" }} className="h-11">
                  {busy === "rechazado" ? <Loader2 className="w-4 h-4 animate-spin" /> : "Confirmar rechazo"}
                </Button>
                <Button variant="outline" onClick={() => setShowReject(false)} className="h-11">Cancelar</Button>
              </div>
            </section>
          )}

          {/* Estado terminal info */}
          {application.status === "rechazado" && application.rejection_reason && (
            <section className="p-3 rounded-lg bg-red-50 border border-red-200">
              <p className="text-xs font-bold text-red-700 uppercase mb-1">Motivo de rechazo</p>
              <p className="text-sm text-red-800">{application.rejection_reason}</p>
            </section>
          )}
          {application.status === "aprobado" && application.technician_id && (
            <section className="p-3 rounded-lg bg-green-50 border border-green-200 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
              <p className="text-sm text-green-800 font-medium">Técnico creado y activo · ID {application.technician_id.slice(-8).toUpperCase()}</p>
            </section>
          )}
        </div>
      </div>

      {showApprove && (
        <ApproveBiderModal
          application={application}
          onClose={() => setShowApprove(false)}
          onApproved={() => { setShowApprove(false); onRefresh(); }}
        />
      )}
    </div>
  );
}