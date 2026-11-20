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

export const visualKey = (kind, id) => `${kind}:${id}`;

export function pickFile(map, kind, id, fallback = "") {
  if (!id) return fallback || "";
  return map[visualKey(kind, id)] || fallback || "";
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
  return { kind: key.slice(0, i), id: key.slice(i + 1) };
}

export function useVisualFiles(refs) {
  const keys = useMemo(
    () => [...new Set((refs || []).filter((r) => r && r.id).map((r) => visualKey(r.kind, r.id)))].sort(),
    [refs],
  );
  const keyStr = keys.join("|");
  const [map, setMap] = useState(() => readCache(keys));
  const [tick, setTick] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!keyStr) {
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
        files.forEach((file) => {
          if (!file?.key || !file?.url) return;
          const ttl = file.expires_in ? file.expires_in * 1000 : null;
          cache.set(file.key, { url: file.url, expiresAt: ttl ? Date.now() + ttl : null });
          failed.delete(file.key);
        });
        pending.forEach((key) => {
          if (!files.some((f) => f?.key === key)) failed.add(key);
        });
        if (cancelled) return;
        setMap(readCache(keys));
        setLoading(false);
        setTick((t) => t + 1);
      })
      .catch(() => {
        pending.forEach((key) => failed.add(key));
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [keyStr, tick]);

  return { map, loading };
}