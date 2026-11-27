/* Shared presentation only: no issue records, simulator state or storage access. */
(function () {
  'use strict';
  const sun = '<svg class="theme-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const moon = '<svg class="theme-moon" viewBox="0 0 24 24" fill="currentColor"><path d="M20.2 15.7A8.6 8.6 0 0 1 8.3 3.8a8.7 8.7 0 1 0 11.9 11.9Z"/></svg>';
  function syncButton(button, dark) {
    if (!button) return;
    button.classList.add('motion-theme-toggle');
    if (!button.querySelector('.theme-thumb')) {
      button.innerHTML = '<span class="theme-track" aria-hidden="true"><span class="theme-thumb">' + sun + moon + '</span><span class="theme-stars">·</span></span>';
      requestAnimationFrame(() => requestAnimationFrame(() => { button.dataset.motionReady = 'true'; }));
    }
    const action = dark ? 'Switch to light theme' : 'Switch to dark theme';
    button.setAttribute('aria-label', action);
    button.setAttribute('aria-pressed', String(dark));
    button.title = action;
  }
  window.AppAppearance = { syncButton };

  const routes = [
    'M80 0V230H350V510H190V1000',
    'M420 0V110H700V330H560V680H810V1000',
    'M1100 0V180H1350V460H1190V820H1510V1000',
    'M0 740H320V610H720V820H1040V610H1600',
    'M1600 100H1460V290H1000V550H850V1000',
    'M0 380H170V170H540V70H920V0'
  ];
  const paths = routes.map(path => '<path class="circuit-route" d="' + path + '"/>').join('');
  const lights = routes.map((path, index) => '<g class="circuit-light"><circle class="light-halo" r="19"/><circle class="light-ring" r="7"/><circle class="light-core" r="2.5"/><animateMotion dur="' + (22 + index * 3) + 's" begin="-' + (index * 4) + 's" repeatCount="indefinite" path="' + path + '"/></g>').join('');
  const svg = '<svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" focusable="false" xmlns="http://www.w3.org/2000/svg">' + paths + lights + '</svg>';
  const layers = [];
  function addLayer(parent, hero) {
    const layer = document.createElement('div');
    layer.className = 'ambient-circuit' + (hero ? ' ambient-circuit--hero' : '');
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = svg;
    parent.prepend(layer);
    layers.push(layer.querySelector('svg'));
  }
  addLayer(document.body, false);
  function decorateHeroes() {
    document.querySelectorAll('.hero').forEach(hero => {
      if (hero.querySelector('.ambient-circuit--hero')) return;
      hero.classList.add('ambient-hero');
      addLayer(hero, true);
    });
    updateMotion();
  }
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function updateMotion() {
    for (const svg of layers) {
      if (!svg.isConnected) continue;
      if (reducedMotion.matches || document.hidden) svg.pauseAnimations?.();
      else svg.unpauseAnimations?.();
    }
  }
  reducedMotion.addEventListener('change', updateMotion);
  document.addEventListener('visibilitychange', updateMotion);
  decorateHeroes();
  // KUKA renders its overview after loading the manual index.
  let scheduled = false;
  const content = document.getElementById('main');
  if (content) new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; decorateHeroes(); });
  }).observe(content, { childList: true, subtree: false });
})();
