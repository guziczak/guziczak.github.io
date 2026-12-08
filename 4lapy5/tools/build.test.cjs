'use strict';

// Run with: node --test "4lapy5/tools/*.test.cjs"
// Guards the generated pages: they must be current, structurally identical in both
// languages, internally consistent, and in step with the opening hours in site.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { build, hourGroups } = require('./build.cjs');
const site = require('../site.js');

const root = path.join(__dirname, '..');
const disk = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const pages = build();
const content = JSON.parse(disk('src/content.json'));
const css = disk('styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const LANGUAGES = { pl: 'index.html', en: 'en/index.html' };
const PRIVACY = { pl: 'polityka-prywatnosci/index.html', en: 'en/privacy-policy/index.html' };

// Attributes whose values are translated or language-specific; everything else is structure.
const TEXT_ATTRIBUTES = new Set(['aria-label', 'title', 'alt', 'content', 'placeholder', 'lang', 'hreflang', 'href', 'src', 'srcset',
  'data-placeholder', 'data-tip', 'data-tip-holiday', 'abbr']);
function skeleton(html) {
  const tags = [];
  const tagPattern = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'<>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>]+))?)*)\s*\/?>/g;
  let tag;
  while ((tag = tagPattern.exec(html))) {
    if (tag[1]) { tags.push(`</${tag[2]}>`); continue; }
    const attributes = [];
    const attributePattern = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+)))?/g;
    let attribute;
    while ((attribute = attributePattern.exec(tag[3]))) {
      const value = attribute[2] ?? attribute[3] ?? attribute[4] ?? '';
      attributes.push(TEXT_ATTRIBUTES.has(attribute[1]) ? attribute[1] : `${attribute[1]}=${value}`);
    }
    tags.push(`<${tag[2]} ${attributes.sort().join(' ')}>`);
  }
  return tags;
}

test('the generated pages on disk are current', () => {
  for (const [file, html] of Object.entries(pages)) {
    assert.equal(disk(file), html, `${file} is stale: run "node 4lapy5/tools/build.cjs"`);
    assert.doesNotMatch(html, /\{\{|\}\}/, `${file} has an unresolved placeholder`);
  }
});

test('Polish and English pages share one structure', () => {
  for (const pair of [LANGUAGES, PRIVACY]) {
    const pl = skeleton(pages[pair.pl]);
    const en = skeleton(pages[pair.en]);
    assert.deepEqual(pl, en, pair.pl);
  }
});

test('each home footer links to a standalone privacy page in its language', () => {
  const url = file => new URL(file.replace(/index\.html$/, ''), content.shared.siteUrl).href;
  const destinations = (html, base) => [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)]
    .map(match => new URL(match[1], base).href);
  for (const [language, file] of Object.entries(PRIVACY)) {
    const html = pages[file];
    const home = LANGUAGES[language];
    const footer = pages[home].match(/<footer\b[^>]*>[\s\S]*?<\/footer>/)[0];
    assert.ok(destinations(footer, url(home)).includes(url(file)), `${home}: footer points to ${file}`);
    assert.doesNotMatch(footer, /<details\b|uodo\.gov\.pl/i, `${home}: the privacy notice is on its own page`);
    const anchors = html.match(/<a\b[^>]*>/g);
    for (const className of ['brand', 'policy-home']) {
      const link = anchors.find(tag => tag.includes(`class="${className}"`)) || '';
      assert.deepEqual(destinations(link, url(file)), [url(home)], `${file}: ${className} links back to its home page`);
    }
    const other = PRIVACY[language === 'pl' ? 'en' : 'pl'];
    const languageLink = anchors.find(tag => tag.includes('data-language-link')) || '';
    assert.deepEqual(destinations(languageLink, url(file)), [url(other)], `${file}: link to the other language`);
    const metadata = html.match(/<link\b[^>]+>/g) || [];
    assert.ok(metadata.some(tag => tag.includes('rel="canonical"') && tag.includes(`href="${url(file)}"`)));
    for (const [lang, dest] of Object.entries({ ...PRIVACY, 'x-default': PRIVACY.pl })) {
      assert.ok(metadata.some(tag => tag.includes('rel="alternate"') && tag.includes(`hreflang="${lang}"`) && tag.includes(`href="${url(dest)}"`)));
    }
    assert.doesNotMatch(html, /<iframe\b|id="reminder-form"/, file);
    assert.match(html, /<body class="policy-page">/);
    assert.match(html, /<button\b[^>]*data-theme-toggle\b/);
    const script = new URL(/<script src="([^"]+)"/.exec(html)[1], url(file));
    script.search = '';
    assert.equal(script.href, new URL('site.js', content.shared.siteUrl).href);
    const rights = /<section id="prawa">[\s\S]*?<ul>([\s\S]+?)<\/ul>/.exec(html)[1];
    assert.equal([...rights.matchAll(/<li>/g)].length, content[language].privacyRightsList.length);
    assert.match(rights, language === 'pl' ? /skarg/i : /complain/i, `${file}: right to complain`);
  }
});

test('a privacy page restores and toggles the theme without starting the home page controls', () => {
  const rootElement = { lang: 'en', dataset: {}, classList: { add() {} } };
  const storage = new Map([['4lapy5-theme', 'dark']]);
  const button = { dataset: {}, hidden: true, setAttribute() {}, addEventListener(event, callback) { this[event] = callback; } };
  const document = {
    readyState: 'complete',
    documentElement: rootElement,
    body: { classList: { contains: name => name === 'policy-page' } },
    querySelector: selector => selector === '[data-theme-toggle]' ? button : null,
    querySelectorAll: () => []
  };
  const window = {
    location: { search: '' }, addEventListener() {},
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) }
  };
  vm.runInNewContext(disk('site.js'), { document, window, CSS: { supports: () => true }, URLSearchParams });
  assert.equal(rootElement.dataset.theme, 'dark');
  assert.equal(button.hidden, false);
  button.click();
  assert.equal(rootElement.dataset.theme, 'light');
  assert.equal(storage.get('4lapy5-theme'), 'light');
});

test('both languages define the same texts', () => {
  const shape = value => Array.isArray(value) ? value.map(shape)
    : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, shape(value[key])]))
      : typeof value;
  const neutral = copy => ({ ...copy, rangeLowercase: true });
  assert.deepEqual(shape(neutral(content.en)), shape(neutral(content.pl)));
  for (const language of Object.keys(LANGUAGES)) {
    assert.equal(content[language].weekdays.length, 7);
    assert.equal(content[language].daysFull.length, 7);
    assert.equal(content[language].services.length, 5);
  }
});

test('ids are unique and every in-page reference resolves', () => {
  for (const [file, html] of Object.entries(pages)) {
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(ids.filter((id, index) => ids.indexOf(id) !== index), [], `${file}: duplicate ids`);
    const fragments = [...html.matchAll(/href="#([^"]+)"/g)].map(match => match[1]);
    const references = [...html.matchAll(/(?:aria-labelledby|aria-describedby|aria-controls|for)="([^"]+)"/g)].flatMap(match => match[1].split(/\s+/));
    for (const id of [...fragments, ...references]) assert.ok(ids.includes(id), `${file}: missing #${id}`);
    for (const image of html.match(/<img\b[^>]*>/g) || []) {
      assert.match(image, /\salt="[^"]+"/);
      assert.match(image, /\swidth="\d+"/);
      assert.match(image, /\sheight="\d+"/);
    }
    for (const link of html.match(/<a\b[^>]*target="_blank"[^>]*>/g) || []) assert.match(link, /rel="noopener noreferrer"/);
    assert.equal((html.match(/<h1\b/g) || []).length, 1, `${file}: exactly one h1`);
  }
});

test('every local file a page or the stylesheet points to exists, and nothing in assets is orphaned', () => {
  const referenced = new Set();
  for (const [file, html] of Object.entries(pages)) {
    const base = path.posix.dirname(file);
    const urls = [...html.matchAll(/\s(?:src|href|srcset)="([^"#]+)"/g)].map(match => match[1])
      .filter(url => !/^(?:[a-z]+:|\/\/)/i.test(url) && !url.endsWith('/'));
    for (const url of urls) {
      const target = path.posix.normalize(path.posix.join(base, url.split('?')[0]));
      assert.ok(fs.existsSync(path.join(root, target)), `${file}: ${url} does not exist`);
      referenced.add(target);
    }
  }
  for (const match of css.matchAll(/url\(([^)]*)\)/g)) {
    const target = match[1].replace(/['"]/g, '').split('?')[0];
    if (target === '' || target.startsWith('data:')) continue; // feature tests and the inline pen tick
    assert.ok(fs.existsSync(path.join(root, target)), `styles.css: ${target} does not exist`);
    referenced.add(target);
  }
  const walk = directory => fs.readdirSync(path.join(root, directory), { withFileTypes: true })
    .flatMap(entry => entry.isDirectory() ? walk(`${directory}/${entry.name}`) : [`${directory}/${entry.name}`]);
  // The link-preview card is referenced by its absolute public URL in og:image.
  for (const file of Object.values(LANGUAGES)) {
    const html = pages[file];
    assert.ok(html.includes(`content="${content.shared.siteUrl}assets/og-card.png"`));
    referenced.add('assets/og-card.png');
  }
  const orphaned = walk('assets').filter(file => !referenced.has(file) && !/-OFL\.txt$/.test(file));
  assert.deepEqual(orphaned, []);
});

test('the page shows the opening hours that the status logic uses', () => {
  const clock = minutes => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  for (const [language, file] of Object.entries(LANGUAGES)) {
    const html = pages[file];
    // The header that stays in view on wide screens carries the phone number.
    const header = /<header class="site-header">[\s\S]*?<\/header>/.exec(html)[0];
    assert.ok(header.includes(`class="header-call" href="${content.shared.phoneHref}"`), `${file}: phone link in the header`);
    for (const group of hourGroups()) {
      const value = group.hours ? `${clock(group.hours[0])}–${clock(group.hours[1])}` : content[language].closedWord;
      assert.ok(html.includes(`data-hours-days="${group.days.join(' ')}"`), `${file}: row for days ${group.days}`);
      assert.ok(html.includes(`<dd>${value}</dd>`), `${file}: ${value}`);
    }
    const data = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
    const open = data.openingHoursSpecification.flatMap(spec => spec.dayOfWeek.map(day => `${day} ${spec.opens}-${spec.closes}`));
    const expected = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
      .flatMap((day, index) => site.HOURS[index] ? [`${day} ${clock(site.HOURS[index][0])}-${clock(site.HOURS[index][1])}`] : []);
    assert.deepEqual(open.sort(), expected.sort());
    assert.equal((html.match(/data-week-day="/g) || []).length, 7);
    // The hover label of every day bar repeats that day's hours.
    const tips = Object.fromEntries([...html.matchAll(/data-week-day="(\d)" data-tip="([^"]+)" data-tip-holiday="([^"]+)"/g)]
      .map(match => [match[1], { tip: match[2], holiday: match[3] }]));
    assert.equal(Object.keys(tips).length, 7);
    site.HOURS.forEach((hours, day) => {
      const name = content[language].daysFull[(day + 6) % 7];
      const value = hours ? `${clock(hours[0])}–${clock(hours[1])}` : content[language].closedWord;
      assert.equal(tips[day].tip, `${name}&#10;${value}`, `${file}: label for day ${day}`);
      assert.equal(tips[day].holiday, `${name}&#10;${content[language].holidayTip}`);
    });
  }
});

test('the stamp is a neutral graphic and the date boxes match the placeholder', () => {
  for (const [language, file] of Object.entries(LANGUAGES)) {
    const html = pages[file];
    const stamp = /<svg class="stamp"[\s\S]*?<\/svg>/.exec(html);
    assert.ok(stamp, `${file}: one stamp`);
    assert.equal((html.match(/<svg class="stamp"/g) || []).length, 1);
    // The stamp names the practice and the village only; never a person.
    assert.equal(stamp[0].includes(content.shared.vetName), false);
    assert.equal(stamp[0].includes(content.shared.vetName.split(' ').pop()), false);
    assert.match(stamp[0], /aria-hidden="true"/);
    const boxes = [...html.matchAll(/<b data-placeholder="(.)">/g)].map(match => match[1]).join('');
    assert.equal(boxes, content[language].combPlaceholder);
    assert.equal(boxes.length, 8);
    assert.equal((html.match(/aria-hidden="true">0\d · <\/span>/g) || []).length, 7, `${file}: seven numbered rubrics`);
  }
});

test('the date field can be typed and has its own calendar sheet', () => {
  for (const [language, file] of Object.entries(LANGUAGES)) {
    const html = pages[file];
    const field = /<input id="vacc-date"[^>]*>/.exec(html)[0];
    // Plain text with a numeric keypad: no browser date popup to clash with the page.
    assert.match(field, /type="text"/);
    assert.match(field, /inputmode="numeric"/);
    assert.match(field, new RegExp(`placeholder="${content[language].datePlaceholder}"`));
    assert.equal(html.includes('type="date"'), false);
    const opener = /<button class="date-button"[^>]*>/.exec(html)[0];
    for (const attribute of ['type="button"', 'aria-haspopup="dialog"', 'aria-expanded="false"', 'aria-controls="calendar"']) {
      assert.ok(opener.includes(attribute), `${file}: calendar button has ${attribute}`);
    }
    assert.match(html, /<div class="calendar" id="calendar" role="dialog"[^>]*hidden>/);
    assert.deepEqual([...html.matchAll(/data-calendar-step="(-?\d+)"/g)].map(match => Number(match[1])), [-12, -1, 1, 12]);
    const headers = [...html.matchAll(/<th scope="col" abbr="([^"]+)">([^<]+)<\/th>/g)].map(match => [match[1], match[2]]);
    assert.deepEqual(headers, content[language].daysFull.map((day, index) => [day, content[language].weekdays[index]]));
  }
});

test('the boxes of the entry can be written in through a field of their own, outside the tab order', () => {
  for (const file of Object.values(LANGUAGES)) {
    const html = pages[file];
    const boxes = /<input class="comb-input"[^>]*>/.exec(html);
    assert.ok(boxes, `${file}: the boxes have a field`);
    for (const attribute of ['type="text"', 'inputmode="numeric"', 'autocomplete="off"', 'tabindex="-1"', 'aria-labelledby="vacc-date-label"', 'data-comb-input']) {
      assert.ok(boxes[0].includes(attribute), `${file}: the field over the boxes has ${attribute}`);
    }
    // It lies right after the boxes it covers and borrows the visible label of the date field.
    assert.match(html, /<div class="comb-field">\s*<p class="comb" data-comb aria-hidden="true">[\s\S]*?<\/p>\s*<input class="comb-input"/);
    assert.match(html, /<label for="vacc-date" id="vacc-date-label">/);
    // The form keeps the one date field that the keyboard reaches.
    assert.equal(/<form id="reminder-form"[\s\S]*?<\/form>/.exec(html)[0].includes('comb-input'), false);
  }
});

test('the Google map waits for consent: the pages ship a local picture and an unticked box', () => {
  const mapUrl = new URL(content.shared.mapEmbedUrl);
  assert.equal(mapUrl.origin + mapUrl.pathname, 'https://www.google.com/maps');
  assert.equal(mapUrl.searchParams.get('cid'), '9548477553031628430', 'the map opens the clinic listing');
  assert.equal(mapUrl.searchParams.get('output'), 'embed');
  for (const file of Object.values(LANGUAGES)) {
    const html = pages[file];
    assert.doesNotMatch(html, /<iframe\b/i, `${file}: no frame exists before consent`);
    const box = /<input[^>]*data-map-consent[^>]*>/.exec(html)[0];
    assert.ok(box.includes('type="checkbox"') && !/\schecked\b/.test(box), `${file}: the consent box starts unticked`);
    assert.ok(box.includes(`data-map-src="${content.shared.mapEmbedUrl.replace(/&/g, '&amp;')}"`), `${file}: the box carries the frame address`);
    assert.match(html, /<div class="map-embed" data-map-embed hidden><\/div>/, `${file}: the frame holder is empty and hidden`);
    assert.match(html, /id="map-consent-note"[^>]*>\s*<span class="map-note-idle">[^<]*Google[^<]*IP[^<]*<\/span>\s*<span data-map-note><\/span>/, `${file}: the privacy note names Google and the IP address before the status changes`);
    // Apart from that attribute, Google Maps appears only in links the visitor chooses to follow.
    const rest = html.replace(box, '').replace(/<a\b[^>]*>/g, '').replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
    assert.doesNotMatch(rest, /google\.[a-z.]+\/maps/, `${file}: nothing else points at Google Maps`);
  }
});

test('the static reminder preview matches what the script renders first', () => {
  const now = new Date('2026-01-01T00:00:00Z');
  for (const language of Object.keys(LANGUAGES)) {
    const preview = site.reminderPreview({ name: '', date: '', days: '7' }, now, language);
    assert.equal(content[language].previewTitle, preview.title);
    assert.equal(content[language].previewDate, preview.date);
    assert.equal(content[language].previewNote, preview.note);
  }
});

test('the stylesheet keeps text legible and avoids syntax that breaks older browsers', () => {
  const sizes = [...css.matchAll(/font-size:\s*(?:clamp\()?(\d*\.?\d+)rem/g)].map(match => Number(match[1]));
  assert.ok(sizes.length > 20);
  assert.ok(Math.min(...sizes) >= 0.8125, `smallest font-size is ${Math.min(...sizes)}rem; the floor is 13px`);
  // light-dark() only inside the @supports block: older browsers keep the plain light tokens.
  const supports = /@supports \(color: light-dark\(#000, #fff\)\) \{([\s\S]*?)\n\}/.exec(css);
  assert.ok(supports, 'the light-dark() tokens are wrapped in @supports');
  assert.equal(css.replace(supports[0], '').includes('light-dark('), false);
});
