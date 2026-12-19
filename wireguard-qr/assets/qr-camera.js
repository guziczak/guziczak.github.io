/* WGCamera — local QR tracking, independent grid symbols, bounded worker decoding. */
(function (root) {
  'use strict';

  const SEARCH_EDGE = 960;
  const DETAIL_EDGE = 1600;
  const TRACK_EDGE = 960;
  const PREVIEW_EDGE = 384;
  const WORKER_TIMEOUT = 3000;
  const MAX_WORKERS = 4;
  const CORNERS = ['topLeftCorner', 'topRightCorner', 'bottomRightCorner', 'bottomLeftCorner'];

  function validGrid(columns, rows) {
    return Number.isInteger(columns) && columns >= 1 && columns <= 5
      && Number.isInteger(rows) && rows >= 1 && rows <= 4;
  }

  // A row of QR symbols has many black/white transitions inside each symbol
  // and very few in the quiet zones. Bridge isolated low-contrast scan lines.
  function bands(counts) {
    const threshold = Math.max(4, Math.max(...counts) * 0.2);
    const result = [];
    let start = -1, last = -1;
    for (let i = 0; i <= counts.length; i++) {
      if (counts[i] >= threshold) {
        if (start < 0) start = i;
        last = i;
      } else if (start >= 0 && (i === counts.length || i - last >= 3)) {
        if (last - start + 1 >= 14) result.push({ start, end: last + 1 });
        start = -1;
      }
    }
    return result;
  }

  function symbolRegions(preview, sourceWidth, sourceHeight) {
    const { data, width, height } = preview;
    const xs = new Uint16Array(width), ys = new Uint16Array(height);
    // Adjacent green samples supply a cheap contrast estimate on a small
    // preview. A candidate only guides cropping. It never sets a protocol grid.
    for (let y = 1; y < height; y++) {
      for (let x = 1, i = (y * width + 1) * 4 + 1; x < width; x++, i += 4) {
        if (Math.abs(data[i] - data[i - width * 4]) > 50) xs[x]++;
        if (Math.abs(data[i] - data[i - 4]) > 50) ys[y]++;
      }
    }
    const horizontal = bands(xs), vertical = bands(ys);
    if ((!validGrid(horizontal.length, vertical.length) && !validGrid(vertical.length, horizontal.length))
      || horizontal.length * vertical.length === 1) return [];
    function intervals(list, sourceSize, limit) {
      const scale = sourceSize / limit;
      return list.map(({ start, end }, i) => {
        const margin = (end - start) * 0.2;
        const left = Math.max(start - margin, i ? (list[i - 1].end + start) / 2 : 0);
        const right = Math.min(end + margin, i + 1 < list.length ? (list[i + 1].start + end) / 2 : limit);
        return { from: Math.floor(left * scale), to: Math.min(sourceSize, Math.ceil(right * scale)), size: end - start };
      });
    }
    const columns = intervals(horizontal, sourceWidth, width);
    const rows = intervals(vertical, sourceHeight, height);
    const regions = [];
    for (const x of columns) for (const y of rows) {
      if (Math.max(x.size, y.size) > 1.5 * Math.min(x.size, y.size)) continue;
      regions.push({ x: x.from, y: y.from, width: x.to - x.from, height: y.to - y.from });
    }
    return regions;
  }

  function createScanner({ decode, lanes, columns, rows, workerUrl = null, maxWorkers } = {}) {
    if (typeof decode !== 'function') throw new TypeError('WGCamera requires a decode function.');
    if (maxWorkers !== undefined && (!Number.isInteger(maxWorkers) || maxWorkers < 1 || maxWorkers > MAX_WORKERS)) {
      throw new TypeError(`WGCamera requires 1–${MAX_WORKERS} workers.`);
    }
    let explicitGrid = columns !== undefined || rows !== undefined;
    if (explicitGrid) {
      if (!validGrid(columns, rows) || (lanes !== undefined && lanes !== columns * rows)) {
        throw new TypeError('WGCamera requires 1–5 columns and 1–4 rows.');
      }
      lanes = columns * rows;
    } else {
      if (lanes === undefined) lanes = 1;
      if (lanes !== 1 && lanes !== 2) throw new TypeError('WGCamera requires one/two legacy lanes or an explicit grid.');
      columns = lanes; rows = 1;
    }
    const ownerDocument = root.document;
    const now = () => root.performance.now();
    const makeSurface = () => {
      const canvas = ownerDocument.createElement('canvas');
      const context = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
      if (!context) throw new Error('Nie udało się przygotować obrazu z kamery.');
      return { canvas, context };
    };
    const state = () => ({ tracked: null, trackedMisses: 0, misses: 0, searches: 0,
      forceDetail: false, preferBoth: false, polarityProbe: 0, version: 0, stableHits: 0, latency: 0 });
    const surfaces = [makeSurface()];
    let states = Array.from({ length: lanes }, state);
    let snapshot = null;
    let preview = null;
    let disposed = false;
    let sourceWidth = 0;
    let sourceHeight = 0;
    let searchRound = 0;
    let generation = 0;
    let activeScan = null;
    const workers = [];
    // Reserve a logical processor for video, tracking and the UI. Browsers
    // without a concurrency hint retain the single-worker path.
    const cores = root.navigator?.hardwareConcurrency;
    let workerLimit = maxWorkers ?? (Number.isInteger(cores) ? Math.min(MAX_WORKERS, Math.max(1, cores - 1)) : 1);
    let workerSerial = 0;

    function empty(extra = {}) {
      return { result: null, results: [], decodeMs: 0, region: 'search',
        pixels: { width: 0, height: 0 }, pixelCount: 0, attempts: 0, ...extra };
    }
    function ensureSurfaces() {
      while (surfaces.length < lanes) surfaces.push(makeSurface());
      if (lanes > 1 && !snapshot) snapshot = makeSurface();
    }
    ensureSurfaces();

    function clearTracking() { states = Array.from({ length: lanes }, state); searchRound = 0; }
    function mapLocation(location, region, width, height) {
      if (!location || typeof location !== 'object') return location;
      const mapped = {};
      for (const [name, point] of Object.entries(location)) {
        mapped[name] = point && Number.isFinite(point.x) && Number.isFinite(point.y)
          ? { ...point, x: region.x + point.x * region.width / width, y: region.y + point.y * region.height / height }
          : point;
      }
      return mapped;
    }
    function bounds(location, width, height) {
      if (!location || CORNERS.some(name => !location[name]
        || !Number.isFinite(location[name].x) || !Number.isFinite(location[name].y))) return null;
      const left = Math.max(0, Math.min(...CORNERS.map(name => location[name].x)));
      const top = Math.max(0, Math.min(...CORNERS.map(name => location[name].y)));
      const right = Math.min(width, Math.max(...CORNERS.map(name => location[name].x)));
      const bottom = Math.min(height, Math.max(...CORNERS.map(name => location[name].y)));
      if (right - left < 8 || bottom - top < 8) return null;
      return { left, top, right, bottom };
    }
    function samePosition(a, b) {
      if (!a || !b) return false;
      const intersection = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
        * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      const smaller = Math.min((a.right - a.left) * (a.bottom - a.top), (b.right - b.left) * (b.bottom - b.top));
      return intersection > smaller * 0.6;
    }
    function trackedRegion(lane, width, height) {
      const tracked = lane.tracked;
      const span = Math.max(tracked.right - tracked.left, tracked.bottom - tracked.top);
      const margin = Math.max(24, span * (lane.trackedMisses ? 0.38 : 0.22));
      const x = Math.max(0, Math.floor(tracked.left - margin));
      const y = Math.max(0, Math.floor(tracked.top - margin));
      return { x, y, width: Math.min(width, Math.ceil(tracked.right + margin)) - x,
        height: Math.min(height, Math.ceil(tracked.bottom + margin)) - y };
    }
    function gridRegion(index, width, height, detail) {
      const tracked = states.filter(lane => lane.tracked);
      // If the sender returned to one large code, all untracked lanes can share
      // one detailed full-frame probe instead of decoding up to twenty copies.
      if (detail && !tracked.length && (states[index].forceDetail || searchRound % 8 === 7)) {
        return { x: 0, y: 0, width, height };
      }
      // Try both axes without changing the video stream. Clean and overlapping
      // crops cover each orientation, including a monitor or phone turned 90°.
      const transpose = columns !== rows && Math.floor(searchRound / 2) % 2 === 1;
      const cols = transpose ? rows : columns, lines = transpose ? columns : rows;
      const occupied = new Set(tracked.map(lane => {
        const x = (lane.tracked.left + lane.tracked.right) / 2;
        const y = (lane.tracked.top + lane.tracked.bottom) / 2;
        return Math.min(lines - 1, Math.floor(y * lines / height)) * cols
          + Math.min(cols - 1, Math.floor(x * cols / width));
      }));
      const cells = Array.from({ length: lanes }, (_, cell) => cell).filter(cell => !occupied.has(cell));
      const rank = states.slice(0, index).filter(lane => !lane.tracked).length;
      // Existing tracks can share a search cell in the wrong orientation. Cycle
      // remaining cells so those tracks cannot permanently hide a missing code.
      const offset = Math.floor(searchRound / (columns === rows ? 2 : 4));
      const cell = cells.length ? cells[(rank + offset) % cells.length] : index;
      const col = cell % cols, row = Math.floor(cell / cols);
      const overlapX = searchRound % 2 === 0 ? Math.ceil(width / cols * 0.14) : 0;
      const overlapY = searchRound % 2 === 0 ? Math.ceil(height / lines * 0.14) : 0;
      const x = Math.max(0, Math.floor(col * width / cols) - overlapX);
      const y = Math.max(0, Math.floor(row * height / lines) - overlapY);
      return { x, y, width: Math.min(width, Math.ceil((col + 1) * width / cols) + overlapX) - x,
        height: Math.min(height, Math.ceil((row + 1) * height / lines) + overlapY) - y };
    }
    function searchRegion(index, width, height, detail) {
      if (lanes > 2) return gridRegion(index, width, height, detail);
      const other = lanes === 2 ? states[1 - index].tracked : null;
      const lane = states[index];
      // Once one symbol is tracked, a detailed search of the opposite half is
      // more useful than finding that same symbol again in the entire image.
      // Alternate detailed half/full searches: several finder patterns can
      // confuse a single-QR decoder even when the complete image is sharp.
      if (lanes === 1 || (detail && !other && (lane.forceDetail || lane.searches % 8 === 7))) {
        return { x: 0, y: 0, width, height };
      }
      // Try both orientations. A rotated phone must not permanently hide one lane.
      const horizontal = (explicitGrid ? columns >= rows : width >= height) !== (Math.floor(lane.searches / 2) % 2 === 1);
      const span = horizontal ? width : height;
      const center = other ? horizontal ? (other.left + other.right) / 2 : (other.top + other.bottom) / 2 : null;
      const farSide = center === null ? index === 1 : center < span / 2;
      // A generous seam helps off-center codes; the next probe uses a clean split
      // so a neighbor's partial finder patterns cannot poison the single-QR decoder.
      const overlap = lane.searches % 2 === 0 ? Math.ceil(span * 0.14) : 0;
      const start = farSide ? Math.max(0, Math.floor(span / 2) - overlap) : 0;
      const end = farSide ? span : Math.min(span, Math.ceil(span / 2) + overlap);
      return horizontal ? { x: start, y: 0, width: end - start, height }
        : { x: 0, y: start, width, height: end - start };
    }
    function trackedEdge(lane, region) {
      if (lane.trackedMisses || lane.stableHits < 2 || !lane.version) return TRACK_EDGE;
      const modules = 17 + 4 * lane.version;
      const pitch = Math.min(lane.tracked.right - lane.tracked.left,
        lane.tracked.bottom - lane.tracked.top) / modules;
      // Multiple stable crops share the same frame budget. Four samples per
      // module reduce their cost. A miss restores the full tracked resolution.
      const samples = lanes > 1 || (lane.stableHits >= 5 && lane.latency > 45) ? 4 : 5;
      // Avoid reallocating the crop for each pixel of finder-position jitter.
      const target = Math.max(region.width, region.height) * Math.min(1, samples / pitch);
      return Math.min(TRACK_EDGE, Math.max(240, Math.ceil(target / 8) * 8));
    }
    function sameCrop(a, b) {
      return a.region.x === b.region.x && a.region.y === b.region.y
        && a.region.width === b.region.width && a.region.height === b.region.height
        && a.width === b.width && a.height === b.height
        && a.inversionAttempts === b.inversionAttempts;
    }
    function sizeSnapshot(width, height) {
      // Small changes in detected bounds must not repeatedly reallocate the
      // snapshot canvas. Only the valid captured rectangle below is sampled.
      const roundedWidth = Math.ceil(width / 64) * 64;
      const roundedHeight = Math.ceil(height / 64) * 64;
      if (snapshot.canvas.width < width || snapshot.canvas.width > roundedWidth * 1.5) snapshot.canvas.width = roundedWidth;
      if (snapshot.canvas.height < height || snapshot.canvas.height > roundedHeight * 1.5) snapshot.canvas.height = roundedHeight;
    }
    function discover(video, width, height) {
      if (!snapshot) snapshot = makeSurface();
      if (!preview) preview = makeSurface();
      sizeSnapshot(width, height);
      snapshot.context.drawImage(video, 0, 0, width, height, 0, 0, width, height);
      const ratio = Math.min(1, PREVIEW_EDGE / Math.max(width, height));
      const w = Math.max(1, Math.round(width * ratio)), h = Math.max(1, Math.round(height * ratio));
      if (preview.canvas.width !== w) preview.canvas.width = w;
      if (preview.canvas.height !== h) preview.canvas.height = h;
      preview.context.drawImage(snapshot.canvas, 0, 0, width, height, 0, 0, w, h);
      const regions = symbolRegions(preview.context.getImageData(0, 0, w, h), width, height);
      const available = regions.filter(region => !states.some(({ tracked }) => tracked && samePosition(tracked, {
        left: region.x, top: region.y, right: region.x + region.width, bottom: region.y + region.height
      })));
      // When the grid is still unknown a single lane can try only one crop.
      // Try a different symbol next time in case of reflections on the first.
      if (lanes === 1 && available.length) return [available[Math.floor(searchRound / 4) % available.length]];
      return available;
    }
    function prepare(video, { discoverGrid = false } = {}) {
      if (disposed || !video) return null;
      const width = video.videoWidth;
      const height = video.videoHeight;
      if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) return null;
      if (width !== sourceWidth || height !== sourceHeight) {
        clearTracking(); sourceWidth = width; sourceHeight = height;
      }
      const started = now();
      // Only after a miss. Keep full-frame detail searches, one video capture
      // and the usual decode budget even before the first CAL tells us the grid.
      const probe = discoverGrid && searchRound % 4 === 1 && states.some(lane => !lane.tracked);
      const candidates = probe ? discover(video, width, height) : [];
      let candidate = 0;
      const frames = states.map((lane, index) => {
        const tracked = lane.tracked !== null;
        const detail = !tracked && (lane.forceDetail || lane.searches % 4 === 3);
        const region = tracked ? trackedRegion(lane, width, height)
          : candidates[candidate++] || searchRegion(index, width, height, detail);
        if (!tracked) lane.searches++;
        const edge = tracked ? trackedEdge(lane, region) : detail ? DETAIL_EDGE : SEARCH_EDGE;
        const ratio = Math.min(1, edge / Math.max(region.width, region.height));
        const pixelWidth = Math.max(1, Math.round(region.width * ratio));
        const pixelHeight = Math.max(1, Math.round(region.height * ratio));
        let inversionAttempts = 'dontInvert';
        if (tracked && lane.preferBoth && ++lane.polarityProbe % 8 !== 0) inversionAttempts = 'attemptBoth';
        if (lane.misses > 0 && (tracked || detail || lane.misses % 3 === 2)) inversionAttempts = 'attemptBoth';
        return { index, tracked, region, width: pixelWidth, height: pixelHeight, inversionAttempts, sourceIndex: index };
      });
      if (frames.some(frame => !frame.tracked)) searchRound++;
      let image = probe ? snapshot.canvas : video;
      let captureX = 0, captureY = 0;
      if (lanes > 1 && !probe) {
        // Freeze ONE source frame, at 1:1 resolution, covering the union of the
        // planned crops. Stable tracks do not need a full-frame extra copy.
        captureX = Math.min(...frames.map(frame => frame.region.x));
        captureY = Math.min(...frames.map(frame => frame.region.y));
        const captureWidth = Math.max(...frames.map(frame => frame.region.x + frame.region.width)) - captureX;
        const captureHeight = Math.max(...frames.map(frame => frame.region.y + frame.region.height)) - captureY;
        sizeSnapshot(captureWidth, captureHeight);
        snapshot.context.drawImage(video, captureX, captureY, captureWidth, captureHeight, 0, 0, captureWidth, captureHeight);
        image = snapshot.canvas;
      }
      for (const frame of frames) {
        const previous = frames.find(candidate => candidate.index < frame.index && sameCrop(candidate, frame));
        if (previous) {
          // Full-frame reacquisition can give both lanes the identical crop.
          // Share that one pixel buffer and decode it once, not twice.
          frame.sourceIndex = previous.sourceIndex;
          frame.data = previous.data;
          continue;
        }
        const { canvas, context } = surfaces[frame.index];
        if (canvas.width !== frame.width) canvas.width = frame.width;
        if (canvas.height !== frame.height) canvas.height = frame.height;
        context.drawImage(image, frame.region.x - captureX, frame.region.y - captureY,
          frame.region.width, frame.region.height, 0, 0, frame.width, frame.height);
        frame.data = context.getImageData(0, 0, frame.width, frame.height).data;
      }
      return { started, capturedAt: now(), width, height, frames, generation };
    }
    function decodeSync(frames) {
      const answers = [];
      for (const frame of frames) {
        if (frame.sourceIndex !== frame.index) { answers.push(answers[frame.sourceIndex]); continue; }
        // Successful transfer detached this buffer. On worker failure only, read
        // the SAME frozen crop again; never capture a later video frame as fallback.
        if (frame.data.byteLength !== frame.width * frame.height * 4) {
          frame.data = surfaces[frame.index].context.getImageData(0, 0, frame.width, frame.height).data;
        }
        const started = now();
        const decoded = decode(frame.data, frame.width, frame.height, { inversionAttempts: frame.inversionAttempts });
        answers.push({ decoded, decodeMs: Math.max(0, now() - started) });
      }
      return answers;
    }
    function finish(batch, answers, decoder, workerCount = 0) {
      if (disposed || batch.generation !== generation) return empty();
      const decodedAt = now();
      const found = [];
      const results = [];
      // Existing tracks take precedence if the searching lane sees the same QR.
      const ordered = [...batch.frames].sort((a, b) => Number(b.tracked) - Number(a.tracked));
      for (const frame of ordered) {
        const lane = states[frame.index];
        const answer = answers[frame.index];
        let decoded = answer?.decoded;
        // A false finder-pattern match can decode to an empty payload. It must
        // remain a miss rather than a useful optical read or a new track.
        if (decoded && !decoded.bytes?.length) decoded = null;
        const location = decoded ? mapLocation(decoded.location, frame.region, frame.width, frame.height) : null;
        const position = decoded ? bounds(location, batch.width, batch.height) : null;
        if (decoded && found.some(item => samePosition(item, position))) decoded = null;
        lane.latency = lane.latency ? lane.latency * 0.8 + (answer?.decodeMs || 0) * 0.2 : answer?.decodeMs || 0;
        if (decoded) {
          const result = { ...decoded, location };
          results.push(result);
          found.push(position);
          lane.tracked = position;
          lane.trackedMisses = lane.misses = lane.searches = 0;
          lane.forceDetail = false;
          lane.stableHits++;
          lane.version = Number.isInteger(decoded.version) && decoded.version >= 1 && decoded.version <= 40 ? decoded.version : 0;
          const preferBoth = frame.inversionAttempts === 'attemptBoth';
          if (preferBoth !== lane.preferBoth) lane.polarityProbe = 0;
          lane.preferBoth = preferBoth;
        } else {
          lane.misses++;
          lane.stableHits = 0;
          lane.forceDetail = false;
          if (frame.tracked && ++lane.trackedMisses >= 2) {
            lane.tracked = null; lane.trackedMisses = 0; lane.forceDetail = true;
          }
        }
      }
      const largest = batch.frames.reduce((a, b) => a.width * a.height >= b.width * b.height ? a : b);
      const finishedAt = now();
      return { result: results[0] || null, results, decodeMs: Math.max(0, finishedAt - batch.started),
        captureMs: Math.max(0, batch.capturedAt - batch.started), decodingMs: Math.max(0, decodedAt - batch.capturedAt),
        trackingMs: Math.max(0, finishedAt - decodedAt), workerCount,
        region: batch.frames.every(frame => frame.tracked) ? 'tracked' : 'search',
        pixels: { width: largest.width, height: largest.height },
        pixelCount: batch.frames.reduce((sum, frame) => sum + (frame.sourceIndex === frame.index ? frame.width * frame.height : 0), 0),
        attempts: batch.frames.filter(frame => frame.sourceIndex === frame.index).length, decoder };
    }
    function settle(slot, answers) {
      const pending = slot.pending;
      if (!pending) return;
      slot.pending = null;
      root.clearTimeout(pending.timer);
      pending.resolve(answers);
    }
    function retire(slot, failed) {
      const index = workers.indexOf(slot);
      if (index < 0) return; // A late error must not affect a newer grid.
      workers.splice(index, 1);
      if (failed) workerLimit = workers.length;
      slot.worker.terminate();
      settle(slot, null);
    }
    function pool(count) {
      if (!workerUrl || typeof root.Worker !== 'function') return [];
      while (workers.length < Math.min(workerLimit, count)) {
        let worker;
        try { worker = new root.Worker(workerUrl); }
        catch { workerLimit = workers.length; break; }
        const slot = { worker, pending: null };
        workers.push(slot);
        worker.onmessage = ({ data }) => {
          if (!slot.pending || !data || data.id !== slot.pending.id) return;
          if (!Array.isArray(data.answers) || data.answers.length !== slot.pending.count
            || data.answers.some(item => !item || typeof item !== 'object' || !('decoded' in item))) {
            retire(slot, true);
            return;
          }
          settle(slot, data.answers);
        };
        worker.onerror = event => { event.preventDefault?.(); retire(slot, true); };
        worker.onmessageerror = () => retire(slot, true);
      }
      return workers.slice(0, count);
    }
    function submit(slot, frames) {
      return new Promise(resolve => {
        const id = ++workerSerial;
        const timer = root.setTimeout(() => retire(slot, true), WORKER_TIMEOUT);
        slot.pending = { id, count: frames.length, timer, resolve };
        try {
          const crops = frames.map(({ data, width, height, inversionAttempts }) => ({ data, width, height, inversionAttempts }));
          slot.worker.postMessage({ id, frames: crops }, crops.map(crop => crop.data.buffer));
        } catch { retire(slot, true); }
      });
    }
    async function decodeAsync(frames) {
      const epoch = generation;
      // Reacquisition can give several lanes the same full-frame crop. Transfer
      // its buffer exactly once and fan out that answer after the workers join.
      const unique = frames.filter(frame => frame.sourceIndex === frame.index);
      const slots = pool(unique.length);
      if (!slots.length) return { answers: decodeSync(frames), decoder: 'main', workerCount: 0 };
      const groups = slots.map(() => ({ frames: [], pixels: 0 }));
      // Largest crops first balances searches with considerably smaller tracks.
      unique.sort((a, b) => b.width * b.height - a.width * a.height);
      for (const frame of unique) {
        const group = groups.reduce((a, b) => a.pixels <= b.pixels ? a : b);
        group.frames.push(frame);
        group.pixels += frame.width * frame.height;
      }
      const replies = await Promise.all(groups.map((group, i) => submit(slots[i], group.frames)));
      if (disposed || epoch !== generation) return { cancelled: true };
      const answers = new Array(frames.length);
      let workerCount = 0;
      groups.forEach((group, i) => {
        if (replies[i]) workerCount++;
        const values = replies[i] || decodeSync(group.frames);
        group.frames.forEach((frame, j) => { answers[frame.index] = values[j]; });
      });
      for (const frame of frames) answers[frame.index] = answers[frame.sourceIndex];
      return { answers, workerCount, decoder: workerCount === groups.length ? 'worker' : workerCount ? 'mixed' : 'main' };
    }
    function scan(video, options) {
      if (activeScan) return empty({ busy: true });
      const batch = prepare(video, options);
      return batch ? finish(batch, decodeSync(batch.frames), 'main') : empty();
    }
    function scanAsync(video, options) {
      if (activeScan) return Promise.resolve(empty({ busy: true }));
      const batch = prepare(video, options);
      if (!batch) return Promise.resolve(empty());
      const operation = decodeAsync(batch.frames).then(answer => answer.cancelled ? empty()
        : finish(batch, answer.answers, answer.decoder, answer.workerCount));
      activeScan = operation;
      return operation.finally(() => { if (activeScan === operation) activeScan = null; });
    }
    function reset() {
      generation++;
      for (const slot of [...workers]) retire(slot, false);
      activeScan = null;
      clearTracking(); sourceWidth = sourceHeight = 0;
      if (!disposed) {
        for (const surface of [...surfaces, snapshot, preview].filter(Boolean)) {
          surface.context.clearRect(0, 0, surface.canvas.width, surface.canvas.height);
        }
      }
    }
    function setLanes(value) {
      if (value !== 1 && value !== 2) throw new TypeError('WGCamera supports one or two QR symbols.');
      if (disposed || (!explicitGrid && value === lanes)) return;
      lanes = value; columns = value; rows = 1; explicitGrid = false;
      reset(); ensureSurfaces();
    }
    function setGrid(nextColumns, nextRows) {
      if (!validGrid(nextColumns, nextRows)) throw new TypeError('WGCamera requires 1–5 columns and 1–4 rows.');
      if (disposed || (explicitGrid && columns === nextColumns && rows === nextRows)) return;
      columns = nextColumns; rows = nextRows; lanes = columns * rows; explicitGrid = true;
      reset(); ensureSurfaces();
    }
    function dispose() {
      if (disposed) return;
      reset(); disposed = true;
      for (const surface of [...surfaces, snapshot, preview].filter(Boolean)) {
        if (surface.canvas.width !== 1) surface.canvas.width = 1;
        if (surface.canvas.height !== 1) surface.canvas.height = 1;
      }
    }
    return { scan, scanAsync, reset, dispose, setLanes, setGrid };
  }

  root.WGCamera = Object.freeze({ createScanner });
})(globalThis);
