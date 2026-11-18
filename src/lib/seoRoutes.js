// Rutas COMERCIALES indexables, con title y description únicos por página.
// Cualquier ruta que NO esté en este mapa recibe <meta name="robots" content="noindex, nofollow">
// (ver src/components/SeoMetaManager.jsx). Esto saca el backoffice de Google sin tocar rutas ni permisos.

export const COMMERCIAL_SEO = {
  '/': {
    title: 'Mantenimiento del hogar con técnicos certificados | BID Querétaro',
    description:
      'Plomería, electricidad, pintura y más con precio antes de agendar, técnicos verificados y evidencia fotográfica de cada servicio. Cotiza hoy.'
  },
  '/ServiceCatalog': {
    title: 'Servicios de mantenimiento para hogar y negocio | Precios claros | BID',
    description:
      'Consulta nuestro catálogo con precios transparentes: plomería, electricidad, carpintería, pintura, impermeabilización y limpieza en Querétaro.'
  },
  '/ServiceDetail': {
    title: 'Servicio de mantenimiento a domicilio | BID',
    description:
      'Detalle del servicio de mantenimiento con precio claro y técnicos verificados en Querétaro.'
  },
  '/HomeScanLanding': {
    title: 'Home Scan: diagnóstico preventivo de tu hogar con IA | BID',
    description:
      'Escanea tu casa, detecta problemas antes de que crezcan y recibe un plan de mantenimiento con precios claros. Diagnóstico con inteligencia artificial.'
  },
  '/condo/landing': {
    title: 'Mantenimiento para condominios y residenciales | BID',
    description:
      'Un solo proveedor para todas las áreas comunes, con panel para el administrador y evidencia fotográfica de cada servicio.'
  },
  '/bider/register': {
    title: 'Trabaja como técnico de mantenimiento | Únete a BID',
    description:
      'Únete como técnico verificado: trabajos asignados, pago por jornada y una app para gestionar tu día.'
  },
  '/membresia': {
    title: 'Planes de mantenimiento para tu hogar | Desde $299 al mes | BID',
    description:
      'Membresías mensuales sin contrato: revisiones preventivas, descuento en servicios y respuesta prioritaria.'
  },
  '/auth': {
    title: 'Iniciar sesión | BID',
    description: 'Accede a tu cuenta BID para gestionar tus servicios, cotizaciones y pagos.'
  }
};

// Dominio canónico de producción. Todas las URLs indexables (sitemap, canonical,
// Open Graph) deben apuntar aquí y NUNCA al dominio de la plataforma base44.app,
// para evitar contenido duplicado en Google.
export const CANONICAL_BASE = 'https://solucionesintegralesbid.com.mx';

export const DEFAULT_TITLE = 'BID – Soluciones Integrales';
export const DEFAULT_DESCRIPTION =
  'BID Soluciones Integrales — mantenimiento del hogar y negocio en Querétaro.';