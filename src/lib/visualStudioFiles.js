import { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";

// Resolución de archivos de BID Visual Studio AI.
// Los archivos son privados: el navegador nunca guarda una URL permanente.
// Cada archivo se resuelve contra la función visualStudioArchivo, que valida
// permisos y devuelve una URL firmada de 15 minutos. Las URLs se cachean en
// memoria y se renuevan antes de vencer.

const EXPIRES_IN = 900;
const REFRESH_MARGIN_MS = 60 * 1000;

const cache = new Map();
const failed = new Set();

// La huella del archivo forma parte de la clave: si un registro recibe una
// imagen nueva (una etapa regenerada), se pide una URL firmada del archivo
// nuevo en lugar de reutilizar la del anterior.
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

export function pickFile(map, kind, id, fallback = "", version = "") {
  if (!id) return fallback || "";
  return map[visualKey(kind, id, version)] || fallback || "";
}

function readCache(keys) {
  const out = {};
  keys.forEach((key) => {
    const entry = cache.get(key);
    if (entry?.url) out[key] = entry.url;
  });
  return out;
}

function parseKey(key) {
  const i = key.indexOf(":");
  const rest = key.slice(i + 1);
  const mark = rest.indexOf("~");
  return { kind: key.slice(0, i), id: mark === -1 ? rest : rest.slice(0, mark) };
}

export function useVisualFiles(refs) {
  const keys = useMemo(
    () => [...new Set((refs || []).filter((r) => r && r.id).map((r) => visualKey(r.kind, r.id, r.version)))].sort(),
    [refs],
  );
  const signature = keys.join("|");
  const [map, setMap] = useState(() => readCache(keys));
  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!signature) {
      setMap({});
      return undefined;
    }

    let cancelled = false;
    let timer = null;
    const now = Date.now();
    const pending = keys.filter((key) => {
      if (failed.has(key)) return false;
      const entry = cache.get(key);
      return !entry || entry.expiresAt - now < REFRESH_MARGIN_MS;
    });

    setMap(readCache(keys));

    if (!pending.length) {
      const nextExpiry = keys
        .map((key) => cache.get(key)?.expiresAt)
        .filter(Boolean)
        .sort((a, b) => a - b)[0];
      if (nextExpiry) {
        const delay = Math.max(30000, nextExpiry - Date.now() - REFRESH_MARGIN_MS);
        timer = setTimeout(() => setTick((t) => t + 1), delay);
      }
      return () => { if (timer) clearTimeout(timer); };
    }

    setLoading(true);
    base44.functions
      .invoke("visualStudioArchivo", { refs: pending.map(parseKey) })
      .then((res) => {
        const data = res?.data ?? res;
        const files = data?.files || [];
        const denied = data?.denied || [];
        files.forEach((file) => {
          if (!file?.key || !file?.url) return;
          const ttl = file.expires_in ? file.expires_in * 1000 : null;
          cache.set(file.key, { url: file.url, expiresAt: ttl ? Date.now() + ttl : null });
          failed.delete(file.key);
        });
        pending.forEach((key) => {
          if (files.some((f) => f?.key === key)) return;
          const reason = denied.find((d) => d?.key === key)?.reason;
          // "no_file" no es un fallo definitivo: el registro todavía no tiene
          // archivo y puede recibirlo después. Marcarlo como fallido dejaba la
          // miniatura sin URL hasta recargar la página.
          if (!reason || reason === "no_file") return;
          failed.add(key);
        });
        if (cancelled) return;
        setMap(readCache(keys));
        setLoading(false);
        setTick((t) => t + 1);
      })
      .catch(() => {
        // Error real de red o de la función: se informa y se puede reintentar
        // sin volver a generar nada.
        pending.forEach((key) => failed.add(key));
        if (!cancelled) {
          setLoading(false);
          setTick((t) => t + 1);
        }
      });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [signature, tick]);

  const failedKeys = keys.filter((key) => failed.has(key));

  const retry = () => {
    keys.forEach((key) => failed.delete(key));
    setTick((t) => t + 1);
  };

  return { map, loading, failedKeys, retry };
}