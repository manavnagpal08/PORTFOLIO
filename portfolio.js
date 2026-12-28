import { mountProjectViewer } from './project-viewer.js';
import { mountNavigation } from './navigation.js';
import { mountHeroFlight } from './hero-flight.js';
import { mountFlightProjects } from './flight-projects.js';
import { mountAbout, mountClosing, mountJourney, mountRecognition, mountSceneTransitions, mountToolkit } from './chapters-motion.js';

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

let canvasVisible = false;
let heroQueued = false;
let pauseSculpture;
function queueHeroSculpture() {
  if (heroQueued || !canvasVisible || reducedMotion.matches) return;
  heroQueued = true;
  const load = () => {
    if (!canvasVisible || reducedMotion.matches) {
      heroQueued = false;
      return;
    }
    sculptureObserver.disconnect();
    reducedMotion.removeEventListener('change', queueHeroSculpture);
    import('./hero-renderer.js')
      .then(({ mountHeroSculpture }) => {
        pauseSculpture = mountHeroSculpture(canvas, reducedMotion, coarsePointer);
        pauseSculpture?.(previousHero > .12);
      })
      .catch((error) => console.warn('3D hero unavailable:', error.message));
  };
  if ('requestIdleCallback' in window) window.requestIdleCallback(load, { timeout: 1000 });
  else setTimeout(load, 180);
}
const sculptureObserver = new IntersectionObserver(([entry]) => {
  canvasVisible = entry.isIntersecting;
  queueHeroSculpture();
});
sculptureObserver.observe(canvas);
reducedMotion.addEventListener('change', queueHeroSculpture);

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
const openFeatured = mountProjectViewer(projects);
const drawFlightProjects = mountFlightProjects(heroScene, projects, openFeatured, (progress) => {
  const section = heroScene.closest('.feature');
  const start = section.getBoundingClientRect().top + window.scrollY - stickyTop;
  const distance = section.offsetHeight - heroScene.offsetHeight;
  window.scrollTo({ top: start + progress * distance, behavior: 'smooth' });
});
const heroFlight = mountHeroFlight(heroScene, studio, reducedMotion, drawFlightProjects);
const reelControls = document.querySelector('.reel-controls');
const reelChapters = reelControls.querySelector('.reel-chapters');
const reelCount = document.querySelector('#reel-count');
const reelProgressBar = document.querySelector('.reel-progress');
const reelLeadIn = .04;
const reelTravel = 1 - 2 * reelLeadIn;
let activeProject = -1;
let reelFrame = 0;
let reelLayout;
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

function measureReel() {
  reelLayout = {
    center: reel.clientWidth / 2,
    travel: reel.scrollWidth - reel.clientWidth,
    cards: projects.map((project) => ({ left: project.offsetLeft, width: project.offsetWidth })),
  };
  updateReel();
}

function updateReel() {
  reelFrame = 0;
  const previousProject = activeProject;
  const railCenter = reelLayout.center + reel.scrollLeft;
  let nearest = Infinity;
  projects.forEach((project, index) => {
    const card = reelLayout.cards[index];
    const { left, width } = card;
    const offset = left + width / 2 - railCenter;
    const distance = Math.abs(offset);
    const depth = Math.round(Math.min(distance / width, 1) * 160) / 160;
    const direction = Math.sign(offset);
    if (depth !== card.depth || direction !== card.direction) {
      card.depth = depth;
      card.direction = direction;
      project.style.setProperty('--reel-turn', direction * depth * -38 + 'deg');
      project.style.setProperty('--reel-scale', 1 - depth * .14);
      project.style.setProperty('--reel-drop', depth * 15 + 'px');
      project.style.setProperty('--reel-z', depth * -105 + 'px');
    }
    if (distance < nearest) {
      activeProject = index;
      nearest = distance;
    }
  });
  if (activeProject === previousProject) return;
  projects.forEach((project, index) => {
    project.dataset.position = index < activeProject ? 'before' : index > activeProject ? 'after' : 'current';
    if (index === activeProject) chapterButtons[index].setAttribute('aria-current', 'true');
    else chapterButtons[index].removeAttribute('aria-current');
  });
  const count = [activeProject + 1, projects.length].map((number) => String(number).padStart(2, '0')).join(' / ');
  if (reelCount.textContent !== count) reelCount.textContent = count;
  if (reelChapters.clientWidth) {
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
measureReel();
reel.addEventListener('scroll', () => {
  if (!reelFrame) reelFrame = requestAnimationFrame(updateReel);
}, { passive: true });
new ResizeObserver(measureReel).observe(reel);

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

const githubWork = document.querySelector('.github-work');
const githubCalendar = githubWork.querySelector('.github-calendar-panel');
let drawGitHubCalendar;
let githubReady;
let githubLoading;
let pendingChapter;
const chaptersAfterGitHub = ['#intro', '#about', '#skills', '#journey', '#recognition', '#contact'];
githubWork.querySelector('.featured-index').addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const index = projects.findIndex((project) => '#' + project.id === link.hash);
  if (index < 0) return;
  event.preventDefault();
  reel.focus({ preventScroll: true });
  if (reducedMotion.matches) reel.scrollIntoView({ block: 'center', behavior: 'instant' });
  goToProject(index);
});

const githubObserver = new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting) loadGitHubWork();
}, { rootMargin: '360px 0px' });
githubObserver.observe(githubWork);

function loadGitHubWork() {
  if (githubLoading) return githubLoading;
  githubObserver.disconnect();
  githubLoading = import('./github-work.js')
    .then(({ mountGitHubWork }) => {
      const calendar = mountGitHubWork(githubWork, requestSceneUpdate);
      drawGitHubCalendar = calendar.draw;
      return calendar.ready;
    })
    .catch((error) => console.warn('GitHub section unavailable:', error.message))
    .finally(() => { githubReady = true; });
  return githubLoading;
}

document.addEventListener('click', async (event) => {
  const link = event.target.closest('a[href^="#"]');
  if (!link) return;
  pendingChapter = link.hash;
  if (githubReady || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (!chaptersAfterGitHub.includes(link.hash)) return;
  // Resolve the lazy grid's height before starting a smooth jump past it.
  event.preventDefault();
  const from = location.hash;
  await loadGitHubWork();
  if (pendingChapter !== link.hash || location.hash !== from) return;
  if (location.hash === link.hash) document.getElementById(link.hash.slice(1)).scrollIntoView();
  else location.hash = link.hash;
});

const initialChapter = location.hash;
if (chaptersAfterGitHub.includes(initialChapter)) {
  const interaction = new AbortController();
  const cancelAlignment = () => interaction.abort();
  window.addEventListener('wheel', cancelAlignment, { passive: true, signal: interaction.signal });
  window.addEventListener('touchmove', cancelAlignment, { passive: true, signal: interaction.signal });
  window.addEventListener('keydown', cancelAlignment, { signal: interaction.signal });
  loadGitHubWork().then(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!interaction.signal.aborted && !pendingChapter && location.hash === initialChapter) {
        document.getElementById(initialChapter.slice(1)).scrollIntoView({ behavior: 'instant' });
      }
      interaction.abort();
    }));
  });
}

const toolkit = document.querySelector('.skill-objects');

const work = document.querySelector('.work');
const workStage = work.querySelector('.work-stage');
const portal = document.querySelector('.portal');
const portalStage = portal.querySelector('.portal-stage');
const portalInner = portalStage.querySelector('.portal-inner');
const toolkitSection = toolkit.closest('.stack-section');
const toolkitStage = toolkit.closest('.toolkit-stage');
const renderToolkit = mountToolkit(toolkit, requestSceneUpdate, reducedMotion);
const journey = document.querySelector('.journey-section');
const recognition = document.querySelector('.recognition');
const closing = document.querySelector('.closing');
const about = document.querySelector('.about-section');
const renderJourney = mountJourney(journey.querySelector('.journey'));
const renderRecognition = mountRecognition(recognition);
const renderClosing = mountClosing(closing);
const renderAbout = mountAbout(about);
const renderTransitions = mountSceneTransitions(document.querySelector('#main'));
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

function updateHero(scene, y) {
  const heroProgress = sceneProgress(scene, y);
  if (heroProgress !== previousHero) {
    previousHero = heroProgress;
    studio.style.setProperty('--hero-progress', (1 - (1 - heroProgress) ** 2).toFixed(4));
    studio.classList.toggle('flight-in-progress', heroProgress > .12);
    pauseSculpture?.(heroProgress > .12);
    heroFlight.draw(heroProgress);
  }
}

function updateDoor(doorwayProgress) {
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
    door.style.setProperty('--door-glimpse', ease(clamp(angle / 70)) * (1 - through) * .83);
    portalStage.style.setProperty('--portal-copy-opacity', 1 - clamp(approach * 2));
    portalStage.style.setProperty('--threshold', through);
  }
}

function updateWork(progress) {
  const reelPosition = clamp((progress - reelLeadIn) / reelTravel);
  if (reelPosition !== previousReel) {
    previousReel = reelPosition;
    reel.scrollLeft = reelPosition * reelLayout.travel;
    reelProgressBar.style.setProperty('--reel-progress', reelPosition);
  }
}

const scenes = [
  { section: heroScene.closest('.feature'), stage: heroScene, draw: updateHero },
  { section: portal, stage: portalStage, draw: (scene, y) => updateDoor(sceneProgress(scene, y)) },
  { section: about, draw: (_scene, _y, doorwayProgress) => renderAbout.draw(doorwayProgress) },
  { section: work, stage: workStage, draw: (scene, y) => updateWork(sceneProgress(scene, y)) },
  { section: githubCalendar, draw: (scene, y) => {
    const viewport = window.innerHeight;
    drawGitHubCalendar?.(clamp((y + viewport * .94 - scene.top) / (viewport * .53)));
  } },
  { section: toolkitSection, stage: toolkitStage, draw: (scene, y) => renderToolkit(sceneProgress(scene, y)) },
  { section: journey, draw: () => renderJourney.draw() },
  { section: recognition, draw: () => renderRecognition.draw() },
  { section: closing, draw: () => renderClosing.draw() },
];
const portalScene = scenes[1];
let pageHeight = 0;

function sceneProgress(scene, y) {
  return scene.travel > 0 ? clamp((stickyTop + y - scene.top) / scene.travel) : 0;
}

function measureScrollScenes() {
  const y = window.scrollY;
  pageHeight = root.scrollHeight;
  for (const scene of scenes) {
    const { top, height } = scene.section.getBoundingClientRect();
    scene.top = top + y;
    scene.height = height;
    scene.travel = scene.stage ? height - scene.stage.offsetHeight : 0;
  }
  for (const renderer of [renderAbout, renderJourney, renderRecognition, renderClosing, renderTransitions]) renderer.measure(y);
}

function updateScenes() {
  scrollFrame = 0;
  if (reducedMotion.matches) return;

  const y = window.scrollY;
  const viewport = window.innerHeight;
  const margin = viewport * .15;
  const doorwayProgress = sceneProgress(portalScene, y);

  for (const scene of scenes) {
    const zone = scene.top + scene.height < y - margin ? -1 : scene.top > y + viewport + margin ? 1 : 0;
    // Paint the resting state once on exit. Then leave distant scenes alone.
    if (zone === 0 || (scene.zone !== undefined && zone !== scene.zone)) scene.draw(scene, y, doorwayProgress);
    scene.zone = zone;
  }
  renderTransitions.draw(y, viewport, pageHeight);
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
  if (!reducedMotion.matches) measureScrollScenes();
  if (reducedMotion.matches) {
    previousHero = -1;
    studio.classList.remove('flight-in-progress');
    studio.style.removeProperty('--hero-progress');
    pauseSculpture?.(false);
    heroFlight.reset();
    drawGitHubCalendar?.(1);
    renderAbout.draw(1, false);
    renderJourney.draw(false);
    renderRecognition.draw(false);
    renderClosing.draw(false);
  }
  requestSceneUpdate();
}

const layoutObserver = new ResizeObserver(refreshScenes);
layoutObserver.observe(header);
layoutObserver.observe(portalStage);
layoutObserver.observe(portalInner);
layoutObserver.observe(workStage);
layoutObserver.observe(document.body);
document.fonts.ready.then(refreshScenes);
window.addEventListener('scroll', requestSceneUpdate, { passive: true });
window.addEventListener('resize', refreshScenes);
reducedMotion.addEventListener('change', refreshScenes);
refreshScenes();

const sceneObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) entry.target.classList.toggle('is-in-view', entry.isIntersecting);
});
sceneObserver.observe(studio);
sceneObserver.observe(reel);
