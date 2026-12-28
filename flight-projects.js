import { githubAccount, selectedProjects, loadSavedGitHub } from './project-selection.js';
import { loadProjectNotes, mountGitHubProjectViewer } from './github-project-viewer.js';

export const flightStart = .23;
export const flightEnd = .89;
const limit = (value) => Math.min(1, Math.max(0, value));
const smooth = (value) => value * value * (3 - 2 * value);
const phase = (value, start, end) => smooth(limit((value - start) / (end - start)));
const paths = [-.15, .12, .25, -.24, -.06, .28, -.28];

export function mountFlightProjects(hero, projects, openFeatured, seek) {
  const layer = hero.querySelector('.hero-flight');
  const panelConsole = hero.querySelector('.flight-console');
  const title = panelConsole.querySelector('.flight-title');
  const count = panelConsole.querySelector('.flight-count');
  const stack = panelConsole.querySelector('.flight-stack');
  const picker = panelConsole.querySelector('select');
  const openRepository = mountGitHubProjectViewer(githubAccount);
  const items = projects.map((project, index) => ({
    title: project.querySelector('h3').textContent.trim(),
    technologies: project.dataset.stack.split(',').map((tech) => tech.trim()),
    screenshot: project.id.replace(/^project-/, ''),
    open: (trigger) => {
      if (openFeatured) openFeatured(index, trigger);
      else location.hash = project.id;
    },
  }));
  for (const [name, selection] of selectedProjects) {
    if (selection.featured) continue;
    items.push({
      title: selection.title,
      technologies: [],
      screenshot: selection.screenshot,
      repo: { name },
      open(trigger) {
        if (openRepository) openRepository(this.repo, trigger);
        else location.href = 'https://github.com/' + githubAccount + '/' + encodeURIComponent(name);
      },
    });
  }

  let shown = new Set();
  let current = -1;
  let loadingExtras = false;

  function buildCard(item) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'flight-panel';
    card.hidden = true;
    card.tabIndex = -1;
    card.setAttribute('aria-haspopup', 'dialog');
    const art = document.createElement('span');
    art.className = 'flight-panel-art';
    art.setAttribute('aria-hidden', 'true');
    const image = new Image(800, 496);
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.src = new URL('./portfolio-assets/flight/' + item.screenshot + '.webp', import.meta.url).href;
    art.append(image);
    const label = document.createElement('span');
    label.className = 'flight-panel-label';
    const name = document.createElement('strong');
    name.textContent = item.title;
    const arrow = document.createElement('span');
    arrow.textContent = '↗';
    arrow.setAttribute('aria-hidden', 'true');
    label.append(name, arrow);
    card.append(art, label);
    card.addEventListener('click', () => item.open(card));
    return card;
  }

  const cards = items.map(buildCard);
  layer.append(...cards);
  picker.append(...items.map((item, index) => new Option(item.title, index)));
  picker.addEventListener('change', () => {
    if (picker.value) seek(flightStart + Number(picker.value) / (items.length - 1) * (flightEnd - flightStart));
    picker.value = '';
  });

  function renderStack(item) {
    stack.replaceChildren(...item.technologies.map((tech) => {
      const chip = document.createElement('li');
      chip.textContent = tech;
      return chip;
    }));
  }

  function loadExtras() {
    if (loadingExtras) return;
    loadingExtras = true;
    Promise.all([loadProjectNotes(), loadSavedGitHub().catch(() => null)]).then(([notes, snapshot]) => {
      const repos = new Map(snapshot?.repositories.map((repo) => [repo.name, repo]));
      for (const item of items) {
        if (!item.repo) continue;
        item.repo = repos.get(item.repo.name) ?? item.repo;
        const note = notes[item.repo.name];
        item.technologies = note?.technologies || note?.languages || (item.repo.language ? [item.repo.language] : []);
      }
      if (current >= 0) renderStack(items[current]);
    });
  }

  return (progress, { width, height, compact }) => {
    if (progress > .03) loadExtras();
    const opacity = limit((progress - .15) / .08) * (1 - limit((progress - .94) / .06));
    const timeline = limit((progress - flightStart) / (flightEnd - flightStart)) * (items.length - 1);
    const beat = Math.floor(timeline);
    const local = timeline - beat;
    const playhead = beat + phase(local, .25, .96);
    const spotlight = phase(local, 0, .25) * (1 - phase(local, .44, .96));
    const active = opacity > .16 ? Math.round(playhead) : -1;
    if (active !== current) {
      if (current >= 0) cards[current].tabIndex = -1;
      current = active;
      panelConsole.hidden = current < 0;
      hero.classList.toggle('is-project-flight', current >= 0);
      if (current >= 0) {
        const item = items[current];
        count.textContent = String(current + 1).padStart(2, '0') + ' / ' + items.length;
        title.textContent = item.title;
        renderStack(item);
        cards[current].tabIndex = 0;
      }
    }

    const visible = new Set();
    if (opacity > .01) {
      const first = Math.max(0, Math.floor(playhead - 1.3));
      const last = Math.min(items.length - 1, Math.ceil(playhead + 4.5));
      for (let index = first; index <= last; index++) {
        const offset = index - playhead;
        const distance = Math.abs(offset);
        const outgoing = offset < 0;
        const strength = opacity * (1 - limit(outgoing ? (distance - .36) / .94 : distance / 5));
        if (strength <= .025) continue;
        const side = index % 2 === 0 ? -1 : 1;
        const x = side * width * (outgoing ? distance ** 1.5 * .43 : distance / (distance + .62) * .46);
        const y = height * paths[index % paths.length] * limit(distance * .93) * (compact ? .54 : 1);
        const depth = outgoing ? distance * 185 : -distance * (compact ? 205 : 235);
        const foreground = 1 - smooth(limit(distance / .9));
        const z = depth + foreground * (compact ? 50 : 91) +
          (index === beat ? spotlight * (compact ? 49 : 84) : 0);
        const angle = -side * Math.min(distance * 20, 39);
        const card = cards[index];
        card.hidden = false;
        card.classList.toggle('is-clickable', strength > .48);
        card.style.zIndex = String(50 - Math.round(distance * 9));
        card.style.opacity = strength.toFixed(3);
        card.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,' +
          z.toFixed(1) + 'px) rotateY(' + angle.toFixed(1) + 'deg) rotateZ(' + (angle * .22).toFixed(1) + 'deg)';
        visible.add(index);
      }
    }
    for (const index of shown) {
      if (!visible.has(index)) cards[index].hidden = true;
    }
    shown = visible;
  };
}
