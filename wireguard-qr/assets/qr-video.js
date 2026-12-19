(function (root) {
  'use strict';

  function cameraError(error) {
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
      return 'Brak zgody na kamerę. Zezwól na dostęp w ustawieniach przeglądarki lub wczytaj obraz QR.';
    }
    if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
      return 'Nie znaleziono kamery. Wczytaj zdjęcie lub zrzut ekranu z QR.';
    }
    if (error.name === 'NotReadableError') return 'Kamera jest zajęta lub niedostępna. Zamknij inną aplikację używającą kamery albo wczytaj obraz.';
    return 'Nie udało się uruchomić kamery. Spróbuj w Safari lub Chrome albo wczytaj obraz QR.';
  }
  function startVideoLoop(video, isCurrent, processFrame, onError) {
    let videoRequest = null, animationRequest = null, retryTimer = null;
    let cancelled = false, scanning = false, pendingFrame = null, lastFrame = null, lastPoll = 0;
    const active = () => !cancelled && isCurrent() && !document.hidden;
    const cancel = () => {
      cancelled = true;
      pendingFrame = null;
      if (videoRequest !== null && typeof video.cancelVideoFrameCallback === 'function') video.cancelVideoFrameCallback(videoRequest);
      if (animationRequest !== null && typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(animationRequest);
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      videoRequest = animationRequest = retryTimer = null;
    };
    const frameKey = (metadata) => {
      if (metadata && Number.isFinite(metadata.presentedFrames)) return `frame:${metadata.presentedFrames}`;
      if (metadata && Number.isFinite(metadata.mediaTime)) return `time:${metadata.mediaTime}`;
      if (typeof video.getVideoPlaybackQuality === 'function') {
        const count = video.getVideoPlaybackQuality().totalVideoFrames;
        if (Number.isFinite(count) && count > 0) return `frame:${count}`;
      }
      return Number.isFinite(video.currentTime) ? `time:${video.currentTime}` : null;
    };
    async function drain() {
      if (!active() || scanning || !pendingFrame) return;
      const frame = pendingFrame;
      pendingFrame = null;
      scanning = true;
      try {
        if (video.readyState >= 2 && video.videoWidth && video.videoHeight) {
          if (frame.key !== null && frame.key === lastFrame) return;
          lastFrame = frame.key;
          if (await processFrame()) cancel();
        }
      } catch (error) {
        if (active()) onError(error);
        cancel();
      } finally {
        scanning = false;
        // Keep only the newest observed frame. A completed decode can start
        // immediately, without waiting for one more camera-frame interval.
        if (active() && pendingFrame) void drain();
      }
    }
    function offer(metadata) {
      if (!active()) return;
      lastPoll = window.performance.now();
      const key = frameKey(metadata);
      if (key !== null && (key === lastFrame || key === pendingFrame?.key)) return;
      pendingFrame = { key };
      return drain();
    }
    function schedule() {
      if (!active() || videoRequest !== null || animationRequest !== null || retryTimer !== null) return;
      if (typeof video.requestVideoFrameCallback === 'function') {
        videoRequest = video.requestVideoFrameCallback((_now, metadata) => {
          videoRequest = null;
          schedule();
          return offer(metadata);
        });
      } else {
        retryTimer = window.setTimeout(() => {
          retryTimer = null;
          if (!active()) return;
          if (typeof window.requestAnimationFrame === 'function') {
            animationRequest = window.requestAnimationFrame(() => {
              animationRequest = null;
              lastPoll = window.performance.now();
              schedule();
              return offer();
            });
          } else {
            lastPoll = window.performance.now();
            schedule();
            return offer();
          }
        }, Math.max(1, 34 - (window.performance.now() - lastPoll)));
      }
    }
    schedule();
    return cancel;
  }
  function sizeVideoPreview(video, stage, container, stream) {
    if (!stream || video.srcObject !== stream || container.hidden) return null;
    const width = Number(video.videoWidth), height = Number(video.videoHeight);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
    // The displayed frame can rotate independently of the requested constraints
    // and of track.getSettings(). Keep video and its guide in one exact viewport.
    const parentWidth = Number(container.clientWidth);
    const viewportHeight = Number(window.visualViewport?.height || window.innerHeight || 800);
    if (Number.isFinite(parentWidth) && parentWidth > 0 && Number.isFinite(viewportHeight) && viewportHeight > 0) {
      const maxHeight = Math.min(640, Math.max(160, viewportHeight * 0.72));
      const previewWidth = Math.min(parentWidth, maxHeight * width / height);
      stage.style.width = previewWidth + 'px';
      stage.style.height = previewWidth * height / width + 'px';
    }
    return { width, height };
  }
  function observePreview(container, refresh) {
    if (typeof window.ResizeObserver !== 'function') return null;
    const observer = new window.ResizeObserver(refresh);
    observer.observe(container);
    return observer;
  }
  async function requestCamera(lanes = 1, profile = 'auto') {
    const grid = typeof lanes === 'number' ? { columns: lanes, rows: 1 } : lanes;
    const wide = profile === 'wide' || (profile !== 'classic' && grid.columns > grid.rows);
    // Respect the browser's default webcam on laptops. Prefer the rear camera on touch devices.
    const facing = window.matchMedia?.('(pointer: coarse) and (hover: none)').matches
      ? { facingMode: { ideal: 'environment' } } : {};
    const video = { ...facing,
      width: { ideal: wide ? 1920 : 1280 }, height: { ideal: wide ? 1080 : 960 },
      aspectRatio: { ideal: wide ? 16 / 9 : 4 / 3 }, frameRate: { ideal: 30 } };
    try { return await navigator.mediaDevices.getUserMedia({ video, audio: false }); }
    catch (error) {
      if (error.name !== 'OverconstrainedError') throw error;
      return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    }
  }

  root.WGVideo = Object.freeze({ cameraError, startVideoLoop, sizeVideoPreview, observePreview, requestCamera });
})(window);
