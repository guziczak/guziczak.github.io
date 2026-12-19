(function (root) {
  'use strict';

  function create({ ui, setText, calibrationView }) {
    let calibrationRenderedKey = '';
    let calibrationMapKey = '';
    const calibrationMapCells = new Map();

    function calibrationCellLabel(cell, { fromImages, adaptive }) {
      if (adaptive && cell.selected) return cell.state === 'passed' ? '✓ Wybrany' : 'Wybrany z lukami';
      if (cell.state === 'passed') return fromImages ? '✓ Komplet' : '✓ Przeszło';
      if (adaptive && cell.state === 'failed' && cell.received) return 'Z lukami';
      if (cell.state === 'failed') return '× Nie przeszło';
      if (cell.state === 'running') return '● Pomiar';
      return cell.active ? '… Ustawienie' : '— Czeka';
    }
    function renderCalibrationDashboard(state, fromImages) {
      const model = calibrationView?.compute(state, { fromImages });
      if (!model) {
        calibrationMapKey = '';
        calibrationMapCells.clear();
        ui['calibration-map'].replaceChildren();
        setText(ui['calibration-view-status'], 'Czekam na kody kalibracyjne nadajnika.');
        for (const name of ['grid', 'rate', 'density']) setText(ui['calibration-current-' + name], '—');
        for (const name of ['passed', 'failed', 'pending', 'running']) setText(ui['calibration-count-' + name], '0');
        setText(ui['calibration-current-detail'], 'Na nadajniku wybierz „Kalibracja”. Tutaj uruchom kamerę i pokaż jej próbne kody. Plik nie jest potrzebny.');
        setText(ui['calibration-map-help'], 'Mapa pojawi się po odczytaniu planu próby. Szare pola będą czekać na pomiar; przed odebraniem kodów nie ma jeszcze wyników.');
        return null;
      }
      if (calibrationMapKey !== model.key) {
        calibrationMapKey = model.key;
        calibrationMapCells.clear();
        ui['calibration-map'].replaceChildren();
        for (const group of model.groups) {
          const region = document.createElement('div');
          region.className = 'calibration-map-scroll';
          region.tabIndex = 0;
          region.setAttribute('role', 'region');
          region.setAttribute('aria-label', `Wyniki dla gęstości ${group.modules} × ${group.modules} modułów, ${group.chunkBytes} B danych`);
          const table = document.createElement('table'); table.className = 'calibration-map-table';
          const caption = document.createElement('caption');
          caption.textContent = `${group.modules} × ${group.modules} modułów · ${group.chunkBytes} B danych na QR`;
          table.appendChild(caption);
          const head = document.createElement('thead');
          const headings = document.createElement('tr');
          const axis = document.createElement('th'); axis.setAttribute('scope', 'col'); axis.textContent = 'QR: X × Y';
          headings.appendChild(axis);
          for (const fps of group.frequencies) {
            const heading = document.createElement('th'); heading.setAttribute('scope', 'col'); heading.textContent = `${fps} Hz`;
            headings.appendChild(heading);
          }
          head.appendChild(headings); table.appendChild(head);
          const body = document.createElement('tbody');
          for (const layout of group.layouts) {
            const row = document.createElement('tr');
            const heading = document.createElement('th'); heading.setAttribute('scope', 'row');
            heading.textContent = `${layout.grid.columns} × ${layout.grid.rows}`;
            row.appendChild(heading);
            for (const cell of layout.cells) {
              const element = document.createElement('td');
              element.dataset.profileIndex = String(cell.index);
              element.dataset.columns = String(cell.grid.columns);
              element.dataset.rows = String(cell.grid.rows);
              element.dataset.fps = String(cell.fps);
              element.dataset.chunkBytes = String(cell.chunkBytes);
              element.dataset.modules = String(cell.modules);
              const content = document.createElement('span'); content.className = 'calibration-map-cell';
              const value = document.createElement('strong'); value.className = 'calibration-map-value';
              const detail = document.createElement('span'); detail.className = 'calibration-map-label';
              content.appendChild(value); content.appendChild(detail); element.appendChild(content); row.appendChild(element);
              calibrationMapCells.set(cell.index, { element, value, detail });
            }
            body.appendChild(row);
          }
          table.appendChild(body); region.appendChild(table); ui['calibration-map'].appendChild(region);
        }
      }
      for (const group of model.groups) for (const layout of group.layouts) for (const cell of layout.cells) {
        const entry = calibrationMapCells.get(cell.index);
        if (!entry) continue;
        const label = calibrationCellLabel(cell, model);
        const speed = model.adaptive && model.ended ? ' · ' + cell.bytesPerSecond.toLocaleString('pl-PL') + ' B/s' : '';
        const detail = cell.state === 'pending' ? cell.active ? 'Przed pomiarem' : 'Nieprzetestowane'
          : `${cell.received}/${cell.expected}${cell.state === 'failed' ? ` · braki: ${cell.missing}` : ' paczek'}${speed}`;
        if (entry.element.dataset.state !== cell.state) entry.element.dataset.state = cell.state;
        const active = String(cell.active), best = String(cell.selected);
        if (entry.element.dataset.active !== active) entry.element.dataset.active = active;
        if (entry.element.dataset.best !== best) entry.element.dataset.best = best;
        setText(entry.value, label); setText(entry.detail, detail);
        const description = `${cell.grid.columns} × ${cell.grid.rows} QR, ${cell.fps} Hz, ${cell.modules} × ${cell.modules} modułów: ${label}. ${detail}.`;
        if (entry.element.getAttribute('aria-label') !== description) entry.element.setAttribute('aria-label', description);
      }
      for (const name of ['passed', 'failed', 'pending', 'running']) {
        setText(ui['calibration-count-' + name], String(model.counts[name]));
      }
      const current = model.current;
      setText(ui['calibration-current-grid'], current ? `${current.grid.columns} × ${current.grid.rows} QR` : '—');
      setText(ui['calibration-current-rate'], current ? `${current.fps} Hz` : '—');
      setText(ui['calibration-current-density'], current ? `${current.modules} × ${current.modules} modułów` : '—');
      const phaseText = model.ended ? 'Kalibracja zakończona — sprawdź mapę wyników.'
        : model.phase === 'setup' ? 'Ustaw kamerę. Pomiar rozpoczynasz na nadajniku.'
        : model.phase === 'settling' ? 'Zmiana ustawień — za chwilę pomiar kolejnej kombinacji.'
        : `Pomiar kombinacji ${current.index + 1}/${model.totalProfiles}.`;
      setText(ui['calibration-view-status'], fromImages ? `Odczyt z obrazów — bez pomiaru szybkości kamery. ${phaseText}` : phaseText);
      const counts = current && model.phase !== 'setup' && model.phase !== 'settling'
        ? `${current.received}/${current.expected} paczek · ${current.coverage.toLocaleString('pl-PL', { maximumFractionDigits: 1 })}% · ${model.ended ? 'braki' : 'jeszcze do odebrania'}: ${current.missing}. ` : '';
      setText(ui['calibration-current-detail'], current?.headerOnly
        ? `Rzadkie kody ustawienia kadru zawierają ${current.payloadBytes} B opisu próby. Pomiar tego profilu użyje ${current.plannedModules} × ${current.plannedModules} modułów i ${current.plannedChunkBytes} B danych na kod. Pomiar jeszcze się nie rozpoczął.`
        : current ? `${counts}${current.chunkBytes} B danych w kodzie. ${model.phase === 'setup' || model.phase === 'settling' ? 'Nieruchome kody służą do ustawienia kadru i nie liczą się do wyniku.'
          : model.ended ? 'Powyżej widać ostatnią mierzoną kombinację.' : 'Zielony wynik wymaga kompletu paczek z całych 4 sekund próby.'}` : '');
      setText(ui['calibration-map-help'], fromImages
        ? 'Odczyt z obrazów sprawdza tylko kompletność paczek. Zielony „Komplet” nie potwierdza odbioru z podaną częstotliwością. Wykonaj nową próbę kamerą, aby dobrać szybkość.'
        : `X to liczba kodów poziomo, Y — pionowo. Hz oznacza zmianę całego układu na sekundę. Moduł to mały kwadrat wewnątrz QR; jego rozmiar w pikselach zależy od ekranu. ${state.landscapeOnly
          ? state.allLayouts ? state.version >= 6
            ? 'Próba obejmuje jeden QR oraz 10 układów poziomych do 5 × 4. Dla wielu kodów liczba kolumn jest większa od liczby wierszy.'
            : 'Próba obejmuje jeden QR oraz 9 układów poziomych do 5 × 3. Dla wielu kodów liczba kolumn jest większa od liczby wierszy.'
            : state.compareLayouts ? 'Szybkie porównanie obejmuje 1 × 1, 2 × 1, 3 × 1 i 3 × 2.' : 'Próba obejmuje wybrany układ poziomy albo jeden QR.'
          : state.allLayouts ? 'To poprzedni plan obejmujący wszystkie 15 siatek. Nowa kalibracja nadajnika sprawdza wyłącznie jeden QR i układy poziome.'
            : state.compareLayouts ? 'To poprzedni plan porównujący 1 × 1, 2 × 1, 1 × 2 i 2 × 2. Nowa kalibracja nadajnika sprawdza układy poziome.'
              : 'Próba obejmuje tylko układ wybrany na nadajniku.'}`);
      return model;
    }
    function renderCalibrationResults(state, fromImages) {
      const model = renderCalibrationDashboard(state, fromImages);
      const closed = model.groups.flatMap(group => group.layouts.flatMap(layout => layout.cells)).filter(cell => cell.closed);
      const key = `${model.key}:${model.phase}:${state.ended}:${fromImages}:${model.adaptive}:${model.bestIndex}:${closed.map(cell => `${cell.index}:${cell.received}`).join(',')}`;
      if (calibrationRenderedKey === key) return;
      calibrationRenderedKey = key;
      const legacy = state.version < 3;
      ui['calibration-results'].replaceChildren();
      const completed = new Map(closed.map(cell => [cell.index, cell]));
      const show = state.results.filter(result => completed.has(result.index));
      for (const result of show) {
        const row = document.createElement('li');
        const cell = completed.get(result.index);
        row.dataset.quality = cell.state === 'passed' ? 'good' : cell.selected && model.partial ? 'warning' : 'failed';
        row.dataset.best = String(cell.selected);
        const grid = result.grid || { columns: state.lanes, rows: 1 };
        const title = document.createElement('strong');
        title.className = 'calibration-result-profile';
        title.textContent = `${grid.columns} × ${grid.rows} QR · ${result.fps} zmian/s · ${result.chunkBytes} B`;
        if (cell.selected && model.partial) title.textContent += ' · Wybrany z lukami';
        const detail = document.createElement('span'); detail.className = 'calibration-result-value';
        detail.textContent = legacy ? `${result.samples} odczytów${fromImages ? '' : ` · ${Math.round(result.bytesPerSecond)} B/s`}`
          : `${result.received}/${result.expected} paczek · ${result.coverage.toLocaleString('pl-PL', { maximumFractionDigits: 1 })}% · braki: ${result.missing}${fromImages ? '' : ` · ${Math.round(result.bytesPerSecond).toLocaleString('pl-PL')} B/s`}`;
        row.appendChild(title); row.appendChild(detail);
        if (!legacy) {
          const windows = document.createElement('ul'); windows.className = 'calibration-result-windows';
          for (const sample of result.perSecond) {
            const item = document.createElement('li');
            item.textContent = `${sample.index + 1}. s: ${sample.received}/${sample.expected}${fromImages ? '' : ` · ${Math.round(sample.bytesPerSecond)} B/s`}`;
            windows.appendChild(item);
          }
          row.appendChild(windows);
        }
        ui['calibration-results'].appendChild(row);
      }
      ui['calibration-coverage'].textContent = fromImages
        ? 'Kody wczytano z obrazów. To sprawdza kompletność paczek; do dobrania szybkości wykonaj nową próbę kamerą.'
        : legacy ? 'To starszy format próby. Odśwież oba urządzenia, aby mierzyć luki i porównywać siatki.'
        : `Profile z odczytem: ${state.measuredProfiles}/${state.totalProfiles}. Okna 1–4 odpowiadają sekundom nadawania. Braki obejmują całą drogę: przygotowanie, wyświetlenie i odczyt. Duplikaty nie zwiększają wyniku.`;
      if (model.adaptive) ui['calibration-coverage'].textContent += ' Tryb adaptacyjny porównuje liczbę bajtów odczytanych w ciągu 4 sekund. Uzupełnianie braków może wydłużyć przesyłanie pliku.';
    }
    function reset() {
      calibrationView.reset();
      calibrationRenderedKey = '';
      ui['calibration-results'].replaceChildren();
      renderCalibrationDashboard(null, false);
    }
    return { reset, render: renderCalibrationResults, invalidate() { calibrationRenderedKey = ''; } };
  }
  root.WGDashboard = Object.freeze({ create });
})(window);
