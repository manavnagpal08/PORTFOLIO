const frameCount = 169;
const timeStep = 1 / 60;
const limit = (value) => Math.min(1, Math.max(0, value));

export function mountSceneTransitions(main) {
  const transitions = [...main.querySelectorAll('.scene-bridge')].map((bridge) => ({
    bridge,
    heading: bridge.nextElementSibling.querySelector('[data-scene-intro]'),
    previous: -1,
    previousHeading: -1,
  }));
  const soften = (progress) => progress * progress * (3 - 2 * progress);

  function measure(y) {
    for (const transition of transitions) {
      const { top, height } = transition.bridge.getBoundingClientRect();
      transition.top = top + y;
      transition.height = height;
    }
  }

  function draw(y, viewport, pageHeight) {
    const remaining = pageHeight - y - viewport;
    for (const transition of transitions) {
      const { bridge, heading, height } = transition;
      const top = transition.top - y;
      const traveled = viewport * .94 - top;
      const travel = Math.max(1, Math.min(viewport * .83 + height, traveled + remaining));
      const position = limit(traveled / travel);
      if (position !== transition.previous) {
        transition.previous = position;
        bridge.style.setProperty('--bridge-position', soften(position).toFixed(3));
        bridge.style.setProperty('--bridge-light', soften(1 - Math.abs(position * 2 - 1)).toFixed(3));
      }
      if (!heading) continue;

      const arrival = soften(limit((viewport * .84 - top - height) / (viewport * .50)));
      if (arrival !== transition.previousHeading) {
        transition.previousHeading = arrival;
        heading.style.setProperty('--scene-arrival', arrival.toFixed(3));
      }
    }
  }

  return { measure, draw };
}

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

export function mountToolkit(tray, requestUpdate, reducedMotion) {
  const items = [...tray.children];
  const display = tray.closest('.toolkit-display');
  const name = display.querySelector('.toolkit-readout-name');
  const example = display.querySelector('.toolkit-readout-example');
  let positions;
  let geometry;
  let needsMeasure = true;
  let previousFrame = -1;
  let selected;

  function selectSkill(button) {
    if (selected === button) return;
    selected?.setAttribute('aria-pressed', 'false');
    selected = button;
    button.setAttribute('aria-pressed', 'true');
    name.textContent = button.textContent;
    example.textContent = button.parentElement.dataset.example;
    display.dataset.activeSkill = button.parentElement.dataset.skill;
  }

  tray.classList.add('is-interactive');
  for (const item of items) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = item.textContent;
    button.setAttribute('aria-pressed', 'false');
    item.replaceChildren(button);
    let drag;

    function endDrag() {
      drag = undefined;
      item.classList.remove('is-dragging');
      item.style.removeProperty('--drag-x');
      item.style.removeProperty('--drag-y');
    }

    button.addEventListener('click', () => selectSkill(button));
    item.addEventListener('pointerdown', (event) => {
      if (reducedMotion.matches || !event.isPrimary || event.button !== 0) return;
      drag = { x: event.clientX, y: event.clientY, pointer: event.pointerId };
    });
    item.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.pointer) return;
      const x = event.clientX - drag.x;
      const y = event.clientY - drag.y;
      if (!item.hasPointerCapture(event.pointerId)) {
        if (Math.hypot(x, y) < 6) return;
        item.setPointerCapture(event.pointerId);
        item.classList.add('is-dragging');
      }
      item.style.setProperty('--drag-x', Math.max(-32, Math.min(32, x)) + 'px');
      item.style.setProperty('--drag-y', Math.max(-34, Math.min(34, y)) + 'px');
    });
    item.addEventListener('pointerup', endDrag);
    item.addEventListener('pointercancel', endDrag);
    item.addEventListener('lostpointercapture', endDrag);
    item.addEventListener('pointerleave', (event) => {
      if (!item.hasPointerCapture(event.pointerId)) endDrag();
    });
  }
  selectSkill(items[0].firstElementChild);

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
    needsMeasure = true;
    requestUpdate();
  });
  observer.observe(tray);

  return (progress) => {
    if (needsMeasure) {
      measure();
      needsMeasure = false;
    }
    if (!positions) return;
    const playhead = limit(progress / .77) * (frameCount - 1);
    if (previousFrame === playhead) return;
    previousFrame = playhead;
    tray.style.setProperty('--skill-progress', progress);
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
      item.style.setProperty('--sphere-light', limit(Math.abs(positions[next + 1] - positions[current + 1]) / 15).toFixed(2));
    });
  };
}

export function mountAbout(section) {
  const portrait = section.querySelector('.profile');
  const copy = section.querySelector('.about-copy');
  const facts = [...section.querySelectorAll('.about-stat')].map((element) => {
    const counter = element.querySelector('[data-counter]');
    return { element, counter, value: Number(counter?.dataset.counter) };
  });
  const stage = (value) => {
    const phase = limit(value);
    return phase * phase * (3 - 2 * phase);
  };
  const track = (viewport, top, start, end) => stage((viewport * start - top) / (viewport * (start - end)));
  let previousPortrait = -1;
  let previousCopy = -1;
  let tops = [];

  function measure(y) {
    tops = [portrait, copy, ...facts.map(({ element }) => element)]
      .map((element) => element.getBoundingClientRect().top + y);
  }

  function draw(doorwayProgress, motion = true) {
    const viewport = window.innerHeight;
    const y = window.scrollY;
    const handoff = motion ? stage((doorwayProgress - .71) / .20) : 1;
    const portraitProgress = motion ? handoff * track(viewport, tops[0] - y, .93, .53) : 1;
    const copyProgress = motion ? Math.min(stage((portraitProgress - .12) / .88), track(viewport, tops[1] - y, .87, .49)) : 1;
    const statsProgress = stage((copyProgress - .23) / .77);
    if (portraitProgress !== previousPortrait) {
      section.style.setProperty('--about-portrait', portraitProgress.toFixed(3));
      previousPortrait = portraitProgress;
    }
    if (copyProgress !== previousCopy) {
      section.style.setProperty('--about-copy', copyProgress.toFixed(3));
      previousCopy = copyProgress;
    }

    for (let index = 0; index < facts.length; index++) {
      const { element, counter, value } = facts[index];
      const amount = motion ? Math.min(statsProgress, track(viewport, tops[index + 2] - y, .95 - index * .045, .70 - index * .045)) : 1;
      const reveal = amount.toFixed(3);
      if (element.style.getPropertyValue('--stat-reveal') !== reveal) element.style.setProperty('--stat-reveal', reveal);
      if (counter) {
        const text = (value * amount).toFixed(Number.isInteger(value) ? 0 : 1);
        if (counter.textContent !== text) counter.textContent = text;
      }
    }
  }

  return { measure, draw };
}

export function mountJourney(section) {
  const timeline = section.querySelector('.milestones');
  const milestones = [...timeline.children];
  const panel = section.querySelector('.journey-display');
  const display = section.querySelector('.journey-year');
  const readout = section.querySelector('.journey-readout');
  const caption = section.querySelector('.journey-caption');
  const count = section.querySelector('.journey-count');
  const compact = matchMedia('(max-width: 760px)');
  const cardOffsets = milestones.map(() => null);
  let current = -1;
  let timelineTop = 0;
  let stops = [];
  let previousAngle = '';
  let previousProgress = '';

  function measure(y) {
    const bounds = timeline.getBoundingClientRect();
    timelineTop = bounds.top + y;
    stops = milestones.map((milestone) => milestone.offsetTop + milestone.offsetHeight / 2);
    timeline.style.setProperty('--rail-start', stops[0] + 'px');
    timeline.style.setProperty('--rail-end', Math.max(0, bounds.height - stops.at(-1)) + 'px');
  }

  function draw(motion = true) {
    const viewport = window.innerHeight;
    const line = compact.matches
      ? Math.max(viewport * .54, Math.min(viewport * .75, panel.getBoundingClientRect().bottom + 56))
      : viewport * .55;
    const axis = line - timelineTop + window.scrollY;

    let progress = 0;
    for (let index = 1; index < stops.length; index++) {
      progress += limit((axis - stops[index - 1]) / (stops[index] - stops[index - 1]));
    }

    if (motion) {
      const angle = (progress / (stops.length - 1) * 270).toFixed(1);
      const railProgress = limit((axis - stops[0]) / (stops.at(-1) - stops[0])).toFixed(3);
      if (angle !== previousAngle) {
        section.style.setProperty('--journey-angle', angle + 'deg');
        previousAngle = angle;
      }
      if (railProgress !== previousProgress) {
        timeline.style.setProperty('--rail-progress', railProgress);
        previousProgress = railProgress;
      }
      milestones.forEach((milestone, index) => {
        const offset = Math.max(-1, Math.min(1, (stops[index] - axis) / (viewport * .4))).toFixed(3);
        if (offset === cardOffsets[index]) return;
        cardOffsets[index] = offset;
        milestone.style.setProperty('--card-offset', offset);
        milestone.style.setProperty('--card-distance', Math.abs(offset));
      });
    }

    const next = motion ? Math.round(progress) : 0;
    if (motion && next === current && milestones[next].hasAttribute('aria-current')) return;
    milestones[current]?.removeAttribute('aria-current');
    current = next;
    if (motion) milestones[next].setAttribute('aria-current', 'step');
    display.textContent = milestones[next].dataset.dial;
    caption.textContent = milestones[next].dataset.caption;
    count.textContent = [next + 1, milestones.length].map((value) => String(value).padStart(2, '0')).join(' / ');

    const sectionBounds = section.getBoundingClientRect();
    for (const element of [display, readout]) {
      element.getAnimations().forEach((animation) => animation.cancel());
      if (motion && sectionBounds.top < viewport && sectionBounds.bottom > 0) {
        element.animate([
          { opacity: .55, transform: 'translateY(7px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ], { duration: 180, easing: 'ease-out' });
      }
    }
  }

  return { measure, draw };
}

export function mountRecognition(section) {
  const chapters = [...section.querySelectorAll('.recognition-chapter')].map((chapter) => {
    const list = chapter.querySelector('.recognition-list');
    const rows = [...list.children];
    return {
      list,
      rows,
      label: chapter.dataset.label,
      progress: rows.map(() => -1),
    };
  });
  const count = section.querySelector('.recognition-count');
  const total = section.querySelector('.recognition-total');
  const label = section.querySelector('.recognition-label');
  const allRows = chapters.reduce((sum, chapter) => sum + chapter.rows.length, 0);
  const pad = (number) => String(number).padStart(2, '0');
  let activeRow;
  let previousTurn;
  let frames = [];

  function measure(y) {
    frames = chapters.map((chapter) => {
      const top = chapter.list.getBoundingClientRect().top + y;
      return chapter.rows.map((row) => ({ top: top + row.offsetTop, height: row.offsetHeight }));
    });
  }

  function draw(motion = true) {
    const line = window.innerHeight * .73 + window.scrollY;
    let active = { label: 'Certificates & awards', count: allRows, total: allRows, turn: 360 };
    let highlighted;

    if (motion) {
      active = { label: chapters[0].label, count: 0, total: chapters[0].rows.length, turn: 0 };
      for (const [chapterIndex, chapter] of chapters.entries()) {
        let revealed = 0;
        let progress = 0;

        chapter.rows.forEach((row, index) => {
          const { top, height } = frames[chapterIndex][index];
          const amount = Number(limit((line - top) / Math.min(68, height * .75)).toFixed(3));
          if (amount !== chapter.progress[index]) {
            chapter.progress[index] = amount;
            row.style.setProperty('--record-reveal', amount);
          }
          progress += amount;
          if (amount >= .65) revealed++;
        });

        if (progress > 0) {
          active = { label: chapter.label, count: revealed, total: chapter.rows.length, turn: progress / chapter.rows.length * 360 };
          highlighted = chapter.rows[revealed - 1];
        }
      }
    }

    if (highlighted !== activeRow) {
      activeRow?.classList.remove('recognition-current');
      highlighted?.classList.add('recognition-current');
      activeRow = highlighted;
    }

    const turn = active.turn.toFixed(1);
    if (turn !== previousTurn) {
      section.style.setProperty('--recognition-turn', turn + 'deg');
      previousTurn = turn;
    }

    const number = pad(active.count);
    if (total.textContent !== '/ ' + pad(active.total)) total.textContent = '/ ' + pad(active.total);
    if (label.textContent !== active.label) label.textContent = active.label;
    if (count.textContent !== number || !motion) {
      count.textContent = number;
      count.getAnimations().forEach((animation) => animation.cancel());
      const bounds = section.getBoundingClientRect();
      if (motion && bounds.top < window.innerHeight && bounds.bottom > 0) {
        count.animate([
          { transform: 'translateY(6px)', opacity: .58 },
          { transform: 'translateY(0)', opacity: 1 },
        ], { duration: 150, easing: 'ease-out' });
      }
    }
  }

  return { measure, draw };
}

export function mountClosing(section) {
  const email = section.querySelector('.contact-email');
  const copy = section.querySelector('.contact-copy');
  const status = section.querySelector('.contact-status');
  const links = [...section.querySelectorAll('.contact-links li')];
  let progress = -1;
  let sceneTop = 0;
  let sceneHeight = 0;

  function reveal(value, start, end) {
    const phase = limit((value - start) / (end - start));
    return (phase * phase * (3 - 2 * phase)).toFixed(3);
  }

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

  function measure(y) {
    const { top, height } = section.getBoundingClientRect();
    sceneTop = top + y;
    sceneHeight = height;
  }

  function draw(motion = true) {
    const viewport = window.innerHeight;
    const top = sceneTop - window.scrollY;
    const travel = Math.min(viewport * .81, sceneHeight * .92);
    const next = motion ? limit((viewport * .95 - top) / Math.max(1, travel)) : 1;
    if (next === progress) return;
    progress = next;
    section.style.setProperty('--closing-progress', progress.toFixed(3));
    section.style.setProperty('--closing-heading', reveal(progress, .04, .44));
    section.style.setProperty('--closing-email', reveal(progress, .25, .66));
    links.forEach((link, index) => {
      const start = .57 + index * .10;
      link.style.setProperty('--closing-link', reveal(progress, start, start + .22));
    });
  }

  return { measure, draw };
}
