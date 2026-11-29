import DOMPurify from './vendor/sanitizer.js';

// The graph extractor runs in the page's MAIN world. Revalidate its output
// inside the extension before admitting any nodes to the rendering document.
const tags = 'div span img svg g path rect circle ellipse line polyline polygon text tspan defs marker symbol use linearGradient radialGradient stop clipPath mask pattern filter feGaussianBlur feOffset feMerge feMergeNode feColorMatrix feFlood feComposite image'.split(' ');
const attrs = 'id style src alt href d x y x1 y1 x2 y2 cx cy r rx ry width height points viewBox preserveAspectRatio transform pathLength markerWidth markerHeight markerUnits orient refX refY gradientUnits gradientTransform spreadMethod offset stop-color stop-opacity patternUnits patternContentUnits patternTransform clipPathUnits maskUnits maskContentUnits fill-rule clip-rule vector-effect text-anchor dominant-baseline dx dy stdDeviation in in2 result operator values type flood-color flood-opacity'.split(' ');
const raster = /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[a-z\d+/=]+$/i;
const fragment = /^#[^\s"'()<>]+$/;
export function workflowMarkup(graph) {
  if (typeof graph.html !== 'string' || graph.html.length > 46000000 ||
      ![graph.width, graph.height].every(n => Number.isSafeInteger(n) && n > 0 && n <= 1000000))
    throw Error('The workflow returned invalid drawing data.');
  const clean = DOMPurify.sanitize(graph.html, {
    ALLOWED_TAGS:tags, ALLOWED_ATTR:attrs, ALLOW_DATA_ATTR:false, ALLOW_ARIA_ATTR:false,
    RETURN_DOM_FRAGMENT:true
  });
  for (const el of clean.querySelectorAll('*')) {
    if (el.hasAttribute('href') && !(el.localName === 'use' && fragment.test(el.getAttribute('href'))))
      el.removeAttribute('href');
    if (el.hasAttribute('src') && !(el.localName === 'img' && raster.test(el.getAttribute('src'))))
      el.removeAttribute('src');
    if (!el.hasAttribute('style')) continue;
    for (const prop of Array.from(el.style)) {
      const value = el.style.getPropertyValue(prop);
      const refs = [...value.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)];
      if (prop.startsWith('--') || /(?:image-set|image|var|attr|paint|src)\s*\(|\\/i.test(value) ||
          refs.some(([, , url]) => !fragment.test(url) && !raster.test(url) && !/^data:image\/svg\+xml[,;]/i.test(url)))
        el.style.removeProperty(prop);
    }
  }
  return clean;
}
