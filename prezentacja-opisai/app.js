(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const initialText = $('#demo-result').value;
  const email = 'guziczak@proton.me';
  let message = '';

  const toggle = $('.menu-toggle');
  const nav = $('#menu');
  function closeMenu() {
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Otwórz menu');
    nav.classList.remove('open');
  }
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Zamknij menu' : 'Otwórz menu');
    nav.classList.toggle('open', open);
  });
  nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || toggle.getAttribute('aria-expanded') !== 'true') return;
    const focusWasInside = nav.contains(document.activeElement);
    closeMenu();
    if (focusWasInside) toggle.focus();
  });

  function setStage(stage, focus = true) {
    $('.demo-app').dataset.stage = stage;
    ['note', 'review', 'done'].forEach((key) => {
      $('#demo-' + key).hidden = key !== stage;
      const step = document.querySelector('[data-step="' + key + '"]');
      step.classList.toggle('active', key === stage);
      const order = ['note', 'review', 'done'];
      step.classList.toggle('complete', order.indexOf(key) < order.indexOf(stage));
      if (key === stage) step.setAttribute('aria-current', 'step');
      else step.removeAttribute('aria-current');
    });
    const announcements = {
      note: 'Przykład rozpoczęty od nowa. Kliknij bąbelek, aby zobaczyć propozycję opisu.',
      review: 'Przygotowano przykładowy opis. Możesz go edytować. Przed zatwierdzeniem sprawdź treść.',
      done: 'Zatwierdzono przykład wpisu do pól. Całą wizytę zapisujesz następnie w Klinice XP.'
    };
    $('#demo-announcement').textContent = announcements[stage];
    if (focus) {
      const target = { note: '#run-demo', review: '#demo-result', done: '#reset-demo' }[stage];
      $(target).focus({preventScroll:true});
    }
  }
  function startReview(focus = true) {
    $('#demo-ack').checked = false;
    $('#approve-demo').disabled = true;
    setStage('review', focus);
  }
  $('#run-demo').addEventListener('click', () => startReview());
  $('#demo-ack').addEventListener('change', () => {
    $('#approve-demo').disabled = !$('#demo-ack').checked || !$('#demo-result').value.trim();
  });
  $('#demo-result').addEventListener('input', () => {
    $('#demo-ack').checked = false;
    $('#approve-demo').disabled = true;
  });
  $('#approve-demo').addEventListener('click', () => {
    if (!$('#demo-ack').checked || !$('#demo-result').value.trim()) return;
    $('#demo-written').textContent = $('#demo-result').value;
    setStage('done');
  });
  $('#reset-demo').addEventListener('click', () => {
    $('#demo-result').value = initialText;
    $('#demo-ack').checked = false;
    $('#approve-demo').disabled = true;
    setStage('note');
  });
  $('#show-review').addEventListener('click', () => startReview());

  const smsExamples = {
    visit: { label: 'Wizyta kontrolna', time: 'Jutro, godz. 10:30', body: 'Dzień dobry! Przypominamy o jutrzejszej wizycie Meli o godz. 10:30. Do zobaczenia w gabinecie.' },
    vaccine: { label: 'Szczepienie przeciwko wściekliźnie', time: 'W zaplanowanym terminie', body: 'Dzień dobry! Zbliża się termin kolejnego szczepienia Bruna przeciwko wściekliźnie. Prosimy o kontakt z gabinetem, aby umówić wizytę.' }
  };
  document.querySelectorAll('[data-sms]').forEach((button) => {
    button.addEventListener('click', () => {
      document.querySelectorAll('[data-sms]').forEach((item) => {
        const selected = item === button;
        item.classList.toggle('active', selected);
        item.setAttribute('aria-pressed', String(selected));
      });
      const example = smsExamples[button.dataset.sms];
      $('#sms-calendar-label').textContent = example.label;
      $('#sms-calendar-time').textContent = example.time;
      $('#sms-body').textContent = example.body;
    });
  });

  async function copyText(value, feedback) {
    try {
      await navigator.clipboard.writeText(value);
      feedback.textContent = 'Skopiowano.';
    } catch {
      feedback.textContent = 'Automatyczne kopiowanie jest niedostępne. Zaznacz i skopiuj widoczny tekst.';
      if (value !== email) {
        let output = $('#manual-message-copy');
        if (!output) {
          output = document.createElement('textarea');
          output.id = 'manual-message-copy';
          output.setAttribute('aria-label', 'Treść wiadomości do ręcznego skopiowania');
          output.style.cssText = 'width:100%;min-height:180px;margin-top:10px;padding:10px;font-size:14px;border:1px solid #dfe5ef;border-radius:7px;';
          $('#contact-fallback').appendChild(output);
        }
        output.value = value;
        output.focus();
        output.select();
      }
    }
  }
  $('#copy-email').addEventListener('click', () => copyText(email, $('#copy-feedback')));
  $('#contact-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = $('#contact-name').value.trim();
    message = [
      'Dzień dobry,', '',
      'chcę poznać OpisAI i ustalić termin pokazu.',
      'Interesuje mnie: ' + $('#interest').value + '.',
      'Korzystam z Kliniki XP: ' + $('#clinic').value + '.',
      '', 'Proszę o informację o dostępności pokazu i warunkach wdrożenia.',
      '', name || 'Pozdrawiam'
    ].join('\n');
    $('#contact-fallback').hidden = false;
    $('#message-copy-feedback').textContent = '';
    window.location.href = 'mailto:' + email + '?subject=' + encodeURIComponent('OpisAI — pokaz i wdrożenie') + '&body=' + encodeURIComponent(message);
  });
  $('#copy-message').addEventListener('click', () => copyText(message, $('#message-copy-feedback')));
  const privacy = $('#privacy-dialog');
  $('#privacy-open').addEventListener('click', () => privacy.showModal());
  $('#privacy-close').addEventListener('click', () => privacy.close());
  privacy.addEventListener('click', (event) => {
    if (event.target !== privacy) return;
    const r = privacy.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) privacy.close();
  });
})();
