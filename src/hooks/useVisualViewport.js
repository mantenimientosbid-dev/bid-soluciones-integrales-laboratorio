import { useEffect } from "react";

/**
 * Publica el área realmente visible del navegador en dos variables CSS:
 *   --bid-vv-height  alto visible (sin la franja del teclado)
 *   --bid-vv-top     desplazamiento del área visible respecto al documento
 *
 * En iOS Safari el teclado virtual no reduce 100vh ni 100dvh: solo cambia
 * visualViewport. Escribimos variables (nunca scroll ni re-render) para que el
 * contenedor del formulario siga midiendo el área visible.
 */
export default function useVisualViewport(enabled = true) {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!enabled || !vv) return undefined;

    const root = document.documentElement;
    let frame = 0;
    let lastHeight = 0;
    let lastTop = -1;

    const apply = () => {
      frame = 0;
      const height = Math.round(vv.height);
      const top = Math.round(vv.offsetTop);
      if (height !== lastHeight) {
        lastHeight = height;
        root.style.setProperty("--bid-vv-height", `${height}px`);
      }
      if (top !== lastTop) {
        lastTop = top;
        root.style.setProperty("--bid-vv-top", `${top}px`);
      }
    };

    // Un solo cuadro por evento: el teclado dispara decenas de resize seguidos.
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(apply);
    };

    apply();
    vv.addEventListener("resize", schedule);
    vv.addEventListener("scroll", schedule);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      vv.removeEventListener("resize", schedule);
      vv.removeEventListener("scroll", schedule);
      root.style.removeProperty("--bid-vv-height");
      root.style.removeProperty("--bid-vv-top");
    };
  }, [enabled]);
}