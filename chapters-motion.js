const frameCount = 169;
const timeStep = 1 / 60;
const limit = (value) => Math.min(1, Math.max(0, value));

function keepInTray(ball, width, height) {
  if (ball.x < ball.radius) {
    ball.x = ball.radius;
    ball.vx = Math.abs(ball.vx) * .7;
  } else if (ball.x > width - ball.radius) {
    ball.x = width - ball.radius;
    ball.vx = -Math.abs(ball.vx) * .7;
  }

  if (ball.y > height - ball.radius) {
    ball.y = height - ball.radius;
    ball.vy = ball.vy > 42 ? -ball.vy * .66 : 0;
    ball.vx *= .91;
  }
}

function bouncePair(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  const overlap = a.radius + b.radius - distance;
  if (overlap <= 0) return;

  const nx = distance === 0 ? 1 : dx / distance;
  const ny = distance === 0 ? 0 : dy / distance;
  const push = overlap / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;

  const closingSpeed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (closingSpeed >= 0) return;
  const impact = closingSpeed * -.76;
  a.vx -= nx * impact;
  a.vy -= ny * impact;
  b.vx += nx * impact;
  b.vy += ny * impact;
}

function simulateDrop(radii, width, height) {
  const positions = new Float32Array(frameCount * radii.length * 2);
  const gravity = Math.max(1000, height * 5.2);
  const spacing = Math.max(...radii) * 2 + 6;
  const columns = Math.max(1, Math.min(radii.length, Math.floor(width / spacing)));
  const lastRow = Math.floor((radii.length - 1) / columns);
  const balls = radii.map((radius, index) => {
    const row = Math.floor(index / columns);
    const column = index % columns;
    return {
      radius,
      x: width * (column + .5) / columns,
      y: Math.min(height - radius, radius + 8 + row * spacing),
      startFrame: (lastRow - row) * 10 + column * 2,
      vx: (index % 2 === 0 ? 1 : -1) * (32 + index * 5),
      vy: 0,
    };
  });

  // Sample a fixed-step simulation so the same scroll position always gives the same frame.
  for (let frame = 0; frame < frameCount; frame++) {
    balls.forEach((ball, index) => {
      const slot = (frame * balls.length + index) * 2;
      positions[slot] = ball.x - ball.radius;
      positions[slot + 1] = ball.y - ball.radius;
      if (frame < ball.startFrame) return;
      ball.vy += gravity * timeStep;
      ball.x += ball.vx * timeStep;
      ball.y += ball.vy * timeStep;
    });

    for (let pass = 0; pass < 4; pass++) {
      balls.forEach((ball, index) => {
        for (let other = index + 1; other < balls.length; other++) bouncePair(ball, balls[other]);
      });
      balls.forEach((ball) => keepInTray(ball, width, height));
    }
  }

  return positions;
}

export function mountToolkit(tray, requestUpdate) {
  const items = [...tray.children];
  let positions;
  let geometry;
  let previousFrame = -1;

  function measure() {
    const width = tray.clientWidth;
    const height = tray.clientHeight;
    const radii = items.map((item) => item.offsetWidth / 2);
    const signature = [width, height, ...radii].join('/');
    if (signature === geometry || !width || !height) return;
    geometry = signature;
    positions = simulateDrop(radii, width, height - 4);
    previousFrame = -1;
  }

  const observer = new ResizeObserver(() => {
    if (!tray.closest('.scroll-scenes')) return;
    measure();
    requestUpdate();
  });
  observer.observe(tray);

  return (progress) => {
    if (!positions) measure();
    if (!positions) return;
    const playhead = limit(progress / .77) * (frameCount - 1);
    if (previousFrame === playhead) return;
    previousFrame = playhead;
    const frame = Math.floor(playhead);
    const blend = playhead - frame;
    const last = Math.min(frame + 1, frameCount - 1);

    items.forEach((item, index) => {
      const current = (frame * items.length + index) * 2;
      const next = (last * items.length + index) * 2;
      const x = positions[current] + (positions[next] - positions[current]) * blend;
      const y = positions[current + 1] + (positions[next + 1] - positions[current + 1]) * blend;
      item.style.setProperty('--fall-x', x.toFixed(2) + 'px');
      item.style.setProperty('--fall-y', y.toFixed(2) + 'px');
    });
  };
}

export function mountJourney(section) {
  const milestones = [...section.querySelectorAll('.milestones li')];
  const display = section.querySelector('.journey-year');
  const caption = section.querySelector('.journey-caption');
  let current = -1;

  return (motion = true) => {
    const viewport = window.innerHeight;
    const line = viewport * .65;
    const stops = milestones.map((milestone) => {
      const title = milestone.querySelector('h3').getBoundingClientRect();
      return title.top + title.height / 2;
    });

    let progress = 0;
    for (let index = 1; index < stops.length; index++) {
      progress += limit((line - stops[index - 1]) / Math.max(1, stops[index] - stops[index - 1]));
    }
    const next = motion ? Math.round(progress) : 0;
    section.style.setProperty('--journey-angle', (progress / (stops.length - 1)) * 270 + 'deg');
    if (motion && next === current && milestones[next].hasAttribute('aria-current')) return;

    current = next;
    milestones.forEach((milestone, index) => {
      if (motion && index === next) milestone.setAttribute('aria-current', 'step');
      else milestone.removeAttribute('aria-current');
    });
    display.textContent = milestones[next].dataset.dial;
    caption.textContent = milestones[next].dataset.caption;
    if (motion && section.getBoundingClientRect().top < viewport && section.getBoundingClientRect().bottom > 0) {
      display.getAnimations().forEach((animation) => animation.cancel());
      display.animate([
        { opacity: .2, transform: 'translateY(10px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 240, easing: 'ease-out' });
    }
  };
}

export function mountRecognition(section) {
  const list = section.querySelector('.credentials');
  const rows = [...list.children];
  const count = section.querySelector('.recognition-count');
  const rowProgress = rows.map(() => -1);
  let current = -1;

  return (motion = true) => {
    const top = list.getBoundingClientRect().top;
    const revealLine = window.innerHeight * .78;
    let revealed = 0;

    rows.forEach((row, index) => {
      const distance = revealLine - top - row.offsetTop;
      const amount = motion ? limit(distance / Math.min(58, row.offsetHeight * .68)) : 1;
      if (amount !== rowProgress[index]) {
        rowProgress[index] = amount;
        row.style.setProperty('--credential-progress', amount);
      }
      if (amount >= .66) revealed++;
    });

    if (revealed === current) return;
    rows[current - 1]?.classList.remove('credential-current');
    current = revealed;
    if (motion) rows[current - 1]?.classList.add('credential-current');
    count.textContent = String(current).padStart(2, '0');
    section.style.setProperty('--recognition-progress', current / rows.length);
  };
}

export function mountClosing(section) {
  const email = section.querySelector('.contact-email');
  const copy = section.querySelector('.contact-copy');
  const status = section.querySelector('.contact-status');
  let progress = -1;

  if (navigator.clipboard?.writeText) {
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(email.getAttribute('href').slice('mailto:'.length));
        status.textContent = 'Email address copied.';
      } catch {
        status.textContent = 'Copy failed. You can select the email address above.';
      }
    });
  }

  return (motion = true) => {
    const viewport = window.innerHeight;
    const top = section.getBoundingClientRect().top;
    const next = motion ? limit((viewport * .86 - top) / (viewport * .32)) : 1;
    if (next === progress) return;
    progress = next;
    section.style.setProperty('--closing-progress', progress);
  };
}
