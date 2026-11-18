import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { isDemoMode } from "@/lib/demoMode";
import { isArqPathAllowed } from "@/lib/arquitectoScope";

// En modo demo (?demo=1):
// 1) Restringe la navegación a la interfaz del arquitecto (rutas permitidas).
//    Cualquier otra ruta → redirige a /arquitecto.
// 2) Re-anexa ?demo=1 si se pierde al navegar, para que la demo persista.
export default function DemoParamPreserver() {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isDemoMode()) return;
    if (!isArqPathAllowed(location.pathname)) {
      navigate("/arquitecto", { replace: true });
      return;
    }
    const sp = new URLSearchParams(location.search);
    if (sp.get("demo") !== "1") {
      sp.set("demo", "1");
      navigate(
        { pathname: location.pathname, search: sp.toString(), hash: location.hash },
        { replace: true }
      );
    }
  }, [location.pathname, location.search, location.hash, navigate]);

  return null;
}