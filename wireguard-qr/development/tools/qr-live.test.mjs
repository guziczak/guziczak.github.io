import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { crc32 } from 'node:zlib';
import { createDiskBackend } from './qr-large-store-fs.mjs';

const modules = ['qr-resilient', 'qr-playback', 'qr-large-store', 'qr-large', 'qr-live'];
const sources = await Promise.all([...modules, 'qr-core'].map(async name =>
  [name, await readFile(new URL(`../../assets/${name}.js`, import.meta.url), 'utf8')]));
function runtime(backend) {
  const navigator = backend ? { storage: backend.storage, locks: backend.locks } : {};
  const browser = createContext({ navigator, crypto: webcrypto, TextEncoder, TextDecoder, File, Blob,
    Uint8Array, Uint8ClampedArray, ArrayBuffer, DataView }, { codeGeneration: { strings: false, wasm: false } });
  for (const [name, source] of sources) runInContext(source, browser, { filename: name });
  return browser;
}
const { WGLive, WGPlayback, WGResilient, WGQR } = runtime();
const pattern = length => Uint8Array.from({ length }, (_, i) => (i * 73 + (i >>> 8)) & 255);
const compact = bytes => WGResilient.createTransfer(bytes, 'test.bin', { compact: true, chunkBytes: 384 });

function scan(bytes) {
  const { size, data } = WGQR.encodeBytes(bytes);
  const scale = 5, width = scale * (size + 8);
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!data[y * size + x]) continue;
    for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
      const offset = (((y + 4) * scale + dy) * width + (x + 4) * scale + dx) * 4;
      pixels.fill(0, offset, offset + 3);
    }
  }
  const decoded = WGQR.decodePixels(pixels, width, width);
  assert.deepEqual(decoded?.bytes, bytes);
  return decoded.bytes;
}

// Keep the outer checksum valid when exercising structural and nested ACK validation.
function edit(bytes, change) {
  const copy = bytes.slice(), view = new DataView(copy.buffer);
  change(copy, view);
  view.setUint32(copy.length - 4, crc32(copy.subarray(0, -4)));
  return copy;
}

test('live v3 QR carries independent progress and missing frames, separate from manual feedback', async () => {
  const original = pattern(810), transfer = await compact(original);
  const collector = WGResilient.createCollector();
  assert.equal(WGLive.encode(collector, 1, 5), null);
  const legacy = await WGResilient.createTransfer(original, 'test.bin');
  await collector.accept(legacy.frame(0));
  assert.equal(collector.state.version, 2);
  assert.equal(WGLive.encode(collector, 2, 5), null);
  collector.reset();
  await collector.accept(transfer.manifestFrame());
  await collector.accept(transfer.frame(1));
  assert.equal((await collector.accept(transfer.frame(1))).duplicate, true);
  const bytes = scan(WGLive.encode(collector, 0xfffffff0, 10));
  const padded = new Uint8Array(bytes.length + 8);
  padded.set(bytes, 3);
  const packet = WGLive.read(padded.subarray(3, -5), transfer);
  assert.equal(packet.tick, 0xfffffff0);
  assert.equal(packet.received, 1);
  assert.equal(packet.complete, false);
  assert.equal(packet.feedback.suggestedRate, 10);
  assert.deepEqual([...packet.feedback.missingBlocks], [0]);
  assert.deepEqual([...packet.feedback.repairTargets[0].missingFrames], [0, 2]);
  assert.throws(() => transfer.acceptFeedback(bytes));
  assert.throws(() => WGLive.read(collector.createFeedback(), transfer));
  await collector.accept(transfer.frame(0));
  assert.deepEqual((await collector.accept(transfer.frame(2))).bytes, original);
  const final = WGLive.encode(collector, 12, 10);
  assert.equal(WGLive.read(final, transfer).complete, true);
  assert.throws(() => WGLive.read(edit(final, (_, view) => view.setUint32(16, 1)), transfer));
  collector.reset();
  assert.equal(WGLive.encode(collector, 13, 10), null);
});

test('live v3 rejects a different session for the same file and malformed QR envelopes', async () => {
  const original = pattern(1000), transfer = await compact(original), other = await compact(original);
  const collector = WGResilient.createCollector();
  await collector.accept(transfer.manifestFrame());
  const bytes = WGLive.encode(collector, 123, 2);
  assert.throws(() => WGLive.read(bytes, other), { code: 'FEEDBACK_SESSION_MISMATCH' });
  const damaged = bytes.slice();
  damaged[12] ^= 1;
  for (const bad of [null, bytes.buffer, new Uint8Array(513), bytes.subarray(0, 40), bytes.subarray(0, -1), scan(damaged),
    edit(bytes, b => b[0] ^= 1), edit(bytes, b => b[8] = 4), edit(bytes, b => b[9] = 4),
    edit(bytes, (_, v) => v.setUint16(10, 0xffff)), edit(bytes, (_, v) => v.setUint16(10, 0)),
    edit(bytes, (_, v) => v.setUint32(16, transfer.total + 1)), edit(bytes, b => b[20] = 1),
    edit(bytes, b => b[36] = 1), edit(bytes, b => b[37] = 1), edit(bytes, b => b[b.length - 5] ^= 1)]) {
    assert.throws(() => WGLive.read(bad, transfer));
  }
  assert.equal(WGLive.read(bytes, transfer).received, 0);
});

test('live playback finishes the source pass, keeps manifest cadence and advances past repeated target masks', async () => {
  const original = pattern(34 * 384 - 5), transfer = await compact(original);
  const collector = WGResilient.createCollector(), playback = WGPlayback.create(transfer);
  const next = () => playback.next().frames[0];
  const feedback = tick => WGLive.read(WGLive.encode(collector, tick, 5), transfer).feedback;
  const update = tick => playback.applyFeedback(feedback(tick), { live: true });
  const seen = new Set(), missing = new Set([2, 7, 33]);
  for (let i = 0; i < 37; i++) {
    const frame = next();
    assert.equal(frame.kind, i % 17 === 0 ? 'manifest' : 'source');
    if (frame.kind === 'source') seen.add(frame.index);
    if (!missing.has(frame.index)) await collector.accept(frame.bytes);
    if (i === 6) {
      const saved = playback.checkpoint();
      assert.equal(update(100), false);
      assert.equal(playback.restore(saved), true);
    }
  }
  assert.equal(seen.size, transfer.total);
  const saved = playback.checkpoint();
  assert.equal(update(200), true);
  assert.equal(playback.restore(saved), false);
  assert.equal(playback.targetedCount, 3);
  const first = next();
  assert.equal(first.kind, 'target');
  assert.equal(first.index, 2);
  assert.equal(update(300), true);
  const second = next();
  assert.equal(second.index, 7);
  assert.equal(next().index, 33);
  assert.equal(update(400), true);
  assert.equal(next().key, 'repair:0:0');
  assert.equal(update(500), true);
  assert.equal(next().key, 'repair:1:1');
  await collector.accept(first.bytes);
  await collector.accept(second.bytes);
  assert.equal(update(600), true);
  assert.equal(playback.targetedCount, 1);
  const last = next();
  assert.equal(last.index, 33);
  for (let i = 2; i < 10; i++) assert.equal(next().key, `repair:1:${i}`);
  assert.equal(next().kind, 'manifest');
  assert.deepEqual((await collector.accept(last.bytes)).bytes, original);
  assert.equal(feedback(700).complete, true);
  assert.equal(update(700), false);
});

test('live tracker ignores duplicate and reordered pictures across tick wrap and expires after 5 s', () => {
  const tracker = WGLive.createTracker();
  const sample = (tick, received, now) => tracker.observe({ tick, received }, { rate: 5, lanes: 2, playing: true, now });
  assert.equal(tracker.fresh(0), false);
  assert.equal(sample(0xfffffff0, 2, 100).rate, 5);
  assert.equal(sample(0xfffffff0, 44, 500), null);
  assert.equal(sample(0xffffffef, 0, 700), null);
  assert.equal(sample(3483, 32, 800).useful, undefined);
  const measured = sample(3984, 34, 900);
  assert.equal(measured.useful, 8);
  assert.equal(measured.rate, 10);
  assert.equal(sample(0xfffffffe, 2, 5000), null);
  assert.equal(tracker.fresh(5900), true);
  assert.equal(tracker.fresh(5901), false);
  tracker.reset();
  assert.equal(tracker.fresh(5902), false);
  assert.equal(sample(1, 0, 5903).rate, 5);
});

test('live tracker rolls back an unproductive increase, waits before retrying and respects rate limits', () => {
  const tracker = WGLive.createTracker();
  let rate = 5;
  function sample(tick, received) {
    const result = tracker.observe({ tick, received }, { rate, lanes: 1, playing: true, now: tick });
    rate = result.rate;
    return rate;
  }
  assert.equal(sample(0, 0), 5);
  assert.equal(sample(4000, 18), 10);
  assert.equal(sample(8000, 36), 5);
  assert.equal(sample(12000, 54), 5);
  assert.equal(sample(16000, 72), 5);
  assert.equal(sample(20000, 90), 5);
  assert.equal(sample(24000, 108), 10);
  assert.equal(sample(28000, 144), 15);
  assert.equal(sample(32000, 200), 20);
  assert.equal(sample(36000, 270), 20);
  for (const [i, expected] of [15, 10, 5, 2, 1, 1].entries()) assert.equal(sample(40000 + i * 4000, 270), expected);
  assert.equal(sample(64000, 274), 2);
});

test('live tracker remeasures after pauses, lost contact, manual changes and a new segment', () => {
  const tracker = WGLive.createTracker();
  function sample(tick, received, rate, lanes, playing = true) {
    return tracker.observe({ tick, received }, { rate, lanes, playing, now: tick });
  }
  assert.equal(sample(0, 4, 5, 1).rate, 5);
  assert.equal(sample(4000, 4, 5, 1, false).rate, 5);
  assert.equal(sample(8000, 4, 5, 1).rate, 5);
  assert.equal(sample(12000, 4, 10, 1).rate, 10);
  assert.equal(sample(16000, 4, 10, 2).rate, 10);
  assert.equal(sample(22000, 4, 10, 2).rate, 10);
  assert.equal(sample(26000, 0, 10, 2).rate, 10);
  assert.equal(sample(30000, 32, 10, 2).rate, 5);
  assert.equal(sample(34000, 68, 5, 2).rate, 5);
  assert.equal(sample(38000, 104, 5, 2).rate, 10);
});

async function large(t, size) {
  const directory = await mkdtemp(join(tmpdir(), 'wgqr-live-'));
  let sender, collector, store;
  t.after(async () => {
    collector?.dispose();
    sender?.dispose();
    await store?.dispose();
    await rm(directory, { recursive: true, force: true });
  });
  const backend = await createDiskBackend(directory);
  const { WGLarge, WGLargeStore } = runtime(backend);
  const original = pattern(size);
  store = await WGLargeStore.open();
  sender = await WGLarge.createSender(new File([original], 'file.bin'), { chunkBytes: 600 });
  collector = WGLarge.createCollector({ store });
  return { WGLarge, sender, collector, backend, original };
}

test('live v4 binds both ACKs to the file and the active segment attempt', async t => {
  const { sender, collector, WGLarge } = await large(t, 1210);
  const first = await sender.loadSegment(0);
  assert.equal((await collector.accept(first.frame(0))).kind, 'pending');
  assert.equal(WGLive.encode(collector, 1, 2), null);
  await collector.accept(first.manifestFrame());
  await collector.accept(first.frame(0));
  const old = scan(WGLive.encode(collector, 2, 15));
  const report = WGLive.read(old, first, sender);
  assert.equal(report.received, 1);
  assert.equal(report.feedback.suggestedRate, 15);
  assert.deepEqual([...report.missingSegments], [0]);
  assert.deepEqual([...report.feedback.repairTargets[0].missingFrames], [1, 2]);
  const foreign = await WGLarge.createSender(new File([pattern(1210)], 'other.bin'));
  t.after(() => foreign.dispose());
  assert.throws(() => WGLive.read(old, first));
  assert.throws(() => WGLive.read(old, first, foreign), { code: 'FEEDBACK_SESSION_MISMATCH' });
  assert.throws(() => WGLive.read(edit(old, b => b[b.length - 5] ^= 1), first, sender));
  const innerAt = 38 + new DataView(old.buffer).getUint16(10);
  const noInner = edit(old.slice(0, innerAt + 4), () => {});
  assert.throws(() => WGLive.read(noInner, first, sender));
  const oldFrame = first.frame(2);
  const second = await sender.loadSegment(0);
  assert.notEqual(first.innerId, second.innerId);
  assert.throws(() => WGLive.read(old, second, sender));
  await collector.accept(second.manifestFrame());
  assert.equal((await collector.accept(oldFrame)).kind, 'pending');
  const current = WGLive.encode(collector, 3, 5);
  assert.equal(WGLive.read(current, second, sender).received, 0);
  // Even a current envelope cannot carry an old inner ACK.
  const mixed = edit(old, b => b.set(current.subarray(20, 36), 20));
  assert.throws(() => WGLive.read(mixed, second, sender), { code: 'FEEDBACK_SESSION_MISMATCH' });
  collector.reset();
  assert.equal((await collector.resume()).completedSegments, 0);
  assert.equal(WGLive.encode(collector, 4, 5), null);
});

test('live v4 acknowledges a segment only after durable write, and the file only after finalization', async t => {
  const { sender, collector, backend } = await large(t, 1024);
  const transfer = await sender.loadSegment(0);
  await collector.accept(transfer.manifestFrame());
  await collector.accept(transfer.frame(0));
  const pending = WGLive.encode(collector, 1, 5);
  assert.equal(WGLive.read(pending, transfer, sender).complete, false);
  let duringSegment, duringFinal;
  backend.faults.before = ({ op, path }) => {
    if (op !== 'close') return;
    if (path.endsWith('segment-000.bin')) duringSegment = WGLive.encode(collector, 2, 5);
    if (path.endsWith('received.zip')) duringFinal = WGLive.encode(collector, 3, 5);
  };
  assert.equal((await collector.accept(transfer.frame(1))).kind, 'complete');
  assert.equal(duringSegment, null);
  const writing = WGLive.read(duringFinal, transfer, sender);
  assert.equal(writing.complete, false);
  assert.deepEqual([...writing.missingSegments], []);
  assert.equal(writing.feedback, null);
  const final = WGLive.encode(collector, 4, 5);
  assert.equal(WGLive.read(final, transfer, sender).complete, true);
  assert.throws(() => WGLive.read(edit(final, (_, view) => view.setUint32(16, 1)), transfer, sender));
  const spliced = edit(pending, b => b.set(final.subarray(38, -4), 38));
  assert.throws(() => WGLive.read(spliced, transfer, sender));
  collector.reset();
  assert.equal((await collector.resume()).kind, 'complete');
  assert.equal(WGLive.encode(collector, 5, 5), null);
  const retry = await sender.loadSegment(0);
  assert.throws(() => WGLive.read(final, retry, sender));
  assert.equal((await collector.accept(retry.frame(0))).kind, 'complete');
  assert.equal(WGLive.read(WGLive.encode(collector, 6, 5), retry, sender).complete, true);
  collector.dispose();
  assert.equal(WGLive.encode(collector, 7, 5), null);
});

test('live v4 goes back to an abandoned segment and confirms the complete byte-exact file', async t => {
  const segmentSize = 2 * 1024 * 1024;
  const { sender, collector, original } = await large(t, segmentSize + 1201);
  const abandoned = await sender.loadSegment(0);
  await collector.accept(abandoned.manifestFrame());
  await collector.accept(abandoned.frame(0));
  const old = WGLive.encode(collector, 1, 10);
  assert.deepEqual([...WGLive.read(old, abandoned, sender).missingSegments], [0, 1]);
  const tail = await sender.loadSegment(1);
  assert.throws(() => WGLive.read(old, tail, sender));
  await collector.accept(tail.manifestFrame());
  for (let i = 0; i < tail.total; i++) await collector.accept(tail.frame(i));
  const repeat = tail.frame(0);
  assert.equal((await collector.accept(repeat)).duplicate, true);
  const ack = WGLive.encode(collector, 2, 10);
  const report = WGLive.read(ack, tail, sender);
  assert.equal(report.complete, false);
  assert.equal(report.feedback, null);
  assert.equal(report.received, 0);
  assert.deepEqual([...report.missingSegments], [0]);
  const retry = await sender.loadSegment(report.missingSegments[0]);
  assert.throws(() => WGLive.read(old, retry, sender));
  assert.throws(() => WGLive.read(ack, retry, sender));
  await collector.accept(retry.manifestFrame());
  assert.equal(collector.state.received, 0);
  await collector.accept(retry.frame(0));
  // Another picture of the durable segment must not discard the active partial segment.
  assert.equal((await collector.accept(repeat)).duplicate, true);
  assert.equal(collector.state.currentSegment, 0);
  assert.equal(collector.state.received, 1);
  for (let i = 1; i < retry.total; i++) if (i !== 42) await collector.accept(retry.frame(i));
  const repair = WGLive.read(WGLive.encode(collector, 3, 10), retry, sender);
  assert.equal(repair.received, retry.total - 1);
  assert.deepEqual([...repair.feedback.missingBlocks], [1]);
  assert.deepEqual([...repair.feedback.repairTargets[0].missingFrames], [42]);
  const result = await collector.accept(retry.frame(42));
  assert.equal(result.kind, 'complete');
  assert.equal(result.file.size, original.length);
  for (const start of [0, segmentSize]) {
    const bytes = new Uint8Array(await result.file.slice(start, start + segmentSize).arrayBuffer());
    assert.deepEqual(bytes, original.subarray(start, start + segmentSize));
  }
  const final = WGLive.read(scan(WGLive.encode(collector, 4, 10)), retry, sender);
  assert.equal(final.complete, true);
  assert.deepEqual([...final.missingSegments], []);
  assert.equal(final.feedback, null);
  assert.equal(final.received, 0);
});
