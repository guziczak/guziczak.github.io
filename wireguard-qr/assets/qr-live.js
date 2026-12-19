/* Live optical return channel. Reuses the existing validated v3/v4 acknowledgements. */
(function (root) {
  'use strict';
  const MAGIC = new TextEncoder().encode('WGQR-ACK');
  const RATES = [1, 2, 5, 10, 15, 20];
  const HEADER = 38, FORMAT = 3;
  const fail = () => { throw new Error('Nieprawidłowe potwierdzenie automatyczne.'); };

  function crc(bytes) {
    let value = 0xffffffff;
    for (const byte of bytes.subarray(0, -4)) {
      value ^= byte;
      for (let i = 0; i < 8; i++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
    }
    return (value ^ 0xffffffff) >>> 0;
  }
  function encode(collector, tick, suggestedRate) {
    const state = collector.state;
    if (!state || ![3, 4].includes(state.version)) return null;
    const options = { suggestedRate };
    const part = state.version === 4 ? collector.liveSegment(options) : null;
    if (state.version === 4 && !part) return null;
    const ack = collector.createFeedback(options);
    const bytes = new Uint8Array(HEADER + ack.length + (part?.ack?.length || 0) + 4);
    const view = new DataView(bytes.buffer);
    bytes.set(MAGIC);
    bytes[8] = FORMAT;
    bytes[9] = state.version;
    view.setUint16(10, ack.length);
    view.setUint32(12, tick);
    view.setUint32(16, part ? part.received : state.received);
    if (part) {
      for (let i = 0; i < 16; i++) bytes[20 + i] = parseInt(part.id.slice(i * 2, i * 2 + 2), 16);
    }
    bytes.set(ack, HEADER);
    if (part?.ack) bytes.set(part.ack, HEADER + ack.length);
    view.setUint32(bytes.length - 4, crc(bytes));
    return bytes;
  }

  function read(bytes, transfer, sender) {
    if (!transfer || !(bytes instanceof Uint8Array) || bytes.length < HEADER + 4 || bytes.length > 512
      || !MAGIC.every((n, i) => bytes[i] === n) || bytes[8] !== FORMAT
      || bytes[9] !== transfer.version || bytes[36] || bytes[37]) fail();
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const end = HEADER + view.getUint16(10), received = view.getUint32(16);
    if (end > bytes.length - 4 || received > transfer.total || view.getUint32(bytes.length - 4) !== crc(bytes)) fail();
    const tick = view.getUint32(12);
    const ack = bytes.subarray(HEADER, end);
    if (transfer.version === 3) {
      if (end !== bytes.length - 4 || bytes.subarray(20, 36).some(Boolean)) fail();
      const feedback = transfer.acceptFeedback(ack);
      if (feedback.complete && received !== transfer.total) fail();
      return { tick, received, complete: feedback.complete, feedback };
    }
    if (transfer.version !== 4 || !sender) fail();
    const id = Array.from(bytes.subarray(20, 36), b => b.toString(16).padStart(2, '0')).join('');
    if (id !== transfer.innerId) fail();
    const { missingSegments, complete } = sender.acceptFeedback(ack);
    const pending = missingSegments.includes(transfer.segmentIndex);
    const feedback = end < bytes.length - 4 ? transfer.acceptSegmentFeedback(bytes.subarray(end, -4)) : null;
    if (pending !== Boolean(feedback) || feedback?.complete || (!pending && received)) fail();
    return { tick, received, complete, missingSegments, feedback };
  }

  // Time differences are measured on the receiver. Absolute clock agreement
  // is unnecessary. Reject duplicates, backwards time and reordered pictures.
  function createTracker() {
    let last = null, baseline = null, previousProbe = null, cooldown = 0;
    function reset() { last = baseline = previousProbe = null; cooldown = 0; }
    function observe(packet, { rate, lanes, playing, now }) {
      if (last && ((packet.tick - last.tick) >>> 0) >= 0x80000000) return null;
      if (last && last.tick === packet.tick) return null;
      const point = { tick: packet.tick, received: packet.received, rate, lanes, now };
      if (!playing || !last || now - last.now > 5000 || point.received < last.received
        || last.lanes !== lanes || last.rate !== rate) {
        baseline = null;
        previousProbe = null;
      }
      last = point;
      if (!playing) return { rate };
      if (!baseline) baseline = point;
      const elapsed = (point.tick - baseline.tick) >>> 0;
      if (elapsed < 3500) return { rate };
      const useful = (point.received - baseline.received) * 1000 / elapsed;
      const index = RATES.indexOf(rate);
      const ratio = useful / (rate * lanes);
      let next = rate;
      if (previousProbe !== null && useful < previousProbe * 1.03 && index > 0) {
        next = RATES[index - 1];
        cooldown = now + 16000;
      } else if (ratio < 0.45 && index > 0) {
        next = RATES[index - 1];
        cooldown = now + 8000;
      } else if (ratio >= 0.78 && index < RATES.length - 1 && now >= cooldown) {
        next = RATES[index + 1];
      }
      previousProbe = next > rate ? useful : null;
      last = baseline = { ...point, rate: next };
      return { rate: next, useful };
    }
    return { observe, reset, fresh: now => Boolean(last && now - last.now <= 5000) };
  }

  root.WGLive = Object.freeze({ encode, read, createTracker });
})(typeof window !== 'undefined' ? window : globalThis);
