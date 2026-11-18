import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Download, MessageCircle, Loader2, AlertCircle, ShieldCheck, CheckCircle2, FileSignature, LayoutDashboard } from "lucide-react";
import AceptarCotizacionModal from "../components/cotizacion/AceptarCotizacionModal";

const BID_NAVY = "#013144";
const BID_GOLD = "#FFCC16";
const BID_PHONE = "524461067045";
const LOGO = "https://media.base44.com/images/public/69b24036f78dc46ce6d92297/a464fda30_LOGOAZUL.png";
const LOGO_BLANCO = "https://media.base44.com/images/public/69b24036f78dc46ce6d92297/c2893e7c2_LOGOBLANCO-1.png";

function formatMXN(n) {
  return "$" + Number(n || 0).toLocaleString("es-MX", { minimumFractionDigits: 2 });
}
function formatDateMX(dateStr) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-");
  const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  return `${parseInt(d)} de ${months[parseInt(m) - 1]} de ${y}`;
}

function isVigente(quoteDate, vigenciaDays) {
  if (!quoteDate) return true;
  const vig = vigenciaDays || 7;
  const qd = new Date(quoteDate + "T00:00:00");
  const exp = new Date(qd.getTime() + vig * 86400000);
  return exp >= new Date(new Date().toDateString());
}

export default function Cotizacion() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAccept, setShowAccept] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [needAuth, setNeedAuth] = useState(false);
  const navigate = useNavigate();

  // Navegación al panel del cliente: SIEMPRE al dominio de PRODUCCIÓN, nunca al
  // preview/sandbox de base44. Si ya estamos en producción, usa el router interno
  // (mismo origin → conserva la sesión). Si la cotización se abrió desde un link
  // de sandbox/preview, redirige al dominio real con window.location.
  const PROD_HOST = "solucionesintegralesbid.com.mx";
  const goPanel = () => {
    const host = (window.location.hostname || "").toLowerCase();
    if (host === PROD_HOST || host.endsWith("." + PROD_HOST)) {
      navigate("/Dashboard");
    } else {
      window.location.href = `https://${PROD_HOST}/Dashboard`;
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    console.log("[Cotizacion] montado · token:", token, "· search:", window.location.search);
    (async () => {
      if (!token) { console.warn("[Cotizacion] sin token → error"); setError("Enlace inválido."); setLoading(false); return; }
      try {
        console.log("[Cotizacion] invocando getCotizacionPublic…");
        const res = await base44.functions.invoke("getCotizacionPublic", { token });
        console.log("[Cotizacion] respuesta cruda:", res);
        // Defensivo: el SDK envuelve en .data, pero algunos caminos devuelven el
        // body directo. Aceptamos ambas formas.
        const d = res?.data ?? res;
        if (!d || d.error) {
          console.warn("[Cotizacion] sin datos o con error:", d?.error);
          setError(d?.error || "Cotización no encontrada.");
          setLoading(false);
          return;
        }
        console.log("[Cotizacion] datos OK · folio:", d.folio, "· status:", d.status);
        setData(d);
        // Verificar sesión y reanudar la firma si vuelve de login (candado en firmar).
        const isAuthed = await base44.auth.isAuthenticated().catch(() => false);
        setAuthed(isAuthed);
        const pending = sessionStorage.getItem("bid_pending_accept_token");
        if (isAuthed && pending && pending === token) {
          sessionStorage.removeItem("bid_pending_accept_token");
          setShowAccept(true);
        }
      } catch (e) {
        console.error("[Cotizacion] error al cargar:", e);
        // Defensivo: el error del SDK puede venir en varias formas.
        const msg = e?.response?.data?.error || e?.data?.error || e?.error || e?.message || "Error al cargar la cotización.";
        setError(msg);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleDownload = () => {
    if (!data?.html) {
      alert("No se pudo generar el PDF: la cotización no tiene contenido para imprimir.");
      return;
    }
    const fname = (data.file_name || `cotizacion-${data.folio || "bid"}`).replace(/\.pdf$/i, "");
    const htmlContent = data.html +
      `<script>window.onload=function(){document.title=${JSON.stringify(fname)};setTimeout(function(){try{window.print();}catch(e){alert('Usa el menú Imprimir → Guardar como PDF');}},300);};<\/script>`;
    let w = null;
    try { w = window.open("", "_blank"); } catch (_) { w = null; }
    if (!w) {
      try {
        const blob = new Blob([htmlContent], { type: "text/html;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = fname + ".html";
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        alert("Tu navegador bloqueó la ventana emergente. Se descargó un archivo HTML: ábrelo y usa 'Imprimir → Guardar como PDF'.");
      } catch (err) {
        alert("No se pudo abrir el PDF: " + (err?.message || err));
      }
      return;
    }
    try {
      w.document.open();
      w.document.write(htmlContent);
      w.document.close();
    } catch (err) {
      w.close();
      alert("No se pudo abrir el PDF: " + (err?.message || err));
    }
  };

  const handleAceptar = () => {
    const msg = encodeURIComponent(`Hola BID 👋, vi la cotización ${data?.folio || ""} y me gustaría aceptarla / tengo una duda.`);
    window.open(`https://wa.me/${BID_PHONE}?text=${msg}`, "_blank");
  };

  // CANDADO en "Aceptar y firmar": si no hay sesión, pide login/registro y conserva
  // el token para reanudar la firma de ESTA cotización al regresar.
  const handleAceptarFirmar = async () => {
    const isAuthed = await base44.auth.isAuthenticated().catch(() => false);
    setAuthed(isAuthed);
    if (isAuthed) { setShowAccept(true); return; }
    const t = new URLSearchParams(window.location.search).get("token");
    if (t) sessionStorage.setItem("bid_pending_accept_token", t);
    setNeedAuth(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#EAF1F6" }}>
        <div className="flex flex-col items-center gap-3">
          <img src={LOGO} alt="BID" className="h-14 w-auto" />
          <Loader2 className="w-7 h-7 animate-spin" style={{ color: BID_NAVY }} />
          <p className="text-sm text-gray-500">Cargando cotización…</p>
        </div>
      </div>
    );
  }

  if (error) {
    const esVencido = /expir|vencid|vigencia/i.test(error);
    const waMsg = encodeURIComponent(
      esVencido
        ? "Hola BID 👋, el enlace de mi cotización expiró. ¿Me pueden enviar uno nuevo?"
        : "Hola BID 👋, tuve un problema abriendo el enlace de mi cotización. ¿Me pueden apoyar?"
    );
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "#EAF1F6" }}>
        <div className="max-w-sm w-full bg-white rounded-2xl p-6 text-center">
          <AlertCircle className="w-10 h-10 mx-auto mb-3 text-red-500" />
          <p className="font-bold text-gray-800">{error}</p>
          <p className="text-xs text-gray-500 mt-2">
            {esVencido ? "La cotización ya no está vigente. Pide una nueva por WhatsApp." : "Solicita a tu asesor de BID un nuevo enlace."}
          </p>
          <a
            href={`https://wa.me/${BID_PHONE}?text=${waMsg}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 w-full mt-4 py-3 rounded-xl text-sm font-bold"
            style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 48 }}
          >
            <MessageCircle className="w-4 h-4" /> Contactar a BID por WhatsApp
          </a>
        </div>
      </div>
    );
  }

  const iva = data.iva ?? (data.include_iva ? (data.subtotal || 0) * 0.16 : 0);
  const total = data.total ?? (Number(data.subtotal || 0) + iva);
  const vigencia = data.vigencia_days || 7;
  const stages = Array.isArray(data.stages) ? data.stages : [];
  const photos = Array.isArray(data.photos) ? data.photos : [];

  return (
    <div className="min-h-screen" style={{ background: "#EAF1F6", fontFamily: "Montserrat, sans-serif" }}>
      {/* Header */}
      <header className="px-4 pt-6 pb-4" style={{ background: BID_NAVY }}>
        <div className="max-w-md md:max-w-2xl mx-auto">
          <img src={LOGO_BLANCO} alt="BID Soluciones Integrales" className="h-12 md:h-16 w-auto mb-3" />
          <div className="flex items-end justify-between gap-2">
            <div>
              <h1 className="text-2xl md:text-4xl font-extrabold text-white tracking-wide leading-none">COTIZACIÓN</h1>
              <div className="h-1 w-12 mt-1.5 rounded-full" style={{ background: BID_GOLD }} />
            </div>
            <div className="text-right text-[11px] md:text-sm text-white/80 leading-relaxed">
              <div><span className="text-white/50">Folio: </span><span className="font-bold" style={{ color: BID_GOLD }}>{data.folio}</span></div>
              <div><span className="text-white/50">Fecha: </span>{formatDateMX(data.quote_date)}</div>
              <div><span className="text-white/50">Vigencia: </span>{vigencia} días</div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-md md:max-w-2xl mx-auto px-4 md:px-6 pb-28 -mt-2">
        {/* Cliente */}
        <div className="bg-white rounded-2xl shadow-sm p-4 mb-3">
          <p className="text-[10px] font-bold uppercase mb-1" style={{ color: BID_NAVY }}>Para:</p>
          <p className="text-lg md:text-2xl font-extrabold text-gray-900 leading-tight">{data.client_name}</p>
          {data.service_label && <p className="text-xs text-gray-500 mt-1">{data.service_label}</p>}
        </div>

        {/* Intro */}
        {data.ai_intro && (
          <p className="text-[13px] md:text-base text-gray-600 leading-relaxed px-1 mb-3">{data.ai_intro}</p>
        )}

        {/* Etapas / servicios */}
        <div className="space-y-3 mb-4">
          {stages.map((s, i) => (
            <div key={i} className="bg-white rounded-2xl shadow-sm overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-2.5" style={{ background: BID_NAVY }}>
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full text-[11px] font-bold flex-shrink-0" style={{ background: BID_GOLD, color: BID_NAVY }}>{i + 1}</span>
                <span className="text-white text-sm md:text-lg font-bold leading-tight">{s.title}</span>
              </div>
              <div className="p-4">
                {s.description && <p className="text-xs md:text-sm text-gray-500 mb-2 leading-relaxed">{s.description}</p>}
                <p className="text-[11px] font-bold mb-1.5" style={{ color: "#b8960a" }}>INCLUYE:</p>
                <ul className="space-y-1.5">
                  {(s.bullets || []).map((b, j) => (
                    <li key={j} className="flex items-start gap-2">
                      <span className="text-sm font-bold flex-shrink-0" style={{ color: BID_GOLD }}>✓</span>
                      <span className="text-[13px] md:text-base text-gray-700 leading-snug">{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>

        {/* Galería de fotos */}
        {photos.length > 0 && (
          <div className="mb-4">
            <p className="text-[11px] font-bold uppercase mb-2" style={{ color: BID_NAVY }}>Referencias</p>
            <div className="grid grid-cols-2 gap-2">
              {photos.map((p, i) => (
                <img key={i} src={p} alt="" className="w-full h-28 object-cover rounded-xl" />
              ))}
            </div>
          </div>
        )}

        {/* Resumen de inversión */}
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden mb-4">
          <div className="px-4 py-2 text-center text-white text-xs font-bold tracking-wider" style={{ background: BID_NAVY }}>RESUMEN DE INVERSIÓN</div>
          <div className="p-4">
            <div className="flex justify-between text-sm md:text-base text-gray-600 py-1"><span>Subtotal</span><span>{formatMXN(data.subtotal)}</span></div>
            <div className="flex justify-between text-sm md:text-base text-gray-600 py-1"><span>IVA ({data.include_iva ? "16%" : "0%"})</span><span>{formatMXN(iva)}</span></div>
            <div className="flex justify-between items-center px-3 py-2.5 rounded-xl mt-2" style={{ background: BID_NAVY }}>
              <span className="text-white font-bold">TOTAL</span>
              <span className="text-lg md:text-2xl font-extrabold" style={{ color: BID_GOLD }}>{formatMXN(total)}</span>
            </div>
          </div>
        </div>

        {/* Nota IVA + extras */}
        <div className="rounded-xl px-3 py-2 mb-3 text-[11px] text-gray-600" style={{ background: "#FFF8E6", border: "1px solid #FFCC16" }}>
          <span style={{ color: BID_GOLD }}>ℹ</span> {data.include_iva ? "Precio incluye IVA 16%." : "Precio sin IVA."}
          {data.extra_notes && <span className="block mt-1">• {data.extra_notes}</span>}
        </div>

        {/* Condiciones */}
        <div className="bg-white rounded-2xl shadow-sm p-4 mb-4">
          <p className="text-[11px] font-bold mb-2" style={{ color: BID_NAVY }}>CONDICIONES GENERALES</p>
          <ul className="space-y-1.5 text-[11px] md:text-sm text-gray-600 leading-relaxed">
            <li>• <strong>Forma de pago:</strong> 50% al comenzar y 50% al finalizar.</li>
            <li>• No incluye trabajos adicionales no especificados.</li>
            <li>• Vigencia de {vigencia} días naturales a partir de la fecha.</li>
          </ul>
        </div>

        {/* Sello */}
        <div className="flex items-center gap-1.5 justify-center text-[10px] text-gray-400 mb-2">
          <ShieldCheck className="w-3.5 h-3.5" /> Cotización oficial BID Soluciones Integrales
        </div>
      </main>

      {/* Banner de aceptada */}
      {data.status === "aceptada" && (
        <div className="fixed bottom-20 inset-x-0 max-w-md mx-auto px-4 z-40">
          <div className="bg-green-50 border border-green-200 rounded-xl p-3 flex items-center gap-2 text-xs text-green-700">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Cotización aceptada{data.accepted_by ? ` por ${data.accepted_by}` : ""}
              {data.accepted_at ? ` · ${new Date(data.accepted_at).toLocaleDateString("es-MX")}` : ""}.
              Anticipo 50%: {formatMXN(data.anticipo_amount || (data.total || 0) * 0.5)}.
            </span>
          </div>
        </div>
      )}

      {/* Botones fijos */}
      {(() => {
        const vigente = data.status === "activa" && isVigente(data.quote_date, data.vigencia_days);
        const aceptada = data.status === "aceptada";
        return (
          <div className="fixed bottom-0 inset-x-0 max-w-md mx-auto px-4 py-3 bg-white/95 backdrop-blur border-t border-gray-100 flex gap-2 z-50">
            <button onClick={handleDownload} className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold text-white" style={{ background: BID_NAVY, minHeight: 52 }}>
              <Download className="w-4 h-4" /> PDF
            </button>
            {vigente ? (
              <button onClick={handleAceptarFirmar} className="flex-[1.4] flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold" style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 52 }}>
                <FileSignature className="w-4 h-4" /> Aceptar y firmar
              </button>
            ) : aceptada ? (
              authed ? (
                <button onClick={goPanel} className="flex-[1.4] flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold" style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 52 }}>
                  <LayoutDashboard className="w-4 h-4" /> Ir a mi panel
                </button>
              ) : (
                <button disabled className="flex-[1.4] flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold bg-green-100 text-green-700" style={{ minHeight: 52 }}>
                  <CheckCircle2 className="w-4 h-4" /> Cotización aceptada
                </button>
              )
            ) : (
              <button onClick={handleAceptar} className="flex-[1.4] flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold border-2" style={{ borderColor: BID_NAVY, color: BID_NAVY, minHeight: 52 }}>
                <MessageCircle className="w-4 h-4" /> Contactar
              </button>
            )}
          </div>
        );
      })()}

      {/* Candado: pedir sesión antes de firmar */}
      {needAuth && (
        <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-sm rounded-2xl shadow-2xl p-5 text-center">
            <div className="w-12 h-12 rounded-full mx-auto flex items-center justify-center mb-3" style={{ background: "#FFF8E6" }}>
              <FileSignature className="w-6 h-6" style={{ color: BID_NAVY }} />
            </div>
            <h3 className="font-extrabold mb-1" style={{ color: BID_NAVY }}>Inicia sesión para firmar</h3>
            <p className="text-xs text-gray-500 mb-3">Para aceptar y firmar esta cotización necesitas una cuenta. Así vinculamos tu información y la guardamos en tu historial.</p>
            {data?.client_email && (
              <div className="rounded-xl px-3 py-2 mb-3 text-xs" style={{ background: "#EAF1F6", color: BID_NAVY }}>
                Recomendamos usar el correo <strong>{data.client_email}</strong> para vincular automáticamente tus datos.
              </div>
            )}
            <button
              onClick={() => base44.auth.redirectToLogin(window.location.href)}
              className="w-full py-3 rounded-xl text-sm font-bold mb-2"
              style={{ background: BID_GOLD, color: BID_NAVY, minHeight: 48 }}
            >
              Iniciar sesión / Crear cuenta
            </button>
            <button onClick={() => setNeedAuth(false)} className="w-full py-2 rounded-xl text-sm font-semibold text-gray-500">
              Cancelar
            </button>
          </div>
        </div>
      )}

      {showAccept && (
        <AceptarCotizacionModal
          token={new URLSearchParams(window.location.search).get("token")}
          folio={data.folio}
          total={data.total ?? (Number(data.subtotal || 0) + (data.iva || 0))}
          clientName={data.client_name}
          authed={authed}
          onGoPanel={goPanel}
          onClose={() => setShowAccept(false)}
          onAccepted={(r) => {
            setData((d) => ({ ...d, status: "aceptada", accepted_at: r.accepted_at, accepted_by: d.client_name, anticipo_amount: r.anticipo_amount }));
            setShowAccept(false);
          }}
        />
      )}
    </div>
  );
}