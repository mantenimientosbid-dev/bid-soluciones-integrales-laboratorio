import { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { retryAfterMs } from "@/lib/retryAfter";
import { countRequest } from "@/lib/visualStudioMetrics";

// Resolución de archivos privados de BID Visual Studio AI.
//
// El backend responde con la clave del registro (`tipo:id`), no con la huella
// del archivo. Por eso la caché se indexa por registro y la huella se guarda
// aparte: una etapa regenerada pide una URL nueva, pero la respuesta siempre se
// reconoce. Indexar la caché por la huella dejaba toda miniatura sin URL y
// reintentaba sin fin, lo que agotaba el límite de consultas del llamador.

const REFRESH_MARGIN_MS = 60 * 1000;
const FAILED_COOLDOWN_MS = 15 * 1000;

const cache = new Map(); // `tipo:id` -> { url, expiresAt, mark }
const failures = new Map(); // `tipo:id` -> { mark, at, reason }

const fingerprint = (value) => {
  if (!value) return "";
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) | 0;
  return Math.abs(hash).toString(36);
};

export const visualKey = (kind, id, version = "") => {
  const mark = fingerprint(version);
  return mark ? `${kind}:${id}~${mark}` : `${kind}:${id}`;
};

const recordKey = (kind, id) => `${kind}:${id}`;

export function pickFile(map, kind, id, fallback = "", version = "") {
  if (!id) return fallback || "";
  return map[visualKey(kind, id, version)] || fallback || "";
}

export function useVisualFiles(refs) {
  const entries = useMemo(
    () => (refs || [])
      .filter((ref) => ref && ref.kind && ref.id)
      .map((ref) => {
        const version = ref.version || "";
        return {
          kind: ref.kind,
          id: ref.id,
          record: recordKey(ref.kind, ref.id),
          mark: fingerprint(version),
          outKey: visualKey(ref.kind, ref.id, version),
        };
      }),
    [refs],
  );

  const signature = entries.map((entry) => entry.outKey).sort().join("|");
  const [map, setMap] = useState({});
  const [loading, setLoading] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [tick, setTick] = useState(0);

  const build = (list) => {
    const out = {};
    list.forEach((entry) => {
      const hit = cache.get(entry.record);
      if (hit?.url && hit.mark === entry.mark) out[entry.outKey] = hit.url;
    });
    return out;
  };

  useEffect(() => {
    if (!signature) {
      setMap({});
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    let timer = null;
    const now = Date.now();

    setMap(build(entries));

    const pending = entries.filter((entry) => {
      const failure = failures.get(entry.record);
      if (failure && failure.mark === entry.mark && now - failure.at < FAILED_COOLDOWN_MS) return false;
      const hit = cache.get(entry.record);
      if (!hit || hit.mark !== entry.mark) return true;
      return !!hit.expiresAt && hit.expiresAt - now < REFRESH_MARGIN_MS;
    });

    if (!pending.length) {
      setLoading(false);
      const next = entries
        .map((entry) => cache.get(entry.record)?.expiresAt)
        .filter(Boolean)
        .sort((a, b) => a - b)[0];
      if (next) {
        timer = setTimeout(
          () => setTick((value) => value + 1),
          Math.max(30000, next - Date.now() - REFRESH_MARGIN_MS),
        );
      }
      return () => { if (timer) clearTimeout(timer); };
    }

    setLoading(true);
    countRequest("archivos");
    base44.functions
      .invoke("visualStudioArchivo", { refs: pending.map(({ kind, id }) => ({ kind, id })) })
      .then((res) => {
        if (cancelled) return;
        const data = res?.data ?? res;
        const files = new Map((data?.files || []).map((file) => [file?.key, file]));
        const denied = new Map((data?.denied || []).map((item) => [item?.key, item?.reason]));

        pending.forEach((entry) => {
          const file = files.get(entry.record);
          if (file?.url) {
            const ttl = file.expires_in ? file.expires_in * 1000 : 0;
            cache.set(entry.record, {
              url: file.url,
              expiresAt: ttl ? Date.now() + ttl : null,
              mark: entry.mark,
            });
            failures.delete(entry.record);
            return;
          }
          const reason = denied.get(entry.record);
          // Todavía sin archivo: la etapa puede recibirlo después. No es fallo.
          if (reason === "no_file") return;
          failures.set(entry.record, {
            mark: entry.mark,
            at: Date.now(),
            reason: reason || "sin_respuesta",
          });
        });

        setWaiting(false);
        setMap(build(entries));
        setLoading(false);
      })
      .catch((error) => {
        if (cancelled) return;
        const wait = retryAfterMs(error);
        setWaiting(!!wait);
        pending.forEach((entry) => {
          failures.set(entry.record, {
            mark: entry.mark,
            at: Date.now(),
            reason: wait ? "rate_limit" : "red",
          });
        });
        setLoading(false);
        // Un límite de consultas se espera una vez, no se reintenta en bucle.
        if (wait) timer = setTimeout(() => setTick((value) => value + 1), wait);
      });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [signature, tick]);

  const failedKeys = entries
    .filter((entry) => {
      const failure = failures.get(entry.record);
      return !!failure && failure.mark === entry.mark;
    })
    .map((entry) => entry.outKey);

  const retry = () => {
    entries.forEach((entry) => failures.delete(entry.record));
    setTick((value) => value + 1);
  };

  return { map, loading, failedKeys, retry, waiting };
}