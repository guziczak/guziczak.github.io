/* Optional optical feedback. Neither side starts a camera without a user action. */
(function (root) {
  'use strict';
  function create({ ui, receiver, sender, recommendedRate, drawQR, clearQR, createScanner, scanCamera,
    beforeStart, onFeedback, onLoss }) {
    const panel = ui['auto-return-panel'], canvas = ui['auto-return-canvas'];
    const video = ui['auto-feedback-video'], startButton = ui['auto-feedback-start'], stopButton = ui['auto-feedback-stop'];
    const returnHelp = ui['auto-return-help'].textContent;
    const tracker = root.WGLive.createTracker();
    const now = () => root.performance.now();
    const epoch = Date.now() - now();
    let tick = 0, returnTimer = null, lastKey = null;
    let generation = 0, stream = null, scanner = null, cancel = null, lossTimer = null, current = null;

    function clearReturn() {
      if (returnTimer !== null) root.clearTimeout(returnTimer);
      returnTimer = lastKey = null;
      if (!panel.hidden) clearQR(canvas);
      panel.hidden = true;
      ui['auto-return-status'].textContent = '';
    }
    function refresh() {
      if (ui['auto-return-help'].textContent !== returnHelp) ui['auto-return-help'].textContent = returnHelp;
      const collector = !document.hidden && ui['auto-return-enabled'].checked && ui['feedback-panel'].hidden && receiver();
      if (!collector) { clearReturn(); return; }
      const state = collector.state;
      if (!state || state.version < 3) { clearReturn(); return; }
      const key = [state.id, state.currentSegment, state.completedSegments, state.complete].join('/');
      if (key === lastKey && returnTimer !== null) return;
      if (returnTimer !== null) root.clearTimeout(returnTimer);
      returnTimer = null;
      let bytes, matrix;
      try {
        tick = Math.max(tick + 1, Math.floor(epoch + now()));
        bytes = root.WGLive.encode(collector, tick >>> 0, recommendedRate());
        if (!bytes) {
          // No live binding after reopening a store, or a segment write in progress.
          // Keep the last QR stationary during a write. A repeated tick expires.
          if (state.currentSegment == null) clearReturn();
          return;
        }
        matrix = root.WGQR.encodeBytes(bytes);
        panel.hidden = false;
        drawQR(matrix, canvas);
        lastKey = key;
        const progress = state.version === 4
          ? 'Zapisane części ' + state.completedSegments + '/' + state.segmentCount
          : 'Odebrane fragmenty ' + state.received + '/' + state.total;
        ui['auto-return-status'].textContent = state.complete
          ? 'Plik sprawdzony. Pozostaw kod widoczny do potwierdzenia na nadajniku.' : progress + '. Pozostaw kod w kadrze nadajnika.';
        // Keep sending a heartbeat when no new source packet can be decoded.
        if (!state.complete) returnTimer = root.setTimeout(() => { returnTimer = null; refresh(); }, 1000);
      } catch {
        clearReturn();
        ui['auto-return-help'].textContent = 'Nie udało się utworzyć kodu. Możesz użyć ręcznego potwierdzenia.';
      } finally { bytes?.fill(0); matrix?.data.fill(0); }
    }

    function status(text) { ui['auto-feedback-status'].textContent = text; }
    function stop(text = '') {
      generation++;
      if (lossTimer !== null) root.clearTimeout(lossTimer);
      lossTimer = null;
      cancel?.();
      cancel = null;
      scanner?.dispose();
      scanner = null;
      stream?.getTracks().forEach(track => track.stop());
      stream = null;
      if (video.srcObject) { video.pause(); video.srcObject = null; }
      video.hidden = true;
      startButton.hidden = false;
      stopButton.hidden = true;
      if (current) onLoss();
      current = null;
      tracker.reset();
      status(text);
    }
    function process(bytes) {
      const state = sender();
      if (!state) return;
      let packet;
      try { packet = root.WGLive.read(Uint8Array.from(bytes), state.series, state.largeSender); }
      catch { return; } // A data QR or an ACK for another session must have no effect.
      if (current !== state.series) {
        tracker.reset();
        current = state.series;
      }
      const decision = tracker.observe(packet, { ...state, now: now() });
      if (!decision) return;
      if (packet.complete) {
        stop('Odbiornik potwierdził sprawdzenie pliku.');
        onFeedback(packet, decision);
        return;
      }
      if (lossTimer !== null) root.clearTimeout(lossTimer);
      lossTimer = root.setTimeout(() => {
        lossTimer = null;
        onLoss();
        status('Brak aktualnego potwierdzenia. Wznawiam zwykły dobór pakietów.');
      }, 5000);
      status(packet.feedback
        ? 'Potwierdzono ' + packet.received + '/' + state.series.total + ' fragmentów · ' + decision.rate + ' zmian/s'
        : packet.missingSegments.length ? 'Część zapisana. Pozostało ' + packet.missingSegments.length + '.'
          : 'Czekam na sprawdzenie całego pliku.');
      onFeedback(packet, decision);
    }
    async function start() {
      if (document.hidden || !sender()) return;
      if (!root.isSecureContext || !root.navigator?.mediaDevices?.getUserMedia) {
        status('Dostęp do kamery wymaga HTTPS i obsługiwanej przeglądarki.');
        return;
      }
      beforeStart();
      stop();
      const token = generation;
      const active = () => token === generation && !document.hidden;
      startButton.hidden = true;
      stopButton.hidden = false;
      status('Uruchamiam kamerę do potwierdzeń…');
      try {
        const input = await root.WGVideo.requestCamera(1, ui['camera-profile'].value);
        if (!active()) { input.getTracks().forEach(track => track.stop()); return; }
        stream = input;
        input.getVideoTracks().forEach(track => track.addEventListener('ended', () => {
          if (active()) stop('Kamera została wyłączona.');
        }, { once: true }));
        video.muted = video.playsInline = true;
        video.hidden = false;
        video.srcObject = input;
        await video.play();
        if (!active()) return;
        scanner = createScanner();
        status('Szukam kodu zwrotnego z drugiego laptopa.');
        let next = 0;
        cancel = root.WGVideo.startVideoLoop(video, active, async () => {
          if (now() < next) return;
          next = now() + 200;
          const sample = await scanCamera(scanner, video);
          if (!active() || sample.busy || !sample.result) return;
          process(sample.result.bytes);
        }, () => { if (active()) stop('Nie udało się odczytać obrazu. Możesz użyć ręcznego potwierdzenia.'); });
      } catch (error) { if (active()) stop(root.WGVideo.cameraError(error)); }
    }
    startButton.addEventListener('click', start);
    stopButton.addEventListener('click', () => stop('Kamera do potwierdzeń wyłączona.'));
    ui['auto-return-enabled'].addEventListener('change', refresh);
    return { refresh, stop, fresh: series => current === series && tracker.fresh(now()) };
  }
  root.WGDuplex = Object.freeze({ create });
})(window);
