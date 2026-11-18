import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Mail, Save, RefreshCw } from "lucide-react";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";

const EMAIL_TYPE_LABELS = {
  seguimiento_cotizacion: "Seguimiento de cotización",
  aviso_visita: "Aviso de visita",
  vigencia_vencer: "Vigencia por vencer",
  pago_pendiente: "Pago pendiente",
};

// Panel de configuración de correos automáticos + registro de envíos.
// Solo admin. Lee/guarda OpSettings y lista EmailLog.
export default function EmailAutomationPanel() {
  const [settings, setSettings] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [s, l] = await Promise.all([
        base44.entities.OpSettings.list(1).catch(() => []),
        base44.entities.EmailLog.list("-created_date", 50).catch(() => []),
      ]);
      setSettings(s?.[0] || { email_seguimiento_dias: 3, email_vigencia_aviso_dias: 2, email_pago_dias: 2 });
      setLogs(l || []);
    } catch (e) {
      // Modo demo o sin permisos
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  async function handleSave() {
    setSaving(true);
    try {
      if (settings.id) {
        await base44.entities.OpSettings.update(settings.id, {
          email_seguimiento_dias: Number(settings.email_seguimiento_dias || 3),
          email_vigencia_aviso_dias: Number(settings.email_vigencia_aviso_dias || 2),
          email_pago_dias: Number(settings.email_pago_dias || 2),
        });
      } else {
        await base44.entities.OpSettings.create({
          role: "admin",
          email_seguimiento_dias: Number(settings.email_seguimiento_dias || 3),
          email_vigencia_aviso_dias: Number(settings.email_vigencia_aviso_dias || 2),
          email_pago_dias: Number(settings.email_pago_dias || 2),
        });
      }
    } catch (e) {
      alert("No se pudo guardar: " + (e?.message || e));
    } finally {
      setSaving(false);
    }
  }

  async function handleRefresh() {
    setRefreshing(true);
    try {
      const l = await base44.entities.EmailLog.list("-created_date", 50).catch(() => []);
      setLogs(l || []);
    } catch (e) {}
    setRefreshing(false);
  }

  if (loading) {
    return <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-gray-400" /></div>;
  }

  return (
    <div className="space-y-5">
      {/* Configuración */}
      <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 8px rgba(0,0,0,0.07)", borderRadius: 12 }}>
        <div className="flex items-center gap-2 mb-4">
          <Mail className="w-4 h-4" style={{ color: BID_NAVY }} />
          <h2 className="font-bold text-gray-900 text-sm uppercase tracking-wider">Correos automáticos</h2>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-xs font-medium text-gray-600">Días para seguimiento de cotización</label>
            <p className="text-[11px] text-gray-400 mb-1">Días tras enviar una cotización sin que el cliente la abra/firme</p>
            <input
              type="number" min="1" max="30"
              value={settings.email_seguimiento_dias ?? 3}
              onChange={(e) => setSettings(s => ({ ...s, email_seguimiento_dias: e.target.value }))}
              className="w-24 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
            />
            <span className="ml-2 text-xs text-gray-400">días</span>
          </div>

          <div>
            <label className="text-xs font-medium text-gray-600">Aviso de vigencia por vencer</label>
            <p className="text-[11px] text-gray-400 mb-1">Días antes del vencimiento para enviar el recordatorio</p>
            <input
              type="number" min="1" max="15"
              value={settings.email_vigencia_aviso_dias ?? 2}
              onChange={(e) => setSettings(s => ({ ...s, email_vigencia_aviso_dias: e.target.value }))}
              className="w-24 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
            />
            <span className="ml-2 text-xs text-gray-400">días antes</span>
          </div>

          <div>
            <label className="text-xs font-medium text-gray-600">Recordatorio de pago pendiente</label>
            <p className="text-[11px] text-gray-400 mb-1">Días después de la fecha esperada de pago para recordar</p>
            <input
              type="number" min="1" max="30"
              value={settings.email_pago_dias ?? 2}
              onChange={(e) => setSettings(s => ({ ...s, email_pago_dias: e.target.value }))}
              className="w-24 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
            />
            <span className="ml-2 text-xs text-gray-400">días después</span>
          </div>
        </div>

        <button
          onClick={handleSave} disabled={saving}
          className="mt-4 flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50"
          style={{ backgroundColor: BID_NAVY, color: BID_GOLD }}
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Guardar configuración
        </button>
      </div>

      {/* Registro de correos enviados */}
      <div className="bg-white rounded-xl p-5" style={{ boxShadow: "0 1px 8px rgba(0,0,0,0.07)", borderRadius: 12 }}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Mail className="w-4 h-4" style={{ color: BID_NAVY }} />
            <h2 className="font-bold text-gray-900 text-sm uppercase tracking-wider">Correos enviados</h2>
          </div>
          <button onClick={handleRefresh} disabled={refreshing}
            className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
            <RefreshCw className={`w-4 h-4 text-gray-500 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>

        {logs.length === 0 ? (
          <div className="text-center py-6 text-gray-400 text-sm">
            <Mail className="w-8 h-8 mx-auto mb-2 opacity-30" />
            Aún no se han enviado correos automáticos.
          </div>
        ) : (
          <div className="space-y-2">
            {logs.map((log) => (
              <div key={log.id} className="flex items-center gap-3 py-2 border-b border-gray-50 last:border-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${log.status === "enviado" ? "bg-green-500" : log.status === "fallo" ? "bg-red-500" : "bg-gray-400"}`} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold" style={{ color: BID_NAVY }}>
                      {EMAIL_TYPE_LABELS[log.email_type] || log.email_type}
                    </span>
                    {log.folio && <span className="text-[10px] text-gray-400">{log.folio}</span>}
                  </div>
                  <div className="text-xs text-gray-500 mt-0.5">
                    {log.to_name || log.to_email}
                    <span className="text-gray-300"> · </span>
                    {log.subject || ""}
                  </div>
                  {log.error && <div className="text-[10px] text-red-400 mt-0.5">{log.error}</div>}
                </div>
                <span className="text-[10px] text-gray-400 shrink-0">
                  {(log.created_date || "").slice(0, 16).replace("T", " ")}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}