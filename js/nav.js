// ============================================================
// TEN GRAND — Nav Philosophy dropdown
// Shared across every page that includes _includes/nav.html, so it
// lives in its own small file rather than js/main.js (homepage-only,
// much larger bundle).
// ============================================================

(() => {
  // Pointer taps should not leave a focus ring; keyboard navigation still should.
  const root = document.documentElement;
  document.addEventListener('pointerdown', () => {
    root.dataset.inputModality = 'pointer';
  }, true);
  document.addEventListener('keydown', (event) => {
    if (['Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      root.dataset.inputModality = 'keyboard';
    }
  }, true);

  function initNavDropdown() {
    const trigger = document.getElementById('nav-philosophy-trigger');
    const menu = document.getElementById('nav-philosophy-menu');
    if (!trigger || !menu) return;

    const dropdown = trigger.closest('.nav__dropdown');
    const navInner = trigger.closest('.nav__inner');
    const grandScheme = navInner.querySelector('.nav__item--inverse');

    function alignMenu() {
      if (!dropdown || !grandScheme) return;
      const width = grandScheme.getBoundingClientRect().left - dropdown.getBoundingClientRect().left;
      menu.style.setProperty('--nav-menu-width', `${width}px`);
    }

    alignMenu();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(alignMenu);
      Array.from(navInner.children).forEach((item) => observer.observe(item));
    }
    window.addEventListener('resize', alignMenu);
    window.addEventListener('load', alignMenu);

    function close() {
      menu.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
    }

    function open() {
      alignMenu();
      menu.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
    }

    trigger.addEventListener('click', () => {
      if (menu.hidden) open();
      else close();
    });

    menu.addEventListener('click', (event) => {
      if (event.target.closest('.nav__dropdown-link')) close();
    });

    document.addEventListener('click', (event) => {
      if (menu.hidden) return;
      if (event.target === trigger || trigger.contains(event.target)) return;
      if (event.target === menu || menu.contains(event.target)) return;
      close();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !menu.hidden) {
        close();
        trigger.focus();
      }
    });
  }

  // Homepage only: once the Director section reaches the upper part of the
  // screen (by scrolling or by tapping the DIRECTOR link) the nav's current-page
  // marker moves from PHILOSOPHY to DIRECTOR; above that it stays on PHILOSOPHY.
  function initDirectorMarker() {
    const philosophy = document.getElementById('nav-philosophy-trigger');
    const director = document.getElementById('director');
    const link = document.querySelector('.nav__inner a.nav__item[href$="#director"]');
    if (!philosophy || !director || !link) return;
    if (philosophy.getAttribute('aria-current') !== 'page') return;

    let ticking = false;
    function update() {
      ticking = false;
      const nav = document.querySelector('.nav');
      const navBottom = nav ? nav.getBoundingClientRect().bottom : 0;
      const trigger = navBottom + window.innerHeight * 0.3;
      const onDirector = director.getBoundingClientRect().top <= trigger;
      if (onDirector) {
        philosophy.removeAttribute('aria-current');
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
        philosophy.setAttribute('aria-current', 'page');
      }
    }
    function schedule() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    }

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('load', schedule);
    update();
  }

  document.addEventListener('DOMContentLoaded', () => {
    initNavDropdown();
    initDirectorMarker();
  });
})();
