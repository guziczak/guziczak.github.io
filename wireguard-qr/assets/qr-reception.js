/* Keep a single verified download independently of the next scan attempt. */
(function (root) {
  'use strict';

  function createOutput({ ui, cleanName, byteCount, fileKind, preview, downloadBlob, status }) {
    let result = null;
    function clear() {
      result?.bytes?.fill(0);
      result = null;
      ui['decoded-empty'].hidden = false;
      ui['decoded-result'].hidden = true;
      ui['decoded-size'].textContent = '';
      ui['decoded-kind'].textContent = '';
      ui['download-file'].disabled = true;
      ui['output-name'].value = 'wireguard.conf';
      ui['preview-decoded'].open = false;
      ui['decoded-preview'].textContent = '';
    }
    function replace(next, name, size) {
      clear();
      result = next;
      ui['decoded-size'].textContent = byteCount(size);
      ui['decoded-kind'].textContent = result.kind;
      ui['output-name'].value = name;
      ui['decoded-empty'].hidden = true;
      ui['decoded-result'].hidden = false;
      ui['download-file'].disabled = false;
    }
    function setBytes(input, filename) {
      const bytes = Uint8Array.from(input);
      const kind = fileKind(bytes);
      const name = filename ? cleanName(filename) : kind === 'Archiwum ZIP' ? 'pliki.zip'
        : kind === 'Konfiguracja WireGuard' ? 'wireguard.conf'
          : kind === 'Plik binarny' ? 'odczytany-plik.bin' : 'odczytany-plik.txt';
      replace({ bytes, kind }, name, bytes.length);
    }
    function setFile(file, name) {
      replace({ file, kind: 'Duży plik · sprawdzone części' }, cleanName(name, 'plik.bin'), file.size);
    }
    function markPrevious() {
      if (result) ui['decoded-kind'].textContent = 'Poprzedni wynik · ' + result.kind;
    }
    ui['download-file'].addEventListener('click', () => {
      if (!result) return;
      const name = cleanName(ui['output-name'].value);
      ui['output-name'].value = name;
      downloadBlob(result.file || new Blob([result.bytes], { type: 'application/octet-stream' }), name);
      status('Plik gotowy do zapisania — zachowano odczytane bajty');
    });
    ui['preview-decoded'].addEventListener('toggle', () => {
      ui['decoded-preview'].textContent = !result || !ui['preview-decoded'].open ? ''
        : result.file ? 'Duży plik został zapisany lokalnie i sprawdzony. Pobranie zachowa wszystkie jego bajty; archiwum rozpakujesz po pobraniu.'
          : preview(result.bytes);
    });
    return { clear, setBytes, setFile, markPrevious,
      get ready() { return Boolean(result); },
      get stored() { return Boolean(result?.file); } };
  }

  // A file picker can sort the manifest last. Cache only a small amount of
  // decoded data, never pixels. Beyond the cap keep one bit per pending symbol
  // in each selected file and rescan those images once their description arrives.
  const MAX_PENDING_BYTES = 512 * 1024;
  async function importImages(files, { current, scan, receive, onProgress }) {
    const pending = new Map();
    let cached = 0, unreadable = 0, found = 0, rejected = 0, lastImageError = '';

    async function read(index) {
      try {
        const result = await scan(files[index]);
        if (result) return result.results || [result];
      } catch (error) { lastImageError = error.message; }
      unreadable++;
      return [];
    }
    function defer(key, index, slot, bytes) {
      if (!pending.has(key)) pending.set(key, { packets: [], images: new Map() });
      const { packets, images } = pending.get(key);
      if (cached + bytes.length <= MAX_PENDING_BYTES) {
        packets.push(Uint8Array.from(bytes));
        cached += bytes.length;
      } else {
        // The supported layouts have at most 20 symbols.
        images.set(index, (images.get(index) || 0) | (1 << slot));
      }
    }
    async function accept(bytes) {
      const outcome = await receive(bytes);
      if (outcome.error || outcome.foreign || outcome.blocked) rejected++;
      return outcome;
    }
    async function replay(key) {
      const { packets, images } = pending.get(key);
      for (const packet of packets) {
        if (!current() || (await accept(packet)).done) return true;
        cached -= packet.length;
        packet.fill(0);
      }
      for (const [index, slots] of images) {
        if (!current()) return true;
        onProgress(index, true);
        const results = await read(index);
        for (const [slot, result] of results.entries()) {
          if (!current()) return true;
          if ((slots & (1 << slot)) && (await accept(result.bytes)).done) return true;
        }
      }
      pending.delete(key);
      return false;
    }
    try {
      for (let index = 0; index < files.length; index++) {
        if (!current()) return;
        onProgress(index, false);
        const results = await read(index);
        if (results.length) found++;
        for (const [slot, result] of results.entries()) {
          if (!current()) return;
          const outcome = await accept(result.bytes);
          if (!current() || outcome.done) return;
          if (outcome.pending) defer(outcome.pending, index, slot, result.bytes);
          if (outcome.manifest && pending.has(outcome.manifest) && await replay(outcome.manifest)) return;
        }
      }
      return { found, unreadable, rejected, lastImageError, waiting: pending.size > 0 };
    } finally {
      for (const { packets } of pending.values()) for (const packet of packets) packet.fill(0);
    }
  }

  root.WGReception = Object.freeze({ createOutput, importImages });
})(typeof window !== 'undefined' ? window : globalThis);
