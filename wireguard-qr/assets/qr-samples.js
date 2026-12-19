(function (root) {
  'use strict';

  function bind({ ui, selectFiles, encodeFile, encodeLargeFile }) {
    ui['sample-file'].addEventListener('click', () => {
      const sample = '# PRZYKLAD DEMONSTRACYJNY — nie jest aktywnym VPN\n[Interface]\nPrivateKey = DEMO_NIEPRAWIDLOWY_KLUCZ\nAddress = 10.0.0.2/32\n\n[Peer]\nPublicKey = DEMO_NIEPRAWIDLOWY_KLUCZ\nEndpoint = vpn.example.com:51820\nAllowedIPs = 0.0.0.0/0, ::/0\n';
      ui['transfer-mode'].value = 'auto';
      encodeFile(new File([sample], 'przyklad-demo.conf', { type: 'text/plain' }));
    });
    ui['series-sample'].addEventListener('click', () => {
      const heading = '# DEMO SERII QR - dane testowe, bez kluczy i hasel.\n';
      const contents = (heading + 'Przykladowy plik do transferu przez piec kodow QR.\n'.repeat(70)).slice(0, 1920);
      ui['transfer-mode'].value = 'series';
      ui['qr-density'].value = '384';
      ui['compress-single'].checked = false;
      selectFiles([new File([contents], 'przyklad-serii-demo.txt', { type: 'text/plain' })]);
    });
    ui['speed-sample'].addEventListener('click', () => {
      const bytes = new Uint8Array(100 * 1024);
      let seed = 0x71525432;
      for (let index = 0; index < bytes.length; index++) {
        seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
        bytes[index] = seed & 255;
      }
      const file = new File([bytes], 'test-transferu-100KiB.bin', { type: 'application/octet-stream' });
      bytes.fill(0);
      ui['transfer-mode'].value = 'series';
      selectFiles([file]);
    });
    ui['large-sample'].addEventListener('click', () => {
      const bytes = new Uint8Array(4 * 1024 * 1024);
      let seed = 0x4c524734;
      for (let index = 0; index < bytes.length; index++) {
        seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; bytes[index] = seed & 255;
      }
      const file = new File([bytes], 'test-duzego-transferu-4MiB.bin', { type: 'application/octet-stream' });
      bytes.fill(0);
      ui['transfer-mode'].value = 'large';
      void encodeLargeFile(file);
    });
    ui['zip-sample'].addEventListener('click', () => {
      const configuration = '# DEMO ZIP - ten plik nie tworzy aktywnego VPN.\n[Interface]\nPrivateKey = DEMO_NIEPRAWIDLOWY_KLUCZ\nAddress = 10.0.0.2/32\n\n[Peer]\nPublicKey = DEMO_NIEPRAWIDLOWY_KLUCZ\nEndpoint = vpn.example.com:51820\nAllowedIPs = 0.0.0.0/0\n';
      const note = 'To sa nieszkodliwe pliki demonstracyjne. Archiwum powstaje lokalnie w przegladarce.\nPo odebraniu kompletnej serii QR pobierz pliki.zip i rozpakuj je na swoim urzadzeniu.\nKonfiguracja demo zawiera niewazne klucze. Nie wpisuj tutaj prawdziwych hasel do celow testowych.\n';
      const settings = JSON.stringify({ demo: true, secret: false, description: 'Przykladowe dane do testu ZIP', items: Array.from({ length: 12 }, (_, index) => ({ number: index + 1, label: `element-${index + 1}`, enabled: index % 3 === 0 })) }, null, 2) + '\n';
      selectFiles([
        new File([configuration], 'demo-wireguard.conf', { type: 'text/plain' }),
        new File([note], 'czytaj-mnie.txt', { type: 'text/plain' }),
        new File([settings], 'ustawienia-demo.json', { type: 'application/json' })
      ]);
    });
  }
  root.WGSamples = Object.freeze({ bind });
})(window);
