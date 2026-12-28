const limit = (value) => Math.min(1, Math.max(0, value));
const ease = (value) => value * value * (3 - 2 * value);
const range = (value, start, end) => limit((value - start) / (end - start));
const dotColumns = (compact) => compact ? 27 : 47;

const flightPaths = [
  { start: .24, side: -1, altitude: -.20 },
  { start: .35, side: 1, altitude: .19 },
  { start: .46, side: -1, altitude: .25 },
  { start: .57, side: 1, altitude: -.27 },
  { start: .68, side: -1, altitude: -.08 },
];

function portraitDots(image, width, height, compact) {
  const columns = dotColumns(compact);
  const rows = Math.round(columns * height / width);
  const sample = document.createElement('canvas');
  sample.width = columns;
  sample.height = rows;
  const context = sample.getContext('2d', { willReadFrequently: true });
  if (!context) return [];
  const scale = Math.max(columns / image.naturalWidth, rows / image.naturalHeight);
  const imageWidth = image.naturalWidth * scale;
  const imageHeight = image.naturalHeight * scale;
  context.drawImage(image, (columns - imageWidth) / 2, (rows - imageHeight) * .22, imageWidth, imageHeight);
  const { data } = context.getImageData(0, 0, columns, rows);
  const palette = new Map();
  const colorStep = compact ? 34 : 19;

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const pixel = (y * columns + x) * 4;
      if (data[pixel + 3] < 95 || y / rows > .95) continue;
      const sourceX = x / columns;
      const sourceY = y / rows;
      const jitter = ((x * 1723 + y * 983 + x * y * 169) % 787) / 787;
      const light = (data[pixel] + data[pixel + 1] + data[pixel + 2]) / 3;
      const color = [0, 1, 2].map((channel) => {
        const value = light * .23 + data[pixel + channel] * .77;
        return Math.min(255, Math.round(value / colorStep) * colorStep + 8);
      }).join(',');
      if (!palette.has(color)) palette.set(color, []);
      palette.get(color).push({
        x: sourceX + (jitter - .5) / columns,
        y: sourceY,
        vx: (sourceX - .43) * 1.38 + (jitter - .38) * .76,
        vy: (sourceY - .58) * .61 - jitter * .55,
        size: .54 + jitter * .56,
      });
    }
  }
  return palette;
}

export function mountHeroFlight(hero, studio, reducedMotion) {
  const photo = studio.querySelector('.hero-portrait img');
  const canvas = studio.querySelector('.portrait-particles');
  const context = canvas.getContext('2d');
  const screens = studio.querySelector('.hero-screens');
  const sculpture = studio.querySelector('#sculpture');
  const flight = hero.querySelector('.hero-flight');
  const trails = flight.querySelector('.flight-trails');
  const intro = [...hero.querySelectorAll('.hero-content > :is(.eyebrow, h1, .hero-intro)')];
  const panels = [...flight.querySelectorAll('.flight-panel')];
  let geometry;
  let dots;
  let progress = 0;
  let lastProgress = -1;
  let particleFrame = false;
  let lastBurst = -1;

  function draw(value) {
    progress = value;
    if (!geometry || value === lastProgress) return;
    lastProgress = value;
    const { width, height, compact, photoWidth, photoHeight, canvasWidth, canvasHeight } = geometry;
    const photoBlend = dots?.size ? ease(range(value, .07, .28)) : 0;
    photo.style.opacity = photoBlend ? (1 - photoBlend).toFixed(3) : '';
    const original = 1 - ease(range(value, .16, .41));
    screens.style.opacity = original < 1 ? original.toFixed(3) : '';
    sculpture.style.opacity = original < 1 ? (original * .24).toFixed(3) : '';

    const trailOpacity = ease(range(value, .23, .47)) * (1 - ease(range(value, .78, 1)));
    const textOpacity = 1 - ease(range(value, .23, .52)) * .93;
    for (const element of intro) element.style.opacity = textOpacity < 1 ? textOpacity.toFixed(3) : '';
    trails.style.opacity = trailOpacity.toFixed(3);
    if (trailOpacity > 0) trails.style.transform = 'scale(' + (.82 + value * .72).toFixed(3) + ')';

    for (const [index, panel] of panels.entries()) {
      const path = flightPaths[index];
      const phase = range(value, path.start, path.start + .30);
      const opacity = ease(range(phase, 0, .2)) * (1 - ease(range(phase, .72, 1)));
      if (!opacity) {
        if (panel.style.opacity !== '0') panel.style.opacity = '0';
        continue;
      }
      const distance = phase ** 1.7;
      const x = path.side * width * (.035 + phase ** 3 * .66);
      const y = height * path.altitude * (.43 + distance * .85);
      const z = compact ? -320 + distance * 630 : -520 + distance * 1030;
      panel.style.opacity = opacity.toFixed(3);
      panel.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,' + z.toFixed(1) +
        'px) rotateY(' + (-path.side * (18 + phase * 24)).toFixed(1) + 'deg) rotateZ(' + (path.side * 9) + 'deg)';
    }

    const dotOpacity = photoBlend * (1 - ease(range(value, .55, .93)));
    if (!dotOpacity) {
      if (particleFrame) {
        context.clearRect(0, 0, canvasWidth, canvasHeight);
        canvas.style.opacity = '';
        particleFrame = false;
        lastBurst = -1;
      }
      return;
    }

    const phase = range(value, .12, .90);
    const burst = (compact ? Math.round(phase * 46) / 46 : phase) ** 1.42;
    canvas.style.opacity = dotOpacity.toFixed(3);
    if (particleFrame && burst === lastBurst) return;
    lastBurst = burst;
    const size = photoWidth / dotColumns(compact);
    const originX = (canvasWidth - photoWidth) / 2;
    const originY = (canvasHeight - photoHeight) / 2;
    context.clearRect(0, 0, canvasWidth, canvasHeight);
    for (const [color, group] of dots) {
      context.fillStyle = 'rgb(' + color + ')';
      context.beginPath();
      for (const dot of group) {
        const x = originX + photoWidth * (dot.x + dot.vx * burst);
        const y = originY + photoHeight * (dot.y + dot.vy * burst);
        const radius = Math.max(.65, size * dot.size * (1 - burst * .66));
        context.rect(x, y, radius, radius);
      }
      context.fill();
    }
    particleFrame = true;
  }

  function measure() {
    if (reducedMotion.matches) return;
    const width = hero.clientWidth;
    const height = hero.clientHeight;
    const compact = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
    const photoWidth = photo.clientWidth;
    const photoHeight = photo.clientHeight;
    const canvasWidth = canvas.clientWidth;
    const canvasHeight = canvas.clientHeight;
    if (!width || !height || !photoWidth || !photoHeight || !canvasWidth || !canvasHeight) return;
    const regenerate = !geometry || geometry.photoWidth !== photoWidth || geometry.photoHeight !== photoHeight ||
      geometry.compact !== compact || (!dots && photo.naturalWidth);
    geometry = { width, height, photoWidth, photoHeight, canvasWidth, canvasHeight, compact };
    if (context) {
      const density = Math.min(devicePixelRatio, compact ? .82 : 1.25);
      const pixelsWide = Math.round(canvasWidth * density);
      const pixelsHigh = Math.round(canvasHeight * density);
      if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
        canvas.width = pixelsWide;
        canvas.height = pixelsHigh;
        context.setTransform(density, 0, 0, density, 0, 0);
      }
      if (regenerate && photo.complete && photo.naturalWidth) {
        try {
          dots = portraitDots(photo, photoWidth, photoHeight, compact);
        } catch {
          dots = undefined;
        }
      }
    }
    lastProgress = -1;
    lastBurst = -1;
    draw(progress);
  }

  photo.addEventListener('load', () => {
    dots = undefined;
    measure();
  });
  new ResizeObserver(measure).observe(hero);
  reducedMotion.addEventListener('change', measure);
  measure();

  return {
    draw,
    reset() {
      draw(0);
      lastProgress = -1;
    },
  };
}
