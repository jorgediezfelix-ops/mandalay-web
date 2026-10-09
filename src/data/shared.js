// Datos que no cambian entre idiomas (coordenadas, códigos, categorías).

// Códigos IATA reales de cada ciudad (ruta preliminar del MANDALAY TOUR 2026).
export const TOUR_CITIES = [
  { code: 'MEX', lat: 19.4326, lon: -99.1332, dx: 14, dy: -12 },
  { code: 'CVJ', lat: 18.9186, lon: -99.2342, dx: -14, dy: 26, anchor: 'end' },
  { code: 'PBC', lat: 19.0414, lon: -98.2063, dx: 14, dy: 20 },
  { code: 'QRO', lat: 20.5888, lon: -100.3899, dx: 14, dy: -12 },
  { code: 'GDL', lat: 20.6597, lon: -103.3496, dx: -14, dy: -12, anchor: 'end' },
  { code: 'MTY', lat: 25.6866, lon: -100.3161, dx: 14, dy: -12 },
  { code: 'TQO', lat: 20.2114, lon: -87.4654, dx: -14, dy: 26, anchor: 'end' },
  { code: 'MID', lat: 20.9674, lon: -89.5926, dx: -14, dy: -14, anchor: 'end' },
];

// 05.04–05.11 — disciplinas del visualizador de producción (en el orden del sitio).
export const PRODUCTION_IDS = ['audio', 'lighting', 'video', 'visuals', 'rigging', 'power', 'fx', 'streaming'];

// 12.02 — áreas del router de contacto (valores de ?area=). Los campos de cada una están en content/forms.mjs.
export const CONTACT_TYPES = ['booking', 'representacion', 'eventos', 'tours', 'produccion', 'renta', 'experiencias', 'paquetes', 'demos', 'media', 'patrocinios', 'venues', 'empleo', 'general'];
