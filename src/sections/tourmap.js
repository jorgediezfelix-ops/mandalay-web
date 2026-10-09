// Pure SVG builder for the tour routing map (runs in Node at build time).
// Equirectangular projection with a cos(21°) correction around central Mexico.

const LON = [-105.5, -86.5];
const LAT = [17.5, 26.5];
const K = 56.4; // px per degree of latitude
const COS = Math.cos((21 * Math.PI) / 180);
export const MAP_W = Math.round((LON[1] - LON[0]) * K * COS);
export const MAP_H = Math.round((LAT[1] - LAT[0]) * K);
const project = (lat, lon) => [+((lon - LON[0]) * K * COS).toFixed(1), +((LAT[1] - lat) * K).toFixed(1)];

export function tourMapSVG(cities, names, labels) {
  const pts = cities.map((c) => project(c.lat, c.lon));
  let grid = '';
  for (let lon = Math.ceil(LON[0]); lon <= LON[1]; lon++) {
    const [x] = project(0, lon);
    const major = lon % 5 === 0;
    grid += `<line x1="${x}" y1="0" x2="${x}" y2="${MAP_H}" class="map__grid${major ? ' map__grid--major' : ''}"/>`;
    if (major) grid += `<text x="${x + 6}" y="${MAP_H - 8}" class="map__deg">${Math.abs(lon)}°W</text>`;
  }
  for (let lat = Math.ceil(LAT[0]); lat <= LAT[1]; lat++) {
    const [, y] = project(lat, 0);
    const major = lat % 5 === 0;
    grid += `<line x1="0" y1="${y}" x2="${MAP_W}" y2="${y}" class="map__grid${major ? ' map__grid--major' : ''}"/>`;
    if (major) grid += `<text x="6" y="${y - 6}" class="map__deg">${lat}°N</text>`;
  }
  const [gx, gy] = project(23.6, -93.8);
  const [px, py] = project(17.9, -104.9);
  grid += `<text x="${gx}" y="${gy}" class="map__sea">${labels.gulf}</text>`;
  grid += `<text x="${px}" y="${py}" class="map__sea">${labels.pacific}</text>`;

  let arcs = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const d = Math.hypot(x2 - x1, y2 - y1) || 1;
    const bend = Math.min(140, d * 0.32);
    const cx = ((x1 + x2) / 2 - ((y2 - y1) / d) * bend).toFixed(1);
    const cy = ((y1 + y2) / 2 + ((x2 - x1) / d) * bend).toFixed(1);
    arcs += `<path class="map__arc" d="M${x1},${y1} Q${cx},${cy} ${x2},${y2}"/>`;
  }

  const dots = cities
    .map((c, i) => {
      const [x, y] = pts[i];
      return `<g class="map__city" data-city="${i}"><title>${names[c.code]}</title><circle class="map__pulse" cx="${x}" cy="${y}" r="5"/><circle class="map__dot" cx="${x}" cy="${y}" r="4.5"/><text class="map__label" x="${x + c.dx}" y="${y + c.dy}" text-anchor="${c.anchor || 'start'}">${String(i + 1).padStart(2, '0')} ${c.code}</text></g>`;
    })
    .join('');

  return `<g class="map__bg">${grid}</g><g class="map__arcs">${arcs}</g>${dots}`;
}
