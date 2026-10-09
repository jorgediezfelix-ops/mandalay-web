// MANDALAY — configuración del sitio (la usan el navegador y el generador `npm run build`).
// Todo lo vacío se oculta automáticamente. Después de editar, corre `npm run build`.

export const CONFIG = {
  // Dominio final con https y sin "/" al final, p. ej. 'https://mandalay.mx'.
  // Activa canonical, hreflang, og:url, sitemap.xml y el JSON-LD completo.
  siteUrl: "https://kinvitalgroup.com/mandalay-web",

  // Datos del responsable (obligatorios antes de publicar: LFPDPPP art. 15 y LFPC art. 76 Bis).
  company: {
    brand: 'MANDALAY',
    legalName: '', // Razón social, p. ej. 'Mandalay Entertainment, S.A. de C.V.'
    rfc: '',
    address: '', // Calle, número, colonia, C.P.
    city: 'Cuernavaca, Morelos, México',
    phone: '', // +52 777 000 0000
    email: '', // contacto@dominio
    privacyEmail: '', // privacidad@dominio (derechos ARCO)
  },

  // WhatsApp Business: 52 + 10 dígitos, sin espacios. Vacío = no se muestra.
  whatsapp: '',

  // Promesa de respuesta. Déjalo vacío si todavía no puedes garantizarla.
  responseTime: '', // p. ej. '24 h hábiles' / '24 business hours'
  responseTimeEn: '',

  // Formulario: endpoint que recibe JSON por POST (Formspree, Basin, API propia…).
  // Si solo hay `email`, se abre la app de correo. Sin ninguno, el formulario avisa que no está conectado.
  formEndpoint: '',
  email: '',

  // 12.13 — correos directos por área (vacío = el enlace lleva al formulario de esa área).
  emails: { general: '', booking: '', production: '', media: '', partnerships: '' },
  privacyVersion: '2026-10',

  // Redes (solo https). Las vacías aparecen como "Pronto".
  social: [
    ['Facebook', 'https://www.facebook.com/MANDALAY.LABEL'],
    ['Instagram', ''],
    ['TikTok', ''],
    ['YouTube', ''],
    ['Spotify', ''],
    ['SoundCloud', ''],
  ],

  // Fotos del hero (horizontales ≥ 2400 px ideal). Vacío → escenas generativas.
  heroImages: ['/mandalay-web/assets/img/hero-production-arena.png'],

  // Fotos de divisiones: `full` = original, `thumb` = versión ligera 600×750 en gris.
  // Label y Media usan recortes del hero hasta que lleguen sus fotos.
  divisionImages: {
    artists: { full: '/mandalay-web/assets/img/hero-01.webp', thumb: '/mandalay-web/assets/img/thumbs/hero-01.webp' },
    booking: { full: '/mandalay-web/assets/img/div-booking.webp', thumb: '/mandalay-web/assets/img/thumbs/div-booking.webp' },
    events: { full: '/mandalay-web/assets/img/div-events.webp', thumb: '/mandalay-web/assets/img/thumbs/div-events.webp' },
    tours: { full: '/mandalay-web/assets/img/div-tours.webp', thumb: '/mandalay-web/assets/img/thumbs/div-tours.webp' },
    production: { full: '/mandalay-web/assets/img/div-production.webp', thumb: '/mandalay-web/assets/img/thumbs/div-production.webp' },
    rentals: { full: '/mandalay-web/assets/img/div-rentals.webp', thumb: '/mandalay-web/assets/img/thumbs/div-rentals.webp' },
    experiences: { full: '/mandalay-web/assets/img/div-experiences.webp', thumb: '/mandalay-web/assets/img/thumbs/div-experiences.webp' },
    packages: { full: '/mandalay-web/assets/img/hero-02.webp', thumb: '/mandalay-web/assets/img/thumbs/hero-02.webp' },
    label: { full: '/mandalay-web/assets/img/hero-03.webp', thumb: '/mandalay-web/assets/img/thumbs/hero-03.webp' },
    media: { full: '/mandalay-web/assets/img/hero-01.webp', thumb: '/mandalay-web/assets/img/thumbs/hero-01.webp' },
  },

  // Imagen de cabecera de cada subpágina (vacío = cabecera solo tipográfica).
  pageImages: {
    artists: '',
    booking: '/mandalay-web/assets/img/div-booking.webp',
    events: '/mandalay-web/assets/img/div-events.webp',
    tours: '/mandalay-web/assets/img/div-tours.webp',
    production: '/mandalay-web/assets/img/div-production.webp',
    rentals: '/mandalay-web/assets/img/div-rentals.webp',
    experiences: '/mandalay-web/assets/img/div-experiences.webp',
    packages: '',
    label: '/mandalay-web/assets/img/hero-03.webp',
    media: '/mandalay-web/assets/img/hero-01.webp',
    about: '/mandalay-web/assets/img/hero-02.webp',
    contact: '',
  },

  // Reels en video (MP4 o WebM en public/assets/video/). Vacío = foto fija.
  reels: { production: '' },

  // Tempo del motor de audio generativo (botón "Sonido").
  bpm: 124,
};

// Origen del endpoint del formulario, para la Content-Security-Policy.
export const formOrigin = () => {
  try {
    return CONFIG.formEndpoint ? new URL(CONFIG.formEndpoint).origin : '';
  } catch {
    return '';
  }
};
