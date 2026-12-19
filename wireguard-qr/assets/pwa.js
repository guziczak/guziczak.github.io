(() => {
  'use strict';
  const status = document.getElementById('offline-state');
  const hint = document.getElementById('offline-hint');
  const button = document.getElementById('install-app');
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches;
  let promptEvent;
  let ready = false;
  function showReady() {
    ready = true;
    status.textContent = 'Aplikacja gotowa do pracy offline';
    hint.textContent = standalone()
      ? 'Możesz otworzyć aplikację bez sieci. Na drugim laptopie również przygotuj ją do pracy offline.'
      : 'Otwórz ten sam adres w tej przeglądarce także bez sieci. Jeśli przeglądarka oferuje instalację, znajdziesz ją również w jej menu.';
    button.hidden = !promptEvent || standalone();
  }
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    promptEvent = event;
    if (ready) showReady();
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    button.hidden = true;
    hint.textContent = 'Aplikacja jest zainstalowana. Uruchomisz ją z listy aplikacji.';
  });
  button.addEventListener('click', async () => {
    const install = promptEvent;
    if (!install) return;
    button.hidden = true;
    promptEvent = null;
    try {
      await install.prompt();
      await install.userChoice;
    } catch {
      hint.textContent = 'Spróbuj zainstalować aplikację z menu przeglądarki.';
    }
  });

  async function prepare() {
    if (!window.isSecureContext || !navigator.serviceWorker || !/^https?:$/.test(location.protocol)) {
      status.textContent = 'Instalacja offline jest tutaj niedostępna';
      hint.textContent = 'Otwórz stronę przez HTTPS lub na localhost w przeglądarce obsługującej pracę offline.';
      return;
    }
    const registration = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
    // The parent site can have a different worker. Only confirm our own active registration.
    const worker = registration.active || registration.installing || registration.waiting;
    if (!worker) throw new Error('Offline installation unavailable');
    if (worker.state !== 'activated') await new Promise((resolve, reject) => {
      const changed = () => {
        if (worker.state === 'activated') resolve();
        else if (worker.state === 'redundant') reject(new Error('Offline installation failed'));
        else return;
        worker.removeEventListener('statechange', changed);
      };
      worker.addEventListener('statechange', changed);
      changed();
    });
    showReady();
  }
  prepare().catch(() => {
    status.textContent = 'Nie udało się przygotować wersji offline';
    hint.textContent = 'Możesz nadal korzystać z otwartej strony. Sprawdź połączenie i wolne miejsce, a po zakończeniu transferu otwórz stronę ponownie.';
  });
})();
