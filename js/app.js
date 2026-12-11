import { initSanctuary3D } from './sanctuary3d.js';
import { initRecommender, initBookingSystem } from './booking.js';
import { initReceptionPortal } from './reception.js';

function initApp() {
  const mainPublic = document.getElementById('publicSite');
  const receptionView = document.getElementById('reception');
  const burger = document.getElementById('burger');
  const drawer = document.getElementById('drawer');

  // Dynamic canonical & og:url for SEO
  const canonical = document.querySelector('link[rel="canonical"]');
  if (canonical && window.location.origin.startsWith('http')) {
    const cleanUrl = window.location.origin + window.location.pathname;
    canonical.setAttribute('href', cleanUrl);
    const ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute('content', cleanUrl);
  }

  // Mobile menu drawer
  if (burger && drawer) {
    burger.addEventListener('click', () => {
      const open = drawer.classList.toggle('open');
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    });
    drawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        drawer.classList.remove('open');
        burger.setAttribute('aria-expanded', 'false');
      });
    });
  }

  // Rate table tabs with keyboard navigation
  const tabs = Array.from(document.querySelectorAll('.tab'));
  const panels = Array.from(document.querySelectorAll('.panel'));
  function showRateTab(id, focus) {
    tabs.forEach((t) => {
      const active = t.id === `tab-${id}`;
      t.setAttribute('aria-selected', String(active));
      t.tabIndex = active ? 0 : -1;
      if (active && focus) t.focus();
    });
    panels.forEach((p) => {
      p.hidden = p.id !== `panel-${id}`;
    });
  }

  tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => showRateTab(tab.id.replace('tab-', ''), false));
    tab.addEventListener('keydown', (e) => {
      let next = null;
      if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
      if (e.key === 'ArrowLeft') next = (idx + tabs.length - 1) % tabs.length;
      if (e.key === 'Home') next = 0;
      if (e.key === 'End') next = tabs.length - 1;
      if (next !== null) {
        e.preventDefault();
        showRateTab(tabs[next].id.replace('tab-', ''), true);
      }
    });
  });

  // Initialize interactive modules
  initSanctuary3D();
  const bookingCtrl = initBookingSystem();
  const receptionCtrl = initReceptionPortal();

  if (bookingCtrl) {
    initRecommender((treatmentId, forcedMode) => {
      bookingCtrl.prefillBooking(treatmentId, forcedMode);
    });

    document.querySelectorAll('[data-book-mode]').forEach((card) => {
      card.addEventListener('click', (e) => {
        e.preventDefault();
        setView('public');
        const mode = card.getAttribute('data-book-mode');
        bookingCtrl.selectMode(mode);
      });
    });
  }

  // View routing (public site vs receptionist desk, plus ?page= deep links)
  function setView(viewName, scrollTargetId) {
    const isReception = viewName === 'reception';
    if (mainPublic) mainPublic.hidden = isReception;
    if (receptionView) receptionView.hidden = !isReception;

    document.querySelectorAll('[data-nav-view]').forEach((a) => {
      const target = a.getAttribute('data-nav-view');
      a.setAttribute('aria-current', target === viewName ? 'page' : 'false');
    });

    if (isReception && receptionCtrl) {
      receptionCtrl.openPortal();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (scrollTargetId) {
      const targetEl = document.getElementById(scrollTargetId);
      if (targetEl) {
        setTimeout(() => targetEl.scrollIntoView({ behavior: 'smooth' }), 30);
      }
    }
  }

  // Handle navigation clicks cleanly via SPA navigation
  document.querySelectorAll('a[data-route]').forEach((link) => {
    link.addEventListener('click', (e) => {
      const route = link.getAttribute('data-route');
      if (!route) return;
      e.preventDefault();
      if (route === 'reception') {
        history.pushState({ view: 'reception' }, '', '?page=reception');
        setView('reception');
      } else {
        const targetId = route === 'home' ? '' : route;
        const nextUrl = route === 'home' ? window.location.pathname : `${window.location.pathname}#${route}`;
        history.pushState({ view: 'public', targetId }, '', nextUrl);
        setView('public', targetId);
        if (route === 'home') window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  });

  // Back to public site button inside reception desk
  const backBtn = document.getElementById('recBackHomeBtn');
  if (backBtn) {
    backBtn.addEventListener('click', () => {
      history.pushState({ view: 'public' }, '', window.location.pathname);
      setView('public');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  function syncFromLocation() {
    const params = new URLSearchParams(window.location.search);
    const page = params.get('page');
    if (page === 'reception') {
      setView('reception');
      return;
    }
    const sectionMap = {
      services: 'services',
      rates: 'rates',
      about: 'about',
      areas: 'areas',
      faq: 'faq',
      contact: 'book',
      book: 'book',
    };
    const target = sectionMap[page] || (window.location.hash ? window.location.hash.slice(1) : '');
    setView('public', target);
  }

  window.addEventListener('popstate', syncFromLocation);
  syncFromLocation();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
