export function mountProjectViewer(projects) {
  const viewer = document.querySelector('#project-viewer');
  if (typeof viewer?.showModal !== 'function') return;

  const category = viewer.querySelector('.viewer-category');
  const title = viewer.querySelector('#viewer-title');
  const description = viewer.querySelector('.viewer-description');
  const details = viewer.querySelector('.viewer-details');
  const indexLabel = viewer.querySelector('.viewer-index');
  const stack = viewer.querySelector('.viewer-stack');
  const workflow = viewer.querySelector('.viewer-workflow');
  const content = viewer.querySelector('.viewer-content');
  const demo = viewer.querySelector('.viewer-demo');
  const art = viewer.querySelector('.viewer-art');
  const previous = viewer.querySelector('.viewer-previous');
  const next = viewer.querySelector('.viewer-next');
  const close = viewer.querySelector('.viewer-close');
  let currentIndex = 0;
  let opener;

  function openProject(index, trigger) {
    opener = trigger;
    showProject(index);
    viewer.showModal();
  }

  function showProject(index) {
    currentIndex = (index + projects.length) % projects.length;
    const project = projects[currentIndex];
    const name = project.querySelector('h3').textContent;
    const summary = project.querySelector('.project-copy > p:not(.eyebrow)');
    const technologies = project.dataset.stack.split(',').map((name) => {
      const item = document.createElement('li');
      item.textContent = name.trim();
      return item;
    });

    category.textContent = project.querySelector('.eyebrow').textContent;
    title.textContent = name;
    description.textContent = summary.textContent;
    details.textContent = project.querySelector('details p').textContent;
    indexLabel.textContent = (currentIndex + 1) + ' / ' + projects.length;
    workflow.replaceChildren(...Array.from(project.querySelectorAll('.project-workflow li'), (step) => step.cloneNode(true)));
    stack.replaceChildren(...technologies);
    art.replaceChildren(project.querySelector('.project-visual').cloneNode(true));
    const demoUrl = project.querySelector('.project-demo')?.href;
    demo.hidden = !demoUrl;
    if (demoUrl) demo.href = demoUrl;
    else demo.removeAttribute('href');
    content.scrollTop = 0;
  }

  projects.forEach((project, index) => {
    const fallback = project.querySelector('details');
    const button = document.createElement('button');
    button.className = 'viewer-trigger';
    button.type = 'button';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-label', 'View project: ' + project.querySelector('h3').textContent);
    button.textContent = 'View project ↗';
    button.addEventListener('click', () => openProject(index, button));
    fallback.hidden = true;
    fallback.after(button);
  });

  previous.addEventListener('click', () => showProject(currentIndex - 1));
  next.addEventListener('click', () => showProject(currentIndex + 1));
  viewer.addEventListener('keydown', (event) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    showProject(currentIndex + (event.key === 'ArrowLeft' ? -1 : 1));
  });

  viewer.addEventListener('click', (event) => {
    if (event.target === viewer) close.click();
  });

  viewer.addEventListener('close', () => {
    opener?.focus({ preventScroll: true });
  });

  return openProject;
}
