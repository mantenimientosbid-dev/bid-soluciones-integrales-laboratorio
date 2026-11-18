import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { COMMERCIAL_SEO, DEFAULT_TITLE, DEFAULT_DESCRIPTION, CANONICAL_BASE } from '@/lib/seoRoutes';

// Garantiza (o actualiza) una meta tag por nombre.
function upsertMeta(name, content) {
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMeta(name) {
  const el = document.querySelector(`meta[name="${name}"]`);
  if (el) el.remove();
}

// Garantiza (o actualiza) la etiqueta <link rel="canonical"> apuntando al dominio
// canónico de producción. Evita que Google indexe el dominio base44.app como sitio
// aparte y previene contenido duplicado.
function upsertCanonical(path) {
  const href = `${CANONICAL_BASE}${path || '/'}`;
  let el = document.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

// Host canónico de producción. Cualquier otro host (incluido el de la plataforma
// base44.app) se considera "no indexable" para evitar contenido duplicado en Google.
const CANONICAL_HOST = 'solucionesintegralesbid.com.mx';

function isCanonicalHost() {
  try {
    return window.location.hostname === CANONICAL_HOST;
  } catch {
    return false;
  }
}

/**
 * SeoMetaManager — ajusta title, description, canonical y robots por ruta.
 *  - La etiqueta canonical SIEMPRE apunta a https://solucionesintegralesbid.com.mx,
 *    sin importar por qué dominio se esté sirviendo la página.
 *  - Si la petición llega por un host distinto al canónico (p.ej. base44.app),
 *    se fuerza <meta name="robots" content="noindex, nofollow"> en TODAS las rutas
 *    (incluso las comerciales), para que Google no indexe el dominio de la plataforma.
 *  - En el dominio canónico: rutas comerciales indexables; el resto noindex.
 * No cambia rutas, permisos ni funcionalidad; solo metadatos del documento.
 */
export default function SeoMetaManager() {
  const location = useLocation();

  useEffect(() => {
    const raw = location.pathname || '/';
    // Normaliza trailing slash (excepto raíz).
    const path = raw.length > 1 && raw.endsWith('/') ? raw.slice(0, -1) : raw;

    // Canonical siempre al dominio real, sin importar el host actual.
    upsertCanonical(path);

    const seo = COMMERCIAL_SEO[path];
    const onCanonical = isCanonicalHost();

    if (seo) {
      document.title = seo.title;
      upsertMeta('description', seo.description);
    } else {
      document.title = DEFAULT_TITLE;
      upsertMeta('description', DEFAULT_DESCRIPTION);
    }

    // Solo el dominio canónico puede ser indexable (y solo en rutas comerciales).
    // Cualquier otro host (base44.app) → noindex siempre.
    if (onCanonical && seo) {
      removeMeta('robots'); // indexable por defecto (index, follow)
    } else {
      upsertMeta('robots', 'noindex, nofollow');
    }
  }, [location.pathname]);

  return null;
}