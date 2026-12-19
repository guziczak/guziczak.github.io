(function (root) {
  'use strict';

  function create({ ui, telemetry, message, byteCount, state }) {
    let lastTelemetryPaint = 0;
    let copyingDiagnostics = false;
    let metrics;

    function resetMetrics() {
      metrics = { started: window.performance.now(), lastPaint: 0, latency: 0, attempts: 0, successes: 0, events: [], rate: 0, recommended: 2 };
      ui['scan-metrics'].hidden = true;
      ui['scan-rate'].textContent = '';
      ui['scan-latency'].textContent = '';
      ui['scan-advice'].textContent = '';
    }
    function recordScan(sample, delta = 0, force = false) {
      const { receiverSnapshot } = state();
      const now = window.performance.now();
      metrics.attempts += 1;
      if (sample.result) metrics.successes += 1;
      metrics.latency = metrics.attempts === 1 ? sample.decodeMs : metrics.latency * 0.8 + sample.decodeMs * 0.2;
      if (delta > 0) metrics.events.push({ time: now, delta });
      metrics.events = metrics.events.filter((event) => now - event.time <= 5000);
      const elapsed = Math.max(1, Math.min(5, (now - metrics.started) / 1000));
      metrics.rate = metrics.events.reduce((sum, event) => sum + event.delta, 0) / elapsed;
      if (metrics.attempts >= 8 && now - metrics.started >= 1500) {
        // The latest-frame loop removes the old extra camera-frame wait. Keep a
        // margin below both measured decoder capacity and actual scan cadence.
        const observedRate = metrics.attempts * 1000 / Math.max(1000, now - metrics.started);
        let safeRate = Math.min(0.75 * 1000 / (metrics.latency + 5), observedRate * 0.85);
        // One camera sample may decode up to twenty symbols; the suggested rate is display changes/s.
        const successRatio = metrics.successes / metrics.attempts;
        if (successRatio < 0.5) safeRate = Math.min(safeRate, 2);
        if (successRatio < 0.2) safeRate = 1;
        metrics.recommended = (receiverSnapshot?.version >= 3 ? [20, 15, 10, 5, 2, 1] : [10, 5, 2, 1]).find((rate) => rate <= safeRate) || 1;
      }
      if (!force && metrics.lastPaint && now - metrics.lastPaint < 250) return;
      metrics.lastPaint = now;
      ui['scan-metrics'].hidden = false;
      ui['scan-rate'].textContent = `${metrics.rate.toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} /s`;
      ui['scan-latency'].textContent = `${Math.round(metrics.latency)} ms`;
      ui['scan-advice'].textContent = metrics.attempts < 8 || now - metrics.started < 1500
        ? 'Zbieram pomiary. Licznik pokazuje nowe, użyteczne fragmenty — powtórzenia nie zwiększają wyniku.'
        : ui['auto-return-enabled'].checked && receiverSnapshot?.version >= 3
          ? 'Nadajnik z włączoną kamerą do potwierdzeń może dostosować tempo do postępu odbioru.'
        : `Propozycja: ${metrics.recommended} zmian/s. Przekaż ją nadajnikowi kodem zwrotnym; tempo nie zmienia się automatycznie na drugim urządzeniu.`;
    }
    function resetTelemetry() {
      if (telemetry) telemetry.reset();
      lastTelemetryPaint = 0;
      copyingDiagnostics = false;
      ui['transfer-telemetry'].hidden = true;
      ui['telemetry-title'].textContent = 'Statystyki odbioru';
      ui['telemetry-status'].textContent = '';
      for (const field of ['duration', 'speed', 'useful', 'read']) ui[`telemetry-${field}`].textContent = '—';
      ui['telemetry-detail'].textContent = '';
      ui['copy-diagnostics'].disabled = true;
      ui['diagnostics-text'].value = '';
      ui['diagnostics-text'].hidden = true;
      message('diagnostics-message');
    }
    function startCameraTelemetry(stream) {
      let settings = {};
      try { settings = stream.getVideoTracks()[0]?.getSettings?.() || {}; } catch { /* Optional metadata must not stop reception. */ }
      telemetry.startCamera({ width: settings.width, height: settings.height, frameRate: settings.frameRate });
      renderTelemetry(true);
    }
    function renderTelemetry(force = false) {
      if (!telemetry) return;
      const now = window.performance.now();
      if (!force && lastTelemetryPaint && now - lastTelemetryPaint < 250) return;
      lastTelemetryPaint = now;
      const { receiverSnapshot, cameraStream, largeResumeBytes } = state();
      const data = telemetry.snapshot();
      const transfer = data.transfer;
      ui['transfer-telemetry'].hidden = !transfer;
      ui['copy-diagnostics'].disabled = !transfer || copyingDiagnostics;
      if (!transfer) return;
      const count = (value) => Number(value || 0).toLocaleString('pl-PL');
      const decimal = (value) => Number(value || 0).toLocaleString('pl-PL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      const milliseconds = (value) => Number.isFinite(value) ? `${decimal(value)} ms` : 'brak pomiaru';
      const protocol = transfer.version === 0 ? 'Pojedynczy QR' : `WGQR v${transfer.version}`;
      ui['telemetry-title'].textContent = 'Statystyki odbioru';
      ui['telemetry-status'].textContent = data.complete
        ? transfer.version === 0 ? 'Odczytany' : 'Zakończony'
        : cameraStream ? 'W trakcie' : 'Wstrzymany';
      ui['telemetry-duration'].textContent = `${decimal(data.elapsedMs / 1000)} s`;
      ui['telemetry-speed'].textContent = transfer.version === 0 ? 'nie dotyczy'
        : !data.complete ? 'po ukończeniu'
        : !Number.isFinite(data.averageBytesPerSecond) ? 'brak pomiaru czasu'
        : data.averageBytesPerSecond >= 1024 ? `${decimal(data.averageBytesPerSecond / 1024)} KiB/s`
          : `${decimal(data.averageBytesPerSecond)} B/s`;
      ui['telemetry-useful'].textContent = `${count(data.usefulUnits)} / ${count(transfer.total)}`;
      ui['telemetry-read'].textContent = count(data.qrReads);
      const video = data.video;
      const resolution = video && video.width && video.height ? `${count(video.width)} × ${count(video.height)}` : 'brak danych';
      const reportedFps = video && Number.isFinite(video.frameRate) ? `${decimal(video.frameRate)} kl./s` : 'brak danych';
      const pixels = data.lastScanPixels;
      ui['telemetry-detail'].textContent = [
        `Czas od pierwszej przyjętej porcji do wyniku: ${decimal(data.elapsedMs / 1000)} s (łącznie z przerwami).`,
        `Aktywny czas kamery: ${decimal(data.cameraActiveMs / 1000)} s; uruchomienia: ${count(data.cameraStarts)}.`,
        `Analizowane klatki kamery: ${count(data.cameraAttempts)}; obszary dekodowania: ${count(data.decodeAttempts)}; poprawne odczyty QR: ${count(data.opticalReads)}.`,
        `QR odczytane z obrazów: ${count(data.imageReads)}; przyjęte z obrazów: ${count(data.imagePackets)}.`,
        `Przyjęte pakiety: ${count(data.acceptedPackets)} (kamera: ${count(data.cameraPackets)}, obrazy: ${count(data.imagePackets)}).`,
        transfer.version === 4
          ? `Pakiety kończące zapis części: ${count(data.usefulPackets)}; pozostałe przyjęte pakiety: ${count(data.redundantPackets)}.`
          : `Pakiety wnoszące nowe dane: ${count(data.usefulPackets)}; przyjęte bez nowych danych: ${count(data.redundantPackets)}.`,
        transfer.version === 4
          ? `Części dopisane w tej sesji: ${count(data.usefulUnits)}; opisy części: ${count(data.manifestPackets)}.`
          : `Nowe porcje danych: ${count(data.usefulUnits)} / ${count(transfer.total)}; opisy pliku: ${count(data.manifestPackets)}.`,
        `Odrzucone odczyty: ${count(data.rejectedPackets)} (inny plik: ${count(data.rejections.foreign)}, nieprawidłowy: ${count(data.rejections.invalid)}, potwierdzenie: ${count(data.rejections.feedback)}).`,
        `Obróbka klatki — średnio: ${milliseconds(data.latencyAvgMs)}; p95${data.latencyP95Approximate ? ' w przybliżeniu' : ''}: ${milliseconds(data.latencyP95Ms)}.`,
        ...(data.scannerSamples ? ['Średni czas pobrania obrazu ' + milliseconds(data.captureAvgMs)
          + ', dekodowania ' + milliseconds(data.decodingAvgMs) + ', śledzenia ' + milliseconds(data.trackingAvgMs)
          + '. Maksymalna liczba równoległych workerów ' + data.maxDecoderWorkers + '.'] : []),
        `Tryb skanowania — śledzenie: ${count(data.trackedAttempts)}, szukanie: ${count(data.searchAttempts)}.`,
        `Kamera zgłasza: ${resolution}; ${reportedFps}. To nie jest tempo odczytu kodów ani tempo nadajnika.`,
        `Ostatni obszar dekodowania: ${pixels ? `${count(pixels.width)} × ${count(pixels.height)}` : 'brak pomiaru'}.`,
        `Wersja aplikacji: ${data.appVersion}. Protokół: ${protocol}.`,
        transfer.version === 4
          ? `Rozmiar pliku: ${byteCount(transfer.size)}. Część: ${byteCount(transfer.chunkBytes)}. Zapisane części: ${count(transfer.blocksComplete)} / ${count(transfer.blockCount)}.`
          : `Rozmiar pliku: ${byteCount(transfer.size)}. Porcja: ${byteCount(transfer.chunkBytes)}. Bloki: ${count(transfer.blocksComplete)} / ${count(transfer.blockCount)}.`,
        transfer.version === 4
          ? 'Wiele pakietów składa się na jedną część. Pakiety przed jej ukończeniem nadal mogą wnosić nowe dane, ale nie zwiększają jeszcze licznika trwale zapisanych części.'
          : 'Próba bez odczytu nie oznacza zgubionego QR. Pakiet bez nowych danych może być powtórzeniem lub zależnym równaniem naprawczym.'
      ].join('\n');
      if (transfer.version === 4) {
        const newlySaved = Math.max(0, (receiverSnapshot?.savedBytes || 0) - largeResumeBytes);
        ui['telemetry-useful'].textContent = count(transfer.blocksComplete) + ' / ' + count(transfer.blockCount) + ' zapisanych części';
        ui['telemetry-speed'].textContent = data.elapsedMs > 0 && newlySaved > 0
          ? decimal(newlySaved * 1000 / data.elapsedMs / 1024) + ' KiB/s' : 'po zapisaniu części';
        ui['telemetry-detail'].textContent += '\nDuży transfer: prędkość dotyczy bajtów zapisanych w tej sesji, bez części przywróconych wcześniej. Postęp bieżącej części nie jest jeszcze trwały. Przywrócono: ' + byteCount(largeResumeBytes) + '.';
      }
    }
    function recordPacketTelemetry(result, delta, source) {
      // Only numerical protocol metadata enters diagnostics. No filename, content, ID or digest.
      const firstPacket = ui['transfer-telemetry'].hidden;
      telemetry.recordPacket({
        version: result.version, size: result.size, total: result.total, chunkBytes: result.chunkBytes,
        blockCount: result.blockCount, received: result.received, blocksComplete: result.blocksComplete,
        complete: Boolean(result.complete || result.kind === 'complete')
      }, { delta, source, packetType: result.packetType || (result.version === 0 ? 'plain' : result.version === 1 ? 'legacy' : 'unknown') });
      renderTelemetry(firstPacket || Boolean(result.complete || result.kind === 'complete'));
    }
    async function copyDiagnostics() {
      if (!telemetry || !telemetry.snapshot().transfer || copyingDiagnostics) return;
      const { receiverSnapshot, largeResumeBytes, receiverEpoch: epoch } = state();
      const data = JSON.parse(telemetry.report());
      if (receiverSnapshot?.version === 4) {
        const newlySaved = Math.max(0, receiverSnapshot.savedBytes - largeResumeBytes);
        data.averageBytesPerSecond = data.complete && data.elapsedMs > 0
          ? Math.round(newlySaved * 1000 / data.elapsedMs * 1000) / 1000 : null;
        data.large = { savedBytes: receiverSnapshot.savedBytes, restoredBytes: largeResumeBytes,
          pendingBytes: receiverSnapshot.pendingBytes || 0, segmentCount: receiverSnapshot.segmentCount,
          completedSegments: receiverSnapshot.completedSegments, measurement: 'newly-saved-bytes-in-this-session' };
      }
      const report = JSON.stringify(data, null, 2);
      copyingDiagnostics = true;
      ui['copy-diagnostics'].disabled = true;
      message('diagnostics-message');
      try {
        if (!navigator.clipboard?.writeText) throw new Error('clipboard-unavailable');
        await navigator.clipboard.writeText(report);
        if (epoch !== state().receiverEpoch) return;
        ui['diagnostics-text'].value = '';
        ui['diagnostics-text'].hidden = true;
        message('diagnostics-message', 'Skopiowano lokalny raport diagnostyczny w formacie JSON.', 'success');
      } catch {
        if (epoch !== state().receiverEpoch) return;
        const field = ui['diagnostics-text'];
        field.value = report;
        field.hidden = false;
        field.readOnly = true;
        field.focus();
        field.select();
        try { field.setSelectionRange(0, report.length); } catch { /* Native selection is enough on older browsers. */ }
        message('diagnostics-message', 'Przeglądarka nie pozwoliła skopiować automatycznie. Zaznaczony raport JSON skopiuj ręcznie.', 'warning');
      } finally {
        if (epoch === state().receiverEpoch) {
          copyingDiagnostics = false;
          renderTelemetry(true);
        }
      }
    }
    return { resetMetrics, recordScan, resetTelemetry, startCameraTelemetry, renderTelemetry,
      recordPacketTelemetry, copyDiagnostics, recommendedRate: () => metrics.recommended };
  }
  root.WGDiagnostics = Object.freeze({ create });
})(window);
