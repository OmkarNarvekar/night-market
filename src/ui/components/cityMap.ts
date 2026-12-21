import type { Content, RunState } from '../../core/types';
import { esc } from '../dom';

/**
 * The city map as a single SVG: water, a street grid, and one glowing node per
 * district. Pure function of state, so it can be re-rendered any time.
 */
export function cityMapSvg(state: RunState, content: Content, selected: string | null): string {
  const nodes = content.districts
    .map((d) => {
      const here = d.id === state.district;
      const sel = d.id === selected;
      const news = state.effects.find((e) => e.district === d.id && !e.local);
      const badge = news
        ? `<g class="map-badge ${news.kind}" transform="translate(${d.x + 22} ${d.y - 26})"><circle r="9"/><text y="4" text-anchor="middle">${news.kind === 'spike' ? '▲' : '▼'}</text></g>`
        : '';
      return `
      <g class="map-node${here ? ' here' : ''}${sel ? ' selected' : ''}" data-district="${d.id}" style="--c:${d.color}" tabindex="0" role="button" aria-label="${esc(d.name)}">
        <circle class="hit" cx="${d.x}" cy="${d.y}" r="40"/>
        <circle class="halo" cx="${d.x}" cy="${d.y}" r="30"/>
        <circle class="ring" cx="${d.x}" cy="${d.y}" r="18"/>
        ${here ? `<circle class="pulse" cx="${d.x}" cy="${d.y}" r="18"/>` : ''}
        <circle class="dot" cx="${d.x}" cy="${d.y}" r="${here ? 7 : 5}"/>
        <text class="label" x="${d.x}" y="${d.y + 40}" text-anchor="middle">${esc(d.name.toUpperCase())}</text>
        ${here ? `<text class="you" x="${d.x}" y="${d.y - 26}" text-anchor="middle">YOU</text>` : ''}
        ${badge}
      </g>`;
    })
    .join('');

  // streets: faint lines from each district to its two nearest neighbours
  const streets = new Set<string>();
  for (const a of content.districts) {
    const near = content.districts
      .filter((b) => b.id !== a.id)
      .sort((p, q) => Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y))
      .slice(0, 2);
    for (const b of near) {
      const key = [a.id, b.id].sort().join('-');
      if (!streets.has(key)) streets.add(key);
    }
  }
  const streetLines = [...streets]
    .map((k) => {
      const [a, b] = k.split('-').map((id) => content.districts.find((d) => d.id === id)!);
      const mx = (a.x + b.x) / 2 + (a.y - b.y) * 0.12;
      const my = (a.y + b.y) / 2 + (b.x - a.x) * 0.12;
      return `<path d="M${a.x} ${a.y} Q${mx} ${my} ${b.x} ${b.y}"/>`;
    })
    .join('');

  return `
  <svg class="city-map" viewBox="0 0 360 500" preserveAspectRatio="xMidYMid meet" aria-label="Map of Grimm City">
    <defs>
      <pattern id="blocks" width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(-8)">
        <rect x="2" y="2" width="14" height="14" rx="2"/>
      </pattern>
    </defs>
    <rect class="map-ground" x="-600" y="-400" width="1560" height="1300"/>
    <rect class="map-blocks" x="-600" y="-400" width="1560" height="1300" fill="url(#blocks)"/>
    <path class="map-sea" d="M-600 410 L 0 410 C 40 400, 80 440, 110 470 L 130 900 L -600 900 Z"/>
    <path class="map-river" d="M900 -120 C 560 -60, 420 20, 372 40 C 300 90, 230 70, 200 120 S 150 210, 120 250 S 60 330, 40 420"/>
    <path class="map-river-glint" d="M900 -120 C 560 -60, 420 20, 372 40 C 300 90, 230 70, 200 120 S 150 210, 120 250 S 60 330, 40 420"/>
    <g class="map-streets">${streetLines}</g>
    ${nodes}
  </svg>`;
}
