const catalogUrl = new URL('./portfolio-assets/github-project-notes.json', import.meta.url);
const missingOverview = 'A project overview isn’t available here. Open the repository on GitHub to explore the source files.';
let notes;
let openGitHubProject;

export function loadProjectNotes() {
  notes ??= fetch(catalogUrl, { signal: AbortSignal.timeout(4500) })
    .then((response) => response.ok ? response.json() : {}).catch(() => ({}));
  return notes;
}

function demoURL(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password &&
      !['github.com', 'www.github.com'].includes(url.hostname) ? url.href : '';
  } catch {
    return '';
  }
}

function readmeOverview(markdown) {
  const prose = markdown.slice(0, 12000)
    .replace(/<!--[^]*?-->/g, '')
    .replace(/^[ \t]*```[\s\S]*?^[ \t]*```.*$/gm, '')
    .split(/\r?\n\s*\r?\n/);

  for (const paragraph of prose) {
    const opening = paragraph.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .split(/\r?\n/)
      .filter((line) => !/^\s*(?:[#>|<]|[-*+]\s|\d+\.\s)/.test(line))
      .join(' ')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_`]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (opening.length < 42 || !/[a-z]{2}\.?\s/i.test(opening) ||
      /^(?:this template|a new flutter project|getting started|welcome to|installation|run |install |first,|this is a \w+ project bootstrapped)/i.test(opening)) continue;

    if (opening.length <= 380) return opening;
    return opening.slice(0, 377).replace(/\s+\S*$/, '') + '…';
  }
  return '';
}

export function mountGitHubProjectViewer(account) {
  if (openGitHubProject) return openGitHubProject;
  const dialog = document.querySelector('#repo-viewer');
  if (typeof dialog?.showModal !== 'function') return null;

  const title = dialog.querySelector('#repo-viewer-title');
  const name = dialog.querySelector('.repo-viewer-name');
  const description = dialog.querySelector('.repo-viewer-description');
  const stack = dialog.querySelector('.viewer-stack');
  const stackNote = dialog.querySelector('.repo-viewer-stack-note');
  const repository = dialog.querySelector('.repo-viewer-repository');
  const demo = dialog.querySelector('.repo-viewer-demo');
  const content = dialog.querySelector('.viewer-content');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const readmes = new Map();
  let opener;
  let request;
  let closing;

  function paintStack(technologies, languages) {
    const items = technologies.length ? technologies : languages;
    stack.hidden = items.length === 0;
    stack.replaceChildren(...items.map((tech) => {
      const item = document.createElement('li');
      item.textContent = tech;
      return item;
    }));
    stackNote.textContent = technologies.length ? ''
      : languages.length ? 'Languages detected by GitHub.' : 'No technology details have been published.';
  }

  function paintDemo(value) {
    const url = demoURL(value);
    demo.hidden = !url;
    if (url) demo.href = url;
    else demo.removeAttribute('href');
  }

  async function fetchReadme(repo, signal) {
    if (readmes.has(repo)) return readmes.get(repo);
    const url = 'https://api.github.com/repos/' + account + '/' + encodeURIComponent(repo) + '/readme';
    const response = await fetch(url, {
      headers: { Accept: 'application/vnd.github.raw+json' },
      signal: AbortSignal.any([signal, AbortSignal.timeout(4500)]),
    });
    if (!response.ok && response.status !== 404) return '';
    const overview = response.ok ? readmeOverview(await response.text()) : '';
    readmes.set(repo, overview);
    return overview;
  }

  function dismiss() {
    if (!dialog.open || closing) return;
    request?.abort();
    if (reducedMotion.matches) {
      dialog.close();
      return;
    }
    closing = dialog.animate(
      [{ opacity: getComputedStyle(dialog).opacity }, { opacity: 0, transform: 'translateY(8px) scale(.99)' }],
      { duration: 140, easing: 'ease-in', fill: 'forwards' },
    );
    closing.finished.then(() => dialog.close(), () => {});
  }

  dialog.querySelector('.viewer-close').addEventListener('click', dismiss);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dismiss();
  });
  dialog.addEventListener('close', () => {
    request?.abort();
    closing?.cancel();
    closing = undefined;
    const replacement = opener?.isConnected ? opener : [...document.querySelectorAll('.github-repo-list a')]
      .find((link) => link.href === opener?.href);
    const focusTarget = replacement ?? document.querySelector('#github-repo-search');
    focusTarget?.focus({ preventScroll: true });
  });

  openGitHubProject = async (repo, trigger) => {
    if (dialog.open) return;
    opener = trigger;
    request = new AbortController();
    const { signal } = request;
    const languages = repo.language ? [repo.language] : [];
    title.textContent = repo.name;
    name.textContent = account + '/' + repo.name;
    repository.href = 'https://github.com/' + account + '/' + encodeURIComponent(repo.name);
    description.textContent = repo.description || 'Looking up the project overview…';
    paintStack([], languages);
    paintDemo(repo.homepage);
    dialog.showModal();
    content.scrollTop = 0;

    const catalog = await loadProjectNotes();
    if (signal.aborted) return;
    const project = Object.hasOwn(catalog, repo.name) ? catalog[repo.name] : {};
    title.textContent = project.title || repo.name;
    paintStack(project.technologies || [], project.languages || languages);
    paintDemo(project.demo || repo.homepage || project.homepage);

    let overview = project.overview || repo.description;
    if (!overview) overview = await fetchReadme(repo.name, signal).catch(() => '');
    if (!signal.aborted) description.textContent = overview || missingOverview;
  };
  return openGitHubProject;
}
