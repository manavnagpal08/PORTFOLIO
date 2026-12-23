const account = 'manavnagpal08';
const gitHub = 'https://github.com/' + account;
const reposURL = 'https://api.github.com/users/' + account + '/repos?type=owner&sort=pushed&per_page=100';
const calendarURL = 'https://github-contributions-api.jogruber.de/v4/' + account + '?y=last';
const numbers = new Intl.NumberFormat('en');
const months = new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' });
const dates = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' });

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
  return repositories.map(({ name, description, language, fork, archived }) => ({
    name, description, language, fork, archived,
  }));
}

function drawCalendar(section, contributions) {
  const scroller = section.querySelector('.github-calendar');
  const dayGrid = scroller.querySelector('.github-days');
  const monthGrid = scroller.querySelector('.github-months');
  const summary = section.querySelector('#github-calendar-summary');
  const legend = section.querySelector('.github-legend');
  const dayCells = document.createDocumentFragment();
  const monthLabels = document.createDocumentFragment();
  const start = new Date(contributions[0].date + 'T00:00:00Z').getUTCDay();
  const weeks = Math.ceil((start + contributions.length) / 7);
  let previousMonth = -1;
  let total = 0;

  for (const [index, day] of contributions.entries()) {
    const date = new Date(day.date + 'T00:00:00Z');
    const week = Math.floor((start + index) / 7) + 1;
    const weekday = date.getUTCDay() + 1;
    const count = numbers.format(day.count);
    const cell = document.createElement('span');
    cell.dataset.level = day.level;
    cell.title = count + (day.count === 1 ? ' contribution · ' : ' contributions · ') + dates.format(date);
    cell.style.gridArea = weekday + ' / ' + week;
    dayCells.append(cell);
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
  dayGrid.replaceChildren(dayCells);
  monthGrid.replaceChildren(monthLabels);
  summary.textContent = numbers.format(total) + ' contributions · Past 12 months';
  scroller.hidden = false;
  legend.hidden = false;
  if (atLatest) scroller.scrollLeft = scroller.scrollWidth;
}

function mountRepositoryList(section) {
  const list = section.querySelector('.github-repo-list');
  const search = section.querySelector('#github-repo-search');
  const status = section.querySelector('#github-repo-status');
  const total = section.querySelector('#github-repo-total');
  let repositories = [];
  let source = '';

  function render() {
    const query = search.value.trim().toLowerCase();
    const matches = repositories.filter((repo) => [repo.name, repo.description, repo.language]
      .some((value) => value?.toLowerCase().includes(query)));
    const cards = document.createDocumentFragment();

    for (const repo of matches) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = gitHub + '/' + encodeURIComponent(repo.name);
      link.textContent = repo.name;
      item.append(link);
      if (repo.description) {
        const description = document.createElement('p');
        description.textContent = repo.description;
        item.append(description);
      }
      const tags = [repo.language, repo.fork && 'Fork', repo.archived && 'Archived'].filter(Boolean);
      if (tags.length) {
        const info = document.createElement('small');
        info.textContent = tags.join(' · ');
        item.append(info);
      }
      cards.append(item);
    }

    list.replaceChildren(cards);
    status.textContent = query
      ? numbers.format(matches.length) + ' of ' + numbers.format(repositories.length) + ' repositories · ' + source
      : source;
  }
  search.addEventListener('input', render);

  return (data, label) => {
    repositories = data;
    source = label;
    search.disabled = false;
    total.textContent = numbers.format(repositories.length);
    render();
  };
}

export function mountGitHubWork(section) {
  const calendarStatus = section.querySelector('#github-calendar-status');
  const showRepos = mountRepositoryList(section);
  let snapshot;
  const savedData = () => snapshot ??= readJSON(new URL('./portfolio-assets/github-snapshot.json', import.meta.url));

  async function loadCalendar() {
    try {
      const { data } = await readJSON(calendarURL);
      if (!data.contributions?.length) throw new Error('Calendar is empty');
      drawCalendar(section, data.contributions);
      calendarStatus.textContent = 'Synced from GitHub’s public profile';
    } catch {
      try {
        const { data } = await savedData();
        drawCalendar(section, data.contributions);
        calendarStatus.textContent = 'Saved activity · ' + dates.format(new Date(data.capturedAt));
      } catch {
        // Keep the GitHub profile link available if neither source loads.
      }
    }
  }

  async function loadRepositories() {
    try {
      const repositories = await fetchRepositories();
      showRepos(repositories, 'Synced from GitHub · Recently pushed first');
    } catch {
      try {
        const { data } = await savedData();
        showRepos(data.repositories, 'Saved list · ' + dates.format(new Date(data.capturedAt)));
      } catch {
        // Keep the GitHub repositories link available if neither source loads.
      }
    }
  }

  loadCalendar();
  loadRepositories();
}
