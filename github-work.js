import { loadProjectNotes, mountGitHubProjectViewer } from './github-project-viewer.js';

const account = 'manavnagpal08';
const gitHub = 'https://github.com/' + account;
const reposURL = 'https://api.github.com/users/' + account + '/repos?type=owner&sort=pushed&per_page=100';
const calendarURL = 'https://github-contributions-api.jogruber.de/v4/' + account + '?y=last';
const numbers = new Intl.NumberFormat('en');
const months = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });
const dates = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });
const names = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const unspecifiedLanguage = 'no-language';
const selectedProjects = new Set([
  'Smart-Store-Intelligence', 'blanket-run', 'campaigniq-marketing-intelligence', 'churn',
  'razor-pay', 'openswarm', 'dell-final', 'patranet-document-processing', 'rakshatantra-monitoring-platform',
  'CLEAR-CROWD', 'ScreenerPro', 'screenerpro-campus-talent-os',
]);

async function readJSON(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(6500) });
  if (!response.ok) throw new Error('Request failed (' + response.status + ')');
  return { data: await response.json(), links: response.headers.get('Link') ?? '' };
}

async function fetchRepositories() {
  const repositories = [];
  let url = reposURL;
  while (url) {
    const { data, links } = await readJSON(url);
    repositories.push(...data.filter((repo) => repo.private === false && repo.owner.login.toLowerCase() === account));
    url = links.match(/<(https:\/\/api\.github\.com\/[^>]+)>;\s*rel="next"/)?.[1];
  }
  return repositories.map(({ name, description, language, fork, archived, pushed_at, homepage }) => ({
    name, description, language, fork, archived, pushedAt: pushed_at, homepage: homepage || null,
  }));
}

function drawCalendar(section, contributions) {
  const scroller = section.querySelector('.github-calendar');
  const dayGrid = scroller.querySelector('.github-days');
  const monthGrid = scroller.querySelector('.github-months');
  const summary = section.querySelector('#github-calendar-summary');
  const legend = section.querySelector('.github-legend');
  const rows = Array.from({ length: 7 }, () => {
    const row = document.createElement('div');
    row.className = 'github-day-row';
    return row;
  });
  const monthLabels = document.createDocumentFragment();
  const start = new Date(contributions[0].date + 'T00:00:00Z').getUTCDay();
  const weeks = Math.ceil((start + contributions.length) / 7);
  let previousMonth = -1;
  let total = 0;

  for (const [index, day] of contributions.entries()) {
    const date = new Date(day.date + 'T00:00:00Z');
    const week = Math.floor((start + index) / 7) + 1;
    const weekday = date.getUTCDay();
    const count = numbers.format(day.count);
    const cell = document.createElement('span');
    cell.dataset.level = day.level;
    cell.title = count + (day.count === 1 ? ' contribution · ' : ' contributions · ') + dates.format(date);
    cell.style.gridColumn = week;
    rows[weekday].append(cell);
    total += day.count;

    const month = date.getUTCMonth();
    if (month !== previousMonth) {
      if (index > 0 || date.getUTCDate() <= 20) {
        const label = document.createElement('span');
        label.style.gridColumn = Math.min(week, weeks - 2) + ' / span 3';
        label.textContent = months.format(date);
        monthLabels.append(label);
      }
      previousMonth = month;
    }
  }

  scroller.style.setProperty('--weeks', weeks);
  const previousWidth = scroller.scrollWidth;
  const atLatest = scroller.hidden || previousWidth - scroller.scrollLeft - scroller.clientWidth < 5;
  dayGrid.replaceChildren(...rows);
  monthGrid.replaceChildren(monthLabels);
  summary.textContent = numbers.format(total) + ' contributions · Past 12 months';
  scroller.hidden = false;
  legend.hidden = false;
  if (atLatest) scroller.scrollLeft = scroller.scrollWidth;
  return rows;
}

function mountRepositoryList(section) {
  const list = section.querySelector('.github-repo-list');
  const openProject = mountGitHubProjectViewer(account);
  const search = section.querySelector('#github-repo-search');
  const language = section.querySelector('#github-repo-language');
  const sort = section.querySelector('#github-repo-sort');
  const status = section.querySelector('#github-repo-status');
  const total = section.querySelector('#github-repo-total');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const revealObserver = new IntersectionObserver((entries) => {
    let stagger = 0;
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || target.hidden || !list.contains(target)) continue;
      revealObserver.unobserve(target);
      if (reducedMotion.matches || target.matches(':focus-within')) continue;
      target.style.setProperty('--repo-enter-delay', Math.min(stagger++, 4) * 26 + 'ms');
      target.classList.add('repo-card-entering');
    }
  }, { rootMargin: '0px 0px -18px', threshold: .08 });
  for (const eventName of ['animationend', 'animationcancel']) {
    list.addEventListener(eventName, ({ target, animationName }) => {
      if (animationName === 'repo-card-enter') target.classList.remove('repo-card-entering');
    });
  }
  let cards = [];
  let signature;
  let source = '';

  function filterCards() {
    const terms = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const selectedLanguage = language.value;
    let visible = 0;
    for (const { item, keywords, repo } of cards) {
      const matches = (!selectedLanguage || selectedLanguage === (repo.language || unspecifiedLanguage)) &&
        terms.every((term) => keywords.includes(term));
      if (item.hidden === matches) item.hidden = !matches;
      if (matches) visible++;
    }
    const filtering = terms.length > 0 || Boolean(selectedLanguage);
    status.textContent = visible === 0 && filtering
      ? 'No repositories match your search.'
      : (filtering ? numbers.format(visible) + ' of ' : '') + numbers.format(cards.length) +
        (cards.length === 1 ? ' repository · ' : ' repositories · ') + source;
  }

  function updateLanguages() {
    const previous = language.value;
    const languages = [...new Set(cards.map(({ repo }) => repo.language).filter(Boolean))].sort(names.compare);
    const options = languages.map((name) => new Option(name, name));
    if (cards.some(({ repo }) => !repo.language)) options.push(new Option('No language detected', unspecifiedLanguage));
    language.options.length = 1;
    language.append(...options);
    language.value = options.some((option) => option.value === previous) ? previous : '';
  }

  function orderCards() {
    const ordered = [...cards];
    if (sort.value === 'name') {
      ordered.sort((a, b) => names.compare(a.title, b.title));
    } else {
      ordered.sort((a, b) => (b.repo.pushedAt ?? '').localeCompare(a.repo.pushedAt ?? ''));
    }
    list.append(...ordered.map(({ item }) => item));
  }

  search.addEventListener('input', filterCards);
  language.addEventListener('change', filterCards);
  sort.addEventListener('change', orderCards);

  function buildCard(repo, project) {
    const title = project?.title || repo.name;
    const overview = project?.overview || repo.description;
    const item = document.createElement('li');
    const heading = document.createElement('h4');
    const link = document.createElement('a');
    link.href = gitHub + '/' + encodeURIComponent(repo.name);
    link.textContent = title;
    if (openProject) {
      link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        openProject(repo, link);
      });
    }
    heading.append(link);
    item.append(heading);
    if (overview) {
      const description = document.createElement('p');
      description.textContent = overview;
      item.append(description);
    }
    const tags = [repo.language, repo.fork && 'Fork', repo.archived && 'Archived'].filter(Boolean);
    const pushed = Date.parse(repo.pushedAt);
    if (tags.length || Number.isFinite(pushed)) {
      const info = document.createElement('small');
      if (tags.length) {
        const metadata = document.createElement('span');
        metadata.textContent = tags.join(' · ');
        info.append(metadata);
      }
      if (Number.isFinite(pushed)) {
        const time = document.createElement('time');
        time.dateTime = repo.pushedAt;
        time.textContent = 'Pushed ' + dates.format(pushed);
        info.append(time);
      }
      item.append(info);
    }
    return { item, repo, title, keywords: [title, repo.name, overview, ...tags, ...(project?.technologies ?? [])].join(' ').toLowerCase() };
  }

  return (data, label, catalog) => {
    data = data.filter(({ name, fork, archived }) => selectedProjects.has(name) && !fork && !archived);
    const nextSignature = JSON.stringify(data);
    if (signature !== nextSignature) {
      signature = nextSignature;
      revealObserver.disconnect();
      cards = data.map((repo) => buildCard(repo, catalog[repo.name]));
      list.replaceChildren();
      updateLanguages();
      orderCards();
      for (const { item } of cards) revealObserver.observe(item);
    }
    source = label;
    search.disabled = false;
    language.disabled = false;
    sort.disabled = false;
    total.textContent = numbers.format(cards.length);
    filterCards();
  };
}

export function mountGitHubWork(section, requestSceneUpdate) {
  const calendarStatus = section.querySelector('#github-calendar-status');
  const showRepos = mountRepositoryList(section);
  let snapshot;
  const savedData = () => snapshot ??= readJSON(new URL('./portfolio-assets/github-snapshot.json', import.meta.url));
  let rows = [];
  let lastProgress;

  function renderCalendar(contributions) {
    rows = drawCalendar(section, contributions);
    lastProgress = undefined;
    requestSceneUpdate();
  }

  async function loadCalendar() {
    try {
      const { data } = await readJSON(calendarURL);
      if (!data.contributions?.length) throw new Error('Calendar is empty');
      renderCalendar(data.contributions);
      calendarStatus.textContent = 'Synced from GitHub’s public profile';
    } catch {
      try {
        const { data } = await savedData();
        renderCalendar(data.contributions);
        calendarStatus.textContent = 'Saved activity · ' + dates.format(new Date(data.capturedAt));
      } catch {
        // Keep the GitHub profile link available if neither source loads.
      }
    }
  }

  async function loadRepositories() {
    let finished = false;
    const projectNotes = loadProjectNotes();
    Promise.all([savedData(), projectNotes]).then(([{ data }, catalog]) => {
      if (!finished) showRepos(data.repositories, 'Checking GitHub for updates', catalog);
    }).catch(() => {});
    try {
      const [repositories, catalog] = await Promise.all([fetchRepositories(), projectNotes]);
      finished = true;
      showRepos(repositories, 'Synced from GitHub', catalog);
    } catch {
      finished = true;
      try {
        const { data } = await savedData();
        showRepos(data.repositories, 'Saved list · ' + dates.format(new Date(data.capturedAt)), await projectNotes);
      } catch {
        // Keep the GitHub repositories link available if neither source loads.
      }
    }
  }

  function draw(progress) {
    if (!rows.length || progress === lastProgress) return;
    lastProgress = progress;
    for (const [index, row] of rows.entries()) {
      const phase = Math.max(0, Math.min(1, (progress - index * .055) / .67));
      const reveal = 1 - (1 - phase) ** 2;
      row.style.opacity = (.27 + reveal * .73).toFixed(3);
      row.style.transform = reveal === 1 ? 'none' : 'translateY(' + ((1 - reveal) * 14).toFixed(1) + 'px)';
    }
  }

  return { draw, ready: Promise.all([loadCalendar(), loadRepositories()]) };
}
