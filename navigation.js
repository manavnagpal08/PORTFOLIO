export function mountNavigation(header) {
  const toggle = header.querySelector('.nav-toggle');
  const menu = header.querySelector('#main-navigation');
  const compact = matchMedia('(max-width: 820px)');
  header.classList.add('has-menu');
  toggle.hidden = false;

  function setOpen(open, restoreFocus = false) {
    toggle.setAttribute('aria-expanded', String(open));
    if (restoreFocus) toggle.focus();
  }

  toggle.addEventListener('click', () => {
    setOpen(toggle.getAttribute('aria-expanded') === 'false');
  });

  menu.addEventListener('click', (event) => {
    if (!compact.matches) return;
    const link = event.target.closest('a');
    if (!link) return;
    const target = link.hash && document.getElementById(link.hash.slice(1));
    setOpen(false, !target);
    if (target) {
      // Let the link set the URL and scroll, while sending keyboard focus to the section.
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || toggle.getAttribute('aria-expanded') !== 'true') return;
    setOpen(false, true);
  });

  document.addEventListener('pointerdown', (event) => {
    if (!header.contains(event.target)) setOpen(false);
  });

  compact.addEventListener('change', () => setOpen(false));
}
