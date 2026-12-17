/** Frequency controls and editing of source-derived human regimens. */
import { formatNumber as n } from './engine.js';
import { ADULT_AUGMENTIN_ROUNDED_SHORTCUT as roundingRule } from './rounded-volume-shortcuts.js';

const number = value => value === '' || value === null || value === undefined
  ? null : Number(String(value).trim().replace(',', '.'));
const same = (a, b) => Number.isFinite(a) && Number.isFinite(b)
  && Math.abs(a - b) <= Number.EPSILON * 32 * Math.max(1, Math.abs(a), Math.abs(b));
const esc = value => String(value ?? '').replace(/[&<>"']/g,
  char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export const editableHumanSource = source => !!source && source.doseMode !== 'instruction' && source.lockSourceValues !== true;

const manualFrequencies = [1, 2, 3, 4, 5, 6, 8, 12];
const clock = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l3.5 2"/></svg>';
const frequencyLabel = `${clock}<span>Częstotliwość <small>na dobę</small></span>`;

export function fixedValueMarkup(label, value, id = '') {
  return `<div class="source-fact"><span class="row-title">${label}</span>
    <span class="fixed-value"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/></svg>
    <strong${id ? ` id="${id}"` : ''}>${esc(value)}</strong><small>Ze schematu</small></span></div>`;
}

/** Manual overrides stay in the select. Shortcuts for a chosen regimen only
 * show its own frequencies, including the maximum for as-needed use. */
export function frequencyFieldMarkup({ source = null, editable = false, frequency = '' } = {}) {
  if (source && !editable && !source.frequencyOptions) {
    return source.frequency ? fixedValueMarkup(frequencyLabel, `${n(source.frequency)} × na dobę`, 'source-frequency-value') : '';
  }
  const choices = source ? (source.frequencyOptions ?? [source.frequency]).filter(Number.isSafeInteger) : manualFrequencies;
  if (!choices.length) return '';
  const options = editable ? [...new Set([...manualFrequencies, ...choices])].sort((a,b) => a-b) : choices;
  const prefix = source?.asNeeded ? 'Do ' : '';
  const label = source?.asNeeded ? `${clock}<span>Maks. liczba podań na dobę</span>` : frequencyLabel;
  const heading = source ? 'Częstotliwość ze schematu' : 'Szybki wybór częstotliwości';
  const selected = value => String(value) === String(frequency);
  const select = `<div class="field"><label for="frequency">${label}</label>
    <select id="frequency" data-field="frequency"><option value="">Wybierz</option>${options.map(value =>
      `<option value="${value}"${selected(value) ? ' selected' : ''}>${prefix}${value} × na dobę</option>`).join('')}</select></div>`;
  const buttons = choices.slice(0, 3).map(value =>
    `<button type="button" class="frequency-choice" data-action="frequency" data-value="${value}" aria-pressed="${selected(value)}" aria-label="${prefix}${value} × na dobę">
      ${clock}<strong>${prefix}${value}×</strong><span>na dobę</span><span class="frequency-check" aria-hidden="true">✓</span>
    </button>`).join('');
  return `${select}<div class="frequency-shortcuts" role="group" aria-labelledby="frequency-heading">
    <div id="frequency-heading">${heading}</div><div class="frequency-choices">${buttons}</div>
  </div>`;
}

/** Fixed choices are filled only on selection/restore. Ranges stay unchosen. */
export function sourceInitialValues(source) {
  if (!editableHumanSource(source)) return null;
  return { dose:source.dose == null ? '' : String(source.dose),
    frequency:source.frequency == null ? '' : String(source.frequency) };
}

/** A current, exact rule assessment is distinct from a general numeric edit.
 * The caller re-assesses patient/device/limit eligibility before passing it in;
 * this guard also prevents a stale dose/frequency or another source from
 * inheriting its neutral provenance and source administration instructions.
 */
function isRuleRounding(source, dose, frequency, assessment) {
  return assessment?.state === 'rule' && assessment.ruleId === roundingRule.id
    && assessment.revision === roundingRule.policyRevision && !assessment.errors?.length
    && source.id === roundingRule.sourceId && source.doseMode === 'fixed'
    && source.dose === roundingRule.referenceMg && !source.doseRange && source.frequency === 2
    && source.formIds?.length === 1 && source.formIds[0] === roundingRule.formId
    && source.patientTypes?.length === 1 && source.patientTypes[0] === 'adult'
    && source.roundingConstraintKind === 'source-target'
    && source.maxSingleMg === 875 && source.maxDailyMg === 1750
    && same(assessment.referenceSingleMg, roundingRule.referenceMg)
    && same(assessment.singleMg, roundingRule.amoxicillinMg)
    && same(assessment.dailyMg, roundingRule.amoxicillinMg * 2)
    && same(assessment.ml, roundingRule.ml)
    && same(frequency, source.frequency)
    && (same(dose, source.dose) || same(dose, assessment.singleMg));
}

/** Selection within an allowed range is not an override. Empty fixed values
 * are an unfinished edit, not permission to silently refill the source dose. */
export function sourceEditState(source, input = {}, roundingAssessment = null) {
  if (!editableHumanSource(source)) return { modified:false, doseChanged:false, frequencyChanged:false, rounded:false };
  const dose = number(input.dose), frequency = number(input.frequency);
  const doseChanged = source.dose != null ? !same(dose, source.dose)
    : dose !== null && (!Number.isFinite(dose) || dose < source.doseRange.min || dose > source.doseRange.max);
  const frequencyChanged = source.frequency != null ? !same(frequency, source.frequency)
    : frequency !== null && !source.frequencyOptions?.includes(frequency);
  const rounded = !frequencyChanged && isRuleRounding(source, dose, frequency, roundingAssessment);
  return { modified:!rounded && (doseChanged || frequencyChanged), doseChanged, frequencyChanged, rounded };
}

export function sourceEditMarkup(source, input, unit, roundingAssessment = null) {
  if (!editableHumanSource(source)) return '';
  const { modified, rounded } = sourceEditState(source, input, roundingAssessment);
  const dose = source.dose != null ? n(source.dose, 6)
    : `${n(source.doseRange.min, 6)}–${n(source.doseRange.max, 6)}`;
  const frequency = source.frequency != null ? n(source.frequency)
    : source.frequencyOptions.map(value => n(value)).join(' / ');
  if (rounded) return `<div class="source-edit-status rounded" role="status"><strong>Zaokrąglono według reguły</strong><span>Źródło: ${dose} ${esc(unit)} · ${frequency} × na dobę.</span><span>Na podanie: ${n(roundingAssessment.referenceSingleMg)} → ${n(roundingAssessment.singleMg)} mg · ${n(roundingRule.referenceMl,6)} → ${n(roundingAssessment.ml)} ml.</span></div><button type="button" class="text-button" data-action="restore-source-values">Przywróć wartości ze źródła</button><p class="small-help">Zachowano częstotliwość i zalecenia podania ze źródła. Pozostałe warunki i limity nadal obowiązują.</p>`;
  return `<div class="source-edit-status ${modified ? 'modified' : ''}" role="status"><strong>${modified ? 'Zmodyfikowany przez użytkownika' : 'Wartości ze źródła · można nadpisać'}</strong><span>Źródło: ${dose} ${esc(unit)} · ${frequency} × na dobę.</span></div><button type="button" class="text-button" data-action="restore-source-values">Przywróć wartości ze źródła</button><p class="small-help">${modified ? 'Zachowano kontrolę granic i warunków źródła. Sprawdź dodatkowe zalecenia przed kopiowaniem — opis podania ze źródła nie jest dołączany automatycznie do zmienionego schematu.' : 'Zmień dawkę lub częstotliwość w polach powyżej. Limity i ostrzeżenia pozostają aktywne.'}</p>`;
}
