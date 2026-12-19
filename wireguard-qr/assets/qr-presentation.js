/* Presentation uses the existing QR canvases and playback controls. The grid
   keeps its dimensions when the toolbar fades out or a camera is toggled. */
(function (root) {
  'use strict';

  function create({ ui, redraw }) {
    const stage = ui['qr-result'];
    const toggle = ui['presentation-toggle'];
    const status = ui['presentation-status'];
    const classes = document.body.classList;
    const hint = 'Mysz lub Tab pokazuje sterowanie. Esc kończy prezentację.';
    let active = false;
    let fullscreen = false;
    let idleTimer = null;
    let wakeLock = null;
    let lockEpoch = 0;

    function reveal() {
      if (!active) return;
      classes.remove('presentation-idle');
      root.clearTimeout(idleTimer);
      idleTimer = root.setTimeout(() => {
        idleTimer = null;
        if (active) classes.add('presentation-idle');
      }, 2800);
    }

    function releaseScreen() {
      lockEpoch++;
      if (wakeLock) wakeLock.release().catch(() => {});
      wakeLock = null;
    }

    async function keepScreenOn() {
      if (!active || document.hidden || !root.navigator?.wakeLock?.request || wakeLock) return;
      const token = ++lockEpoch;
      try {
        const acquired = await root.navigator.wakeLock.request('screen');
        if (token !== lockEpoch || !active || document.hidden) { await acquired.release(); return; }
        wakeLock = acquired;
        acquired.addEventListener('release', () => {
          if (wakeLock === acquired) wakeLock = null;
        }, { once: true });
      } catch {
        // Screen locking is optional and may be denied in battery saver mode.
      }
    }

    async function leaveFullscreen() {
      if (document.fullscreenElement !== stage) return;
      try { await document.exitFullscreen(); } catch { /* The browser may already be exiting. */ }
    }

    function exit(restoreFocus = true) {
      if (!active) return;
      active = false;
      fullscreen = false;
      root.clearTimeout(idleTimer);
      idleTimer = null;
      classes.remove('presentation-idle');
      classes.remove('qr-presentation');
      toggle.setAttribute('aria-pressed', 'false');
      status.textContent = '';
      releaseScreen();
      void leaveFullscreen();
      stage.scrollTop = 0;
      if (restoreFocus) toggle.focus({ preventScroll: true });
      redraw();
    }

    async function enter() {
      if (active || stage.hidden || !classes.contains('qr-expanded') || classes.contains('qr-calibrating')) return;
      active = true;
      stage.scrollTop = 0;
      classes.add('qr-presentation');
      toggle.setAttribute('aria-pressed', 'true');
      status.textContent = hint;
      reveal();
      redraw();
      void keepScreenOn();
      if (document.fullscreenEnabled !== false && !document.fullscreenElement && stage.requestFullscreen) {
        try {
          await stage.requestFullscreen();
          // A reset or a rapid second click may have closed the view meanwhile.
          if (!active) { void leaveFullscreen(); return; }
          fullscreen = document.fullscreenElement === stage;
          if (fullscreen) return;
        } catch { /* Retain the same controls and layout in the browser tab. */ }
      }
      if (active) status.textContent = 'Widok w karcie. ' + hint;
    }

    toggle.hidden = false;
    toggle.addEventListener('click', () => active ? exit() : enter());
    stage.addEventListener('pointermove', reveal, { passive: true });
    stage.addEventListener('pointerdown', reveal, { passive: true });
    stage.addEventListener('focusin', reveal);
    // Reveal controls before the expanded view's existing Tab/Escape handler.
    document.addEventListener('keydown', reveal, true);
    document.addEventListener('fullscreenchange', () => {
      if (!active) return;
      if (document.fullscreenElement === stage) {
        fullscreen = true;
        redraw();
      } else if (fullscreen) exit();
    });
    document.addEventListener('visibilitychange', () => {
      if (!active) return;
      if (document.hidden) releaseScreen();
      else { reveal(); void keepScreenOn(); }
    });
    return Object.freeze({ get active() { return active; }, exit, reveal });
  }

  root.WGPresentation = Object.freeze({ create });
})(window);
