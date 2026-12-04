(() => {
  const menu = document.querySelector('[data-nav-drawer]');
  const trigger = document.querySelector('.mobile-menu-toggle');
  if (!menu || !trigger) return;
  let previousOverflow = '';
  const buttons = () => [...menu.querySelectorAll('a[href], button:not(:disabled), input:not(:disabled), [tabindex="0"]')]
    .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  function setOpen(open) {
    if (open === menu.classList.contains('open')) return;
    if (open) previousOverflow = document.body.style.overflow;
    menu.classList.toggle('open', open);
    trigger.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : previousOverflow;
    menu.inert = !open;
    if (open) buttons()[0]?.focus({ preventScroll:true });
    else if (trigger.getClientRects().length) trigger.focus({ preventScroll:true });
  }
  window.rstreetNavigation = { toggle:() => setOpen(!menu.classList.contains('open')), close:() => setOpen(false) };
  menu.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || !menu.classList.contains('open')) return;
    const items = buttons(), first = items[0], last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  });
  window.addEventListener('resize', () => {
    if (menu.classList.contains('open') && !trigger.getClientRects().length) setOpen(false);
  });
  window.addEventListener('pageshow', event => { if (event.persisted) setOpen(false); });
})();
