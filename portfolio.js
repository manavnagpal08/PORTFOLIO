import { mountProjectViewer } from './project-viewer.js';
import { mountNavigation } from './navigation.js';
import { mountClosing, mountJourney, mountRecognition, mountToolkit } from './chapters-motion.js';

const canvas = document.querySelector('#sculpture');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const coarsePointer = matchMedia('(pointer: coarse)');
document.querySelector('#year').textContent = new Date().getFullYear();

for (const visual of document.querySelectorAll('.project-visual')) {
  visual.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
    const bounds = visual.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width - .5;
    const y = (event.clientY - bounds.top) / bounds.height - .5;
    visual.style.setProperty('--tilt-x', y * -24 + 'deg');
    visual.style.setProperty('--tilt-y', x * 26 + 'deg');
  });
  visual.addEventListener('pointerleave', () => {
    visual.style.removeProperty('--tilt-x');
    visual.style.removeProperty('--tilt-y');
  });
}

const vertexSource = `
  attribute vec3 point;
  attribute vec3 normal;
  uniform vec2 angle;
  uniform vec2 aspect;
  varying vec3 surface;
  varying vec3 direction;

  vec3 rotate(vec3 v) {
    float cx = cos(angle.x), sx = sin(angle.x);
    float cy = cos(angle.y), sy = sin(angle.y);
    v = vec3(v.x, cx * v.y - sx * v.z, sx * v.y + cx * v.z);
    return vec3(cy * v.x + sy * v.z, v.y, -sy * v.x + cy * v.z);
  }

  void main() {
    surface = rotate(point);
    direction = rotate(normal);
    float depth = 4.8 - surface.z;
    gl_Position = vec4(surface.xy * aspect * 2.62, depth * .56 - 2.1, depth);
  }
`;

const fragmentSource = `
  precision mediump float;
  varying vec3 surface;
  varying vec3 direction;

  void main() {
    vec3 n = normalize(direction);
    vec3 view = normalize(vec3(0., 0., 4.8) - surface);
    vec3 reflection = reflect(-view, n);
    float rim = pow(1. - max(dot(n, view), 0.), 2.5);
    float sky = smoothstep(-.7, .8, reflection.y);
    float left = pow(max(dot(reflection, normalize(vec3(-.72, .48, .47))), 0.), 7.);
    float right = pow(max(dot(reflection, normalize(vec3(.66, .35, -.54))), 0.), 11.);
    float low = pow(max(dot(reflection, normalize(vec3(.26, -.86, .44))), 0.), 8.);
    float strip = exp(-12. * abs(reflection.x + .26 * reflection.y + .29)) * sky;
    vec3 color = mix(vec3(.035, .065, .16), vec3(.24, .43, .83), sky);
    color += left * vec3(.75, .81, 1.) + right * vec3(.38, .55, 1.);
    color += low * vec3(.15, .25, .57) + strip * vec3(.25, .37, .58);
    color += rim * vec3(.23, .39, .69);
    gl_FragColor = vec4(color / (.78 + color * .36), 1.);
  }
`;

const normalize = (vector) => {
  const length = Math.hypot(...vector);
  return vector.map((component) => component / length);
};
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a];

function knot(t) {
  const radius = 1.12 + .42 * Math.cos(3 * t);
  return [radius * Math.cos(2 * t), radius * Math.sin(2 * t), .49 * Math.sin(3 * t)];
}

function makeMesh() {
  const length = 216;
  const sides = 22;
  const vertices = [];
  const triangles = [];

  for (let ring = 0; ring <= length; ring++) {
    const t = ring / length * 2 * Math.PI;
    const center = knot(t);
    const before = knot(t - .001);
    const after = knot(t + .001);
    const tangent = normalize(after.map((value, axis) => value - before[axis]));
    const horizontal = normalize(cross(tangent, [0, 0, 1]));
    const vertical = cross(tangent, horizontal);
    const twist = t * 2;
    const wide = horizontal.map((value, axis) => value * Math.cos(twist) + vertical[axis] * Math.sin(twist));
    const narrow = cross(tangent, wide);

    for (let side = 0; side <= sides; side++) {
      const u = side / sides * 2 * Math.PI;
      const a = Math.cos(u);
      const b = Math.sin(u);
      const point = center.map((value, axis) => value + .30 * a * wide[axis] + .14 * b * narrow[axis]);
      const normal = normalize(wide.map((value, axis) => a * value / .30 + b * narrow[axis] / .14));
      vertices.push(...point, ...normal);
      if (ring < length && side < sides) {
        const i = ring * (sides + 1) + side;
        const j = i + sides + 1;
        triangles.push(i, i + 1, j, i + 1, j + 1, j);
      }
    }
  }

  return { vertices: new Float32Array(vertices), triangles: new Uint16Array(triangles) };
}

function createRenderer() {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true });
  if (!gl) return null;
  const program = gl.createProgram();

  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader));
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  const { vertices, triangles } = makeMesh();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW);
  for (const [name, offset] of [['point', 0], ['normal', 12]]) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 24, offset);
  }
  gl.enable(gl.DEPTH_TEST);
  const angle = gl.getUniformLocation(program, 'angle');
  const aspect = gl.getUniformLocation(program, 'aspect');

  return (x, y) => {
    const density = Math.min(window.devicePixelRatio, coarsePointer.matches ? 1.15 : 1.5);
    const width = Math.round(canvas.clientWidth * density);
    const height = Math.round(canvas.clientHeight * density);
    if (!width || !height || gl.isContextLost()) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2f(angle, x, y);
    const scale = canvas.clientWidth < 500 ? .9 : 1;
    gl.uniform2f(aspect, scale * Math.min(1, height / width), scale * Math.min(1, width / height));
    gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0);
    canvas.classList.add('is-rendered');
  };
}

let render;
try {
  render = createRenderer();
} catch (error) {
  console.warn('3D hero unavailable:', error.message);
}

if (render) {
  let frame = 0;
  let visible = false;
  let elapsed = 0;
  let previous = 0;
  let lastDraw = 0;
  let targetX = 0;
  let targetY = 0;
  let tiltX = 0;
  let tiltY = 0;

  function draw(now) {
    frame = 0;
    if (reducedMotion.matches) {
      render(.33, -.36);
      return;
    }

    elapsed += previous ? Math.min(now - previous, 50) * .001 : 0;
    previous = now;
    if (!coarsePointer.matches || now - lastDraw >= 30) {
      lastDraw = now;
      tiltX += (targetX - tiltX) * .065;
      tiltY += (targetY - tiltY) * .065;
      render(.33 + Math.sin(elapsed * .28) * .23 + tiltX, -.36 + elapsed * .17 + tiltY);
    }
    if (visible && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function update() {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = 0;
    if (visible && !document.hidden && render) frame = requestAnimationFrame(draw);
  }

  const scene = canvas.closest('.hero-studio');
  scene.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
    const bounds = scene.getBoundingClientRect();
    targetX = ((event.clientY - bounds.top) / bounds.height - .5) * -.9;
    targetY = ((event.clientX - bounds.left) / bounds.width - .5) * .9;
  });
  scene.addEventListener('pointerleave', () => { targetX = targetY = 0; });

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(scene);
  new ResizeObserver(() => {
    if (reducedMotion.matches) render?.(.33, -.36);
  }).observe(scene);
  reducedMotion.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    canvas.classList.remove('is-rendered');
    render = null;
    update();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    render = createRenderer();
    update();
  });
}

const door = document.querySelector('.door');
door.addEventListener('click', (event) => {
  if (reducedMotion.matches || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (door.classList.contains('is-open')) return;
  door.classList.add('is-open');
  window.setTimeout(() => {
    location.hash = door.hash;
    document.querySelector('#about-title').focus({ preventScroll: true });
    door.classList.remove('is-open');
  }, 510);
});

const studio = document.querySelector('.hero-studio');
const heroScene = studio.closest('.hero');
studio.addEventListener('pointermove', (event) => {
  if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
  const bounds = studio.getBoundingClientRect();
  studio.style.setProperty('--pan-x', ((event.clientX - bounds.left) / bounds.width - .5) * 38 + 'px');
  studio.style.setProperty('--pan-y', ((event.clientY - bounds.top) / bounds.height - .5) * 30 + 'px');
});
studio.addEventListener('pointerleave', () => {
  studio.style.removeProperty('--pan-x');
  studio.style.removeProperty('--pan-y');
});

const reel = document.querySelector('.project-reel');
const projects = [...reel.querySelectorAll('.project')];
mountProjectViewer(projects);
const reelControls = document.querySelector('.reel-controls');
const reelChapters = reelControls.querySelector('.reel-chapters');
const reelCount = document.querySelector('#reel-count');
const reelLeadIn = .04;
const reelTravel = 1 - 2 * reelLeadIn;
let activeProject = 0;
let reelFrame = 0;
const chapterButtons = projects.map((project, index) => {
  const name = project.querySelector('h3').textContent;
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', 'Show ' + name);
  button.setAttribute('aria-controls', 'project-reel');
  const label = document.createElement('span');
  label.className = 'reel-chapter-label';
  label.textContent = name;
  const number = document.createElement('span');
  number.className = 'reel-chapter-number';
  number.textContent = String(index + 1).padStart(2, '0');
  button.append(label, number);
  button.addEventListener('click', () => goToProject(index));
  return button;
});
reelChapters.append(...chapterButtons);

function updateReel() {
  reelFrame = 0;
  const previousProject = activeProject;
  const bounds = reel.getBoundingClientRect();
  const center = (bounds.left + bounds.right) / 2;
  let nearest = Infinity;
  projects.forEach((project, index) => {
    const cardCenter = bounds.left + project.offsetLeft + project.offsetWidth / 2 - reel.scrollLeft;
    const offset = cardCenter - center;
    const distance = Math.abs(offset);
    const depth = Math.min(distance / project.offsetWidth, 1);
    project.style.setProperty('--reel-turn', Math.sign(offset) * depth * -38 + 'deg');
    project.style.setProperty('--reel-scale', 1 - depth * .14);
    project.style.setProperty('--reel-drop', depth * 15 + 'px');
    project.style.setProperty('--reel-z', depth * -105 + 'px');
    if (distance < nearest) {
      activeProject = index;
      nearest = distance;
    }
  });
  projects.forEach((project, index) => {
    project.dataset.position = index < activeProject ? 'before' : index > activeProject ? 'after' : 'current';
    if (index === activeProject) chapterButtons[index].setAttribute('aria-current', 'true');
    else chapterButtons[index].removeAttribute('aria-current');
  });
  const count = [activeProject + 1, projects.length].map((number) => String(number).padStart(2, '0')).join(' / ');
  if (reelCount.textContent !== count) reelCount.textContent = count;
  if (activeProject !== previousProject && reelChapters.clientWidth) {
    const activeButton = chapterButtons[activeProject];
    const start = activeButton.offsetLeft;
    const end = start + activeButton.offsetWidth;
    if (start < reelChapters.scrollLeft) reelChapters.scrollLeft = start - 3;
    if (end > reelChapters.scrollLeft + reelChapters.clientWidth) {
      reelChapters.scrollLeft = end - reelChapters.clientWidth + 3;
    }
  }
}

reel.classList.add('reel-active');
reelControls.hidden = false;
updateReel();
reel.addEventListener('scroll', () => {
  if (!reelFrame) reelFrame = requestAnimationFrame(updateReel);
}, { passive: true });
new ResizeObserver(updateReel).observe(reel);

function goToProject(index) {
  const next = projects[index];
  // Offset geometry stays stable while adjacent cards tilt and scale.
  const left = next.offsetLeft - (reel.clientWidth - next.offsetWidth) / 2;
  if (root.classList.contains('scroll-scenes')) {
    const travel = work.offsetHeight - workStage.offsetHeight;
    const progress = clamp(left / (reel.scrollWidth - reel.clientWidth));
    const start = window.scrollY + work.getBoundingClientRect().top - stickyTop;
    window.scrollTo({ top: start + travel * (reelLeadIn + progress * reelTravel), behavior: 'smooth' });
    return;
  }
  reel.scrollTo({ left, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
}

function stepReel(direction) {
  goToProject((activeProject + direction + projects.length) % projects.length);
}

reelControls.addEventListener('click', (event) => {
  const button = event.target.closest('[data-reel]');
  if (button) stepReel(button.dataset.reel === 'next' ? 1 : -1);
});
reel.tabIndex = 0;
reel.addEventListener('keydown', (event) => {
  if (event.target !== reel || event.altKey || event.metaKey || event.ctrlKey) return;
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  event.preventDefault();
  stepReel(event.key === 'ArrowLeft' ? -1 : 1);
});

const toolkit = document.querySelector('.skill-objects');
toolkit.classList.add('is-interactive');
for (const skill of toolkit.children) {
  let drag;
  skill.addEventListener('pointerdown', (event) => {
    if (reducedMotion.matches || !event.isPrimary || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, pointer: event.pointerId };
    skill.setPointerCapture(event.pointerId);
    skill.classList.add('is-dragging');
  });
  skill.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.pointer) return;
    const x = Math.max(-30, Math.min(30, event.clientX - drag.x));
    const y = Math.max(-34, Math.min(34, event.clientY - drag.y));
    skill.style.setProperty('--drag-x', x + 'px');
    skill.style.setProperty('--drag-y', y + 'px');
  });
  skill.addEventListener('lostpointercapture', () => {
    drag = null;
    skill.classList.remove('is-dragging');
    skill.style.removeProperty('--drag-x');
    skill.style.removeProperty('--drag-y');
  });
}

const work = document.querySelector('.work');
const workStage = work.querySelector('.work-stage');
const portal = document.querySelector('.portal');
const portalStage = portal.querySelector('.portal-stage');
const portalInner = portalStage.querySelector('.portal-inner');
const toolkitSection = toolkit.closest('.stack-section');
const toolkitStage = toolkit.closest('.toolkit-stage');
const renderToolkit = mountToolkit(toolkit, requestSceneUpdate);
const renderJourney = mountJourney(document.querySelector('.journey'));
const renderRecognition = mountRecognition(document.querySelector('.recognition'));
const renderClosing = mountClosing(document.querySelector('.closing'));
const root = document.documentElement;
const header = document.querySelector('.site-header');
mountNavigation(header);
const clamp = (value) => Math.min(1, Math.max(0, value));
const ease = (value) => value * value * (3 - 2 * value);
let stickyTop = header.offsetHeight;
let scrollFrame = 0;
let previousHero = -1;
let previousDoor = -1;
let previousReel = -1;
let camera;

function sceneProgress(section, stage) {
  const bounds = section.getBoundingClientRect();
  const travel = bounds.height - stage.offsetHeight;
  return travel > 0 ? clamp((stickyTop - bounds.top) / travel) : 0;
}

function updateScenes() {
  scrollFrame = 0;
  if (reducedMotion.matches) return;

  const heroProgress = clamp((stickyTop - heroScene.getBoundingClientRect().top) / (heroScene.offsetHeight * .76));
  if (heroProgress !== previousHero) {
    previousHero = heroProgress;
    studio.style.setProperty('--hero-progress', (1 - (1 - heroProgress) ** 2).toFixed(4));
  }

  const doorwayProgress = sceneProgress(portal, portalStage);
  if (doorwayProgress !== previousDoor) {
    previousDoor = doorwayProgress;
    const angle = 88 * ease(clamp((doorwayProgress - .06) / .43));
    const approach = ease(clamp((doorwayProgress - .44) / .49));
    const through = ease(clamp((doorwayProgress - .78) / .14));
    door.style.setProperty('--door-left', -angle + 'deg');
    door.style.setProperty('--door-right', angle + 'deg');
    door.style.setProperty('--door-x', camera.x * approach + 'px');
    door.style.setProperty('--door-y', camera.y * approach + 'px');
    door.style.setProperty('--door-scale', 1 + (camera.scale - 1) * approach);
    door.style.setProperty('--tunnel-scale', 1 + approach * .55);
    door.style.setProperty('--door-glimpse', ease(clamp(angle / 70)) * (1 - approach) * .83);
    portalStage.style.setProperty('--portal-copy-opacity', 1 - clamp(approach * 2));
    portalStage.style.setProperty('--threshold', through);
  }

  const reelPosition = clamp((sceneProgress(work, workStage) - reelLeadIn) / reelTravel);
  if (reelPosition !== previousReel) {
    previousReel = reelPosition;
    reel.scrollLeft = reelPosition * (reel.scrollWidth - reel.clientWidth);
    workStage.style.setProperty('--reel-progress', reelPosition);
  }
  renderToolkit(sceneProgress(toolkitSection, toolkitStage));
  renderJourney();
  renderRecognition();
  renderClosing();
}

function requestSceneUpdate() {
  if (!scrollFrame && !reducedMotion.matches) scrollFrame = requestAnimationFrame(updateScenes);
}

function refreshScenes() {
  root.classList.toggle('scroll-scenes', !reducedMotion.matches);
  stickyTop = header.offsetHeight;
  root.style.setProperty('--sticky-top', stickyTop + 'px');
  camera = {
    x: portalStage.clientWidth / 2 - portalInner.offsetLeft - door.offsetLeft - door.offsetWidth / 2,
    y: portalStage.clientHeight / 2 - portalInner.offsetTop - door.offsetTop - door.offsetHeight / 2,
    scale: Math.max(portalStage.clientWidth / door.offsetWidth, portalStage.clientHeight / door.offsetHeight) * 2.3,
  };
  previousDoor = -1;
  previousReel = -1;
  if (reducedMotion.matches) {
    renderJourney(false);
    renderRecognition(false);
    renderClosing(false);
  }
  requestSceneUpdate();
}

const layoutObserver = new ResizeObserver(refreshScenes);
layoutObserver.observe(header);
layoutObserver.observe(portalStage);
layoutObserver.observe(portalInner);
layoutObserver.observe(workStage);
window.addEventListener('scroll', requestSceneUpdate, { passive: true });
window.addEventListener('resize', refreshScenes);
reducedMotion.addEventListener('change', refreshScenes);
refreshScenes();

const sceneObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) entry.target.classList.toggle('is-in-view', entry.isIntersecting);
});
sceneObserver.observe(studio);
sceneObserver.observe(reel);
