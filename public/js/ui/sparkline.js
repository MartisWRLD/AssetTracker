import { sparklinePoints } from '../lib/markets.js';

const SVG = 'http://www.w3.org/2000/svg';
const WIDTH = 96;
const HEIGHT = 28;

// Purely decorative: the table states the same trend as a percentage next to it.
export function sparkline(values) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'sparkline');
  svg.setAttribute('viewBox', `0 0 ${WIDTH} ${HEIGHT}`);
  svg.setAttribute('width', WIDTH);
  svg.setAttribute('height', HEIGHT);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');

  const line = document.createElementNS(SVG, 'polyline');
  line.setAttribute('points', sparklinePoints(values, WIDTH, HEIGHT));
  svg.append(line);
  return svg;
}
