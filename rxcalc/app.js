import { calculate, formatNumber as n } from './engine.js';
import { DRUGS, CATEGORIES, CATALOGUE_META } from './catalogue.js';
import { availableDrugs } from './catalogue-selection.js';
import { REGIMENS } from './regimens.js';
import { availableRegimens, resolveRegimen } from './regimen-engine.js';
import { patientFieldsFor } from './workflow.js';
import { applySourceComparisonPresentation, resultErrorMessages } from './source-result.js';
import { humanAgeYearsFor, humanContextFor, roundingStepFor, doseLimitsFor, calculationInputFor } from './calculation-state.js';
import { HUMAN_REGIMENS } from './human-regimens.js';
import { LIQUID_STARTER_REGIMENS, liquidStarterMarkup } from './liquid-starters.js';
import { supportsLiquidChoices, supportsLiquidDoseView, defaultLiquidDoseView, liquidDoseChoices, liquidDoseChoicesMarkup } from './liquid-doses.js';
const HUMAN_SOURCE_OPTIONS = [...HUMAN_REGIMENS, ...LIQUID_STARTER_REGIMENS];
import { availableHumanRegimens, resolveHumanRegimen } from './human-regimen-engine.js';
import { catalogueProducts, searchProducts, highlightSegments, searchMatchDetails } from './product-search.js';
import { dosingDuration, humanDosingText, instructionDosingText, prescriptionPrefix, prescriptionHeader, prescriptionText } from './dental-output.js';
import { createSelectMenus } from './select-menu.js';
import { tabletDoseChoices } from './tablet-doses.js';
import { createPatientPickers } from './patient-picker.js';
import { createViewportLayout } from './viewport-layout.js';
import { createCatalogueMotion } from './catalogue-motion.js';
import { ingredientDailyDose, supportsDailyDose } from './daily-dose.js';
import { dailyDoseMarkup, dailyDoseMotionContext, renderDailyDoseNote, dailyDosePresentationModel, clinicalStatusMarkup } from './dose-safety-view.js';
import { assessDoseRounding, hasScopedRoundingEvidence, applyRoundingPresentation, roundingValidationSource, resolveRoundingRegimen, createRoundingReview, roundingAuditText } from './rounding-assessment.js';
import { roundingReviewMarkup } from './rounding-review-view.js';
import { resolveDurationGuidance, durationResultWarning, durationDayChoices } from './duration-guidance.js';
import { durationGuidanceMarkup, renderDurationGuidance } from './duration-view.js';
import { editableHumanSource, sourceInitialValues, sourceEditState, sourceEditMarkup, frequencyFieldMarkup, fixedValueMarkup } from './regimen-edit.js';
import { normalizeDecimalPlaces, normalizeRoundingMode, supportsDecimalRounding } from './decimal-rounding.js';
import { createPrescriptionCart, savePrescriptionItem, removePrescriptionItem, assessPrescriptionCart, prescriptionCartText, preparePrescriptionEdit, completePrescriptionCartAge } from './prescription-cart.js';
import { revalidatePrescriptionAge } from './cart-age-validation.js';
import { decimalRoundingMarkup, prescriptionCartMarkup } from './prescription-tools-view.js';
import { playCartFeedback, cancelCartFeedback } from './cart-feedback.js';
import { copyText, selectCopyText } from './clipboard.js';
import { FENTANYL_SINGLE_DOSE_SOURCES } from './cardio-fentanyl.js';
import { availableSingleDoseSources, resolveSingleDose, buildSingleDoseText, formatSingleDoseNumber } from './single-dose.js';
import { singleDoseRegimenMarkup, singleDoseResultMarkup, updateSingleDoseView } from './single-dose-view.js';
import { apixabanReductionCriteria } from './cardio-anticoagulant-regimens.js';
import { RENAL_STATE_DEFAULTS, isCrClIgnored, renalAssessmentForState, renalCreatinineUnitChange } from './renal-state.js';
import { renalPanelMarkup, updateRenalPanel } from './renal-view.js';
import { sourceConfirmationsAfterEdit } from './source-confirmations.js';

const $ = (q, root = document) => root.querySelector(q);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => v === '' || v === null || v === undefined ? null : Number(String(v).trim().replace(',', '.'));
const normalize = v => String(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').toLowerCase();
const readPreference = (key, fallback) => { try { return JSON.parse(localStorage.getItem(`rxcalc.${key}`)) ?? fallback; } catch { return fallback; } };
const savePreference = (key, value) => { try { localStorage.setItem(`rxcalc.${key}`, JSON.stringify(value)); } catch {} };
const paths = {
  calc: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8 7h8M8 11h1m3 0h1m3 0h.01M8 15h1m3 0h1m3 0h.01M8 18h1m3 0h1m3 0h.01"/>',
  star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 5h4M11 18h2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>',
  newPatient: '<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2m3-14v6m-3-3h6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7.5 3v4m9-4v4M3 10h18M8 14h1m3 0h1m3 0h.1M8 17h1m3 0h1"/>',
  clock: '<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 2"/>',
  syringe: '<path d="m3 21 4-4m-2-2 4 4 10-10-4-4L5 15Zm8-12 8 8m-4-4 4-4m-2-2 4 4M9 11l2 2"/>',
  arrow: '<path d="M5 12h14m-5-5 5 5-5 5"/>',
  down: '<path d="m7 10 5 5 5-5"/>',
  tooth: '<path d="M12 5c-2-2-7-3-8 1-1 3 1 6 2 9s1 6 3 5c1-1 1-6 3-6s2 5 3 6c2 1 2-2 3-5s3-6 2-9c-1-4-6-3-8-1Z"/><path d="M9 4c1 2 3 3 5 3"/>',
  paw: '<ellipse cx="8.5" cy="5" rx="2" ry="2.5" transform="rotate(-12 8.5 5)"/><ellipse cx="15.5" cy="5" rx="2" ry="2.5" transform="rotate(12 15.5 5)"/><ellipse cx="3.8" cy="10" rx="2" ry="2.3" transform="rotate(-25 3.8 10)"/><ellipse cx="20.2" cy="10" rx="2" ry="2.3" transform="rotate(25 20.2 10)"/><path d="M12 11c-1.8 0-2.7 1.9-4 3.4-1.3 1.5-3.4 2.7-2.7 4.7.6 1.9 2.9 1.9 4.5 1.3 1.4-.5 3-.5 4.4 0 1.6.6 3.9.6 4.5-1.3.7-2-1.4-3.2-2.7-4.7-1.3-1.5-2.2-3.4-4-3.4Z"/>',
  heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0l-1 1-1-1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/><path d="M4 12h4l2-4 3 8 2-4h5"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  reset: '<path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/>',
  moon: '<path d="M20.5 13A8.5 8.5 0 0 1 11 3.5 8.5 8.5 0 1 0 20.5 13Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  pill: '<path d="m9 5-4 4a6 6 0 0 0 8.5 8.5l4-4A6 6 0 0 0 9 5Z"/><path d="m8 8 8 8"/>',
  drop: '<path d="M12 3s-7 8-7 12a7 7 0 0 0 14 0c0-4-7-12-7-12Z"/><path d="M9 15a3 3 0 0 0 3 3"/>',
  bottle: '<path d="M9 3h6v4l3 4v9H6v-9l3-4ZM9 7h6M6 13h12M9 1h6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',
  alert: '<path d="m12 3 10 18H2Z"/><path d="M12 9v5m0 3h.01"/>',
  box: '<path d="m12 3 9 5v9l-9 5-9-5V8Zm0 10 9-5M12 13 3 8m9 5v9M8 5l9 5"/>',
  cart: '<path d="m8 9 4-6 4 6M3 9h18l-2 11H5L3 9ZM9 13v3m6-3v3"/>',
  copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V3H4v13h4"/>',
  external: '<path d="M14 3h7v7m0-7L10 14M10 3H3v18h18v-7"/>',
  book: '<path d="M12 5c-3-2-6-2-10-1v15c4-1 7-1 10 1 3-2 6-2 10-1V4c-4-1-7-1-10 1Zm0 0v15"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="var(--surface)"/><circle cx="16" cy="17" r="3" fill="var(--surface)"/>',
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.pill}</svg>`;
const selectMenus = createSelectMenus({ icon });
const viewportLayout = createViewportLayout();
const catalogueMotion = createCatalogueMotion();
const forms = { tablet: ['Tabletki', 'tabl.'], capsule: ['Kapsułki', 'kaps.'], suspension: ['Zawiesina doustna', 'ml'], oralPaste: ['Pasta doustna', 'g'], oralGel: ['Żel doustny', 'g'], oralPowder: ['Granulat / proszek doustny', 'g'], spray: ['Aerozol', 'rozp.'], gel: ['Żel / maść', 'g'], drops: ['Krople', 'kropli'], solution: ['Roztwór', 'ml'], injection: ['Iniekcja · pojemniki jednorazowe', 'ml'] };
const SPECIALTIES = [{id:'dental',label:'Stomatologia',icon:'tooth'},{id:'cardio',label:'Kardiologia',icon:'heart'},{id:'veterinary',label:'Weterynaria',icon:'paw'}];
const ANIMALS = [{id:'dog',label:'Pies',weight:'np. 12'},{id:'cat',label:'Kot',weight:'np. 4'},{id:'horse',label:'Koń',weight:'np. 550'},{id:'hamster',label:'Chomik',weight:'np. 0,08'},{id:'rat',label:'Szczur',weight:'np. 0,3'}];
const VET_SOURCE = 'https://medicines.health.europa.eu/veterinary/en/search-medicines';
let specialty = readPreference('specialty', 'dental');
if (!['dental', 'cardio', 'veterinary'].includes(specialty)) specialty = 'dental';
let favoriteIds = readPreference('favorites', []);
if (!Array.isArray(favoriteIds)) favoriteIds = [];
favoriteIds = favoriteIds.filter(id => DRUGS.some(d => d.id === id));
const state = {
  specialty, category: 'all', routeFilter: 'all', search: '', drugId: '', formId: '', packageId: '',
  patientType: 'adult', age: '', weight: '', species: '', vetAgeUnit: 'years', vetRoute: '', foodChainStatus: 'unknown',
  humanAgeUnit: 'years', renalStatus: 'unknown', humanCrCl: '', humanSerumCreatinine: '', instructionPacks: '', sourceConfirmations: [],
  ...RENAL_STATE_DEFAULTS,
  doseMode: 'fixed', dose: '', doseMicrograms: '', frequency: '', days: '', roundingStep: '', manualMax: '', regimenId: '',
  roundingMode: 'auto', roundDoses: false, roundingPlaces: '1',
  extraInstructions: '', confirmed: false, rxMode: 'full', custom: false,
  customName: '', customForm: 'tablet', customStrength: '', customConcentration: '', customVolume: '5', customPack: '', customFractions: '1', customDrops: '', customContainers: '1',
  demo: false,
};
// Presentation state stays in memory, separate from patient values and preferences.
const ui = {
  productChosen: false, formChosen: false, productExpanded: true,
  filtersOpen: false, showAll: false, manualRegimen: false, regimenExpanded: false,
  sourceDetailsOpen: false, advancedOpen: false, liquidDoseView: null,
};
const catalogueExpanded = () => ui.showAll && !state.custom && (!ui.productChosen || ui.productExpanded);
const productReady = () => ui.productChosen && ui.formChosen && (!isVeterinary() || !!state.species);
function resetProductView() {
  Object.assign(ui, { productChosen:false, formChosen:false, productExpanded:true, filtersOpen:false,
    showAll:false, manualRegimen:false, regimenExpanded:false, sourceDetailsOpen:false,
    advancedOpen:false, liquidDoseView:null });
  state.confirmed = false;
  latest = null; latestText = ''; latestTexts = { full:'', ds:'' };
}
let theme = window.RxCalcTheme?.current || readPreference('theme', 'light');
document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
let latest = null, latestText = '', deferredInstall = null, swRegistration = null, toastTimer = null;
let latestTexts = { full:'', ds:'' };
// Patient calculations and the basket live only in this tab's memory.
let prescriptionCart = createPrescriptionCart(), editingCartId = null, cartMode = 'full', cartFeedback = '';
let offlineReady = false, requestedUpdate = false;
let roundingReview = null; // Ephemeral, revoked on every committed edit/reset.
const field = (id, label, value, placeholder, unit = '', extra = '') => `<div class="field"><label for="${id}">${label}</label><div class="input-unit"><input id="${id}" data-field="${id}" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" value="${esc(value)}" placeholder="${esc(placeholder)}" ${extra}>${unit ? `<span>${unit}</span>` : ''}</div></div>`;
const isVeterinary = () => state.specialty === 'veterinary';
const patientPickers = createPatientPickers({ icon, beforeOpen:() => selectMenus.close(), getContext:id => id === 'dose' ? ({
  title:doseLabel(), unit:doseUnit(), doseMode:state.doseMode,
  form:getForm()?.form, allowedFractions:getForm()?.allowedFractions,
  range:getSourceRegimen()?.doseRange || null,
}) : ({
  veterinary:isVeterinary(), species:state.species, patientType:state.patientType,
  ageUnit:isVeterinary() ? state.vetAgeUnit : state.humanAgeUnit,
}) });
const getAnimal = () => ANIMALS.find(a => a.id === state.species);
const getSpeciesCatalogue = () => availableDrugs(DRUGS, state.specialty, state.species);
const getCatalogue = () => availableDrugs(DRUGS, state.specialty, state.species, state.routeFilter);
const ROUTES = { oral: 'Doustnie', iv: 'Dożylnie', im: 'Domięśniowo', sc: 'Podskórnie', topical: 'Miejscowo' };
const getDrug = () => getSpeciesCatalogue().find(d => d.id === state.drugId);
const visibleFavorites = () => getSpeciesCatalogue().filter(d => favoriteIds.includes(d.id));
const getForm = () => {
  if (state.custom) return {
    id: 'custom', label: state.customName || 'Preparat własny', form: state.customForm === 'capsule' ? 'tablet' : state.customForm,
    unitLabel: forms[state.customForm][1], strengthMg: num(state.customStrength),
    concentrationMg: num(state.customConcentration), concentrationMl: num(state.customConcentration) === null ? null : num(state.customVolume),
    packOptions: [{ id: 'custom', label: state.customForm === 'injection' ? `${state.customContainers || '—'} amp. × ${state.customPack || '—'} ml` : `${state.customPack || '—'} ${forms[state.customForm][1]}`, quantity: state.customForm === 'injection' ? (num(state.customPack) === null || num(state.customContainers) === null ? null : num(state.customPack) * num(state.customContainers)) : num(state.customPack) }],
    singleUseUnitSize: state.customForm === 'injection' ? num(state.customPack) : null,
    allowedFractions: state.customForm === 'capsule' ? [1] : state.customFractions.split(',').map(Number), dropsPerMl: num(state.customDrops),
    sourceUrl: isVeterinary() ? VET_SOURCE : '', sourceLabel: 'Wyszukaj produkt w bazie weterynaryjnej UPD',
    notes: [isVeterinary() ? 'Preparat i schemat wprowadza lekarz weterynarii. Potwierdź zastosowanie dla wybranego gatunku, stężenie gotowej postaci, drogę podania, podzielność i opakowanie w odpowiednim źródle weterynaryjnym. Dla preparatu przygotowanego ręcznie podaj stężenie i objętość po przygotowaniu.' : 'Dane preparatu wprowadzone ręcznie. Potwierdź moc, jednostki, podzielność, wielkość opakowania i schemat w aktualnej ChPL.'],
    routeLabel: isVeterinary() ? state.vetRoute.trim() : '',
  };
  const d = getDrug();
  return d?.forms.find(f => f.id === state.formId);
};
function chooseDrug(id) {
  const d = getCatalogue().find(drug => drug.id === id);
  if (!d) return false;
  editingCartId = null; cartFeedback = '';
  state.custom = false; state.drugId = id;
  state.vetRoute = ''; state.formId = d.forms[0].id;
  resetRegimen(); selectForm(state.formId);
  Object.assign(ui, { productChosen:true, formChosen:state.specialty === 'dental' ? catalogueProducts([d]).length === 1 : d.forms.length === 1, productExpanded:false,
    manualRegimen:false, regimenExpanded:false, sourceDetailsOpen:false, advancedOpen:false });
  return true;
}
function resetRegimen() {
  roundingReview = null;
  if (state.demo) Object.assign(state, { age: '', weight: '' });
  Object.assign(state, { dose: '', doseMicrograms: '', frequency: '', days: '', manualMax: '', extraInstructions: '', instructionPacks: '', sourceConfirmations: [], confirmed: false, demo: false, regimenId: '', roundingMode:'auto', roundDoses:false, roundingStep:'' });
  ui.manualRegimen = false; ui.regimenExpanded = false; ui.sourceDetailsOpen = false;
  ui.liquidDoseView = null;
}
const isSingleDose = form => form?.calculationMode === 'single-dose';
const getSourceRegimen = () => (isVeterinary() ? REGIMENS : isSingleDose(getForm()) ? FENTANYL_SINGLE_DOSE_SOURCES : HUMAN_SOURCE_OPTIONS).find(r => r.id === state.regimenId);
function currentRoundingStep() {
  const form=getForm(),source=getSourceRegimen();
  return roundingStepFor(state,form,source);
}
const isReference = f => !!(f?.referenceOnly || f?.calculationBlocked);
const isInstruction = f => !isVeterinary() && (f?.calculationMode === 'instruction' || getSourceRegimen()?.doseMode === 'instruction');
const currentPackage = f => f.packOptions.find(p => p.id === state.packageId) || f.packOptions[0];
const sourceLabel = source => source?.label || source?.indication || '';
const productKindLabel = f => ({medicine:'Produkt leczniczy',device:'Wyrób medyczny',cosmetic:'Kosmetyk'})[f?.productKind] || '';
function chooseProduct(key) {
  const product = catalogueProducts(getCatalogue()).find(row => row.key === key);
  if (!product || !chooseDrug(product.drug.id) || !selectForm(product.form.id)) return false;
  state.packageId = product.pack.id;
  Object.assign(ui, { productChosen:true, formChosen:true, productExpanded:false });
  return true;
}
function durationHint(source) {
  if (!source || source.fixedDays) return '';
  if (source.minDays && source.maxDays) return `Wybierz czas leczenia od ${source.minDays} do ${source.maxDays} dni dla tego schematu.`;
  if (source.minDays) return `Wybierz czas leczenia: co najmniej ${source.minDays} dni dla tego schematu.`;
  return source.maxDays ? `Wybierz czas leczenia, maksymalnie ${source.maxDays} dni dla tego schematu.` : '';
}
function quickDays(source, cardio) {
  return durationDayChoices(source,currentDurationGuidance(),{cardio});
}
function currentDurationGuidance() {
  return resolveDurationGuidance({source:getSourceRegimen(),form:getForm(),
    context:{...(isVeterinary()?regimenContext():humanContext()),specialty:state.specialty,
      doseMode:state.doseMode,dose:num(state.dose),frequency:num(state.frequency),
      roundingStep:currentRoundingStep(),manualMax:num(state.manualMax),
      roundingMode:state.roundingMode,patientKind:isVeterinary()?'animal':'human',
      roundingLimits:getForm()?applicableLimit(getForm(),{includeSource:false}):{},
      custom:state.custom,calculationBlocked:!!getForm()?.calculationBlocked}});
}
function durationChoices(source, cardio = false) {
  return `<div class="duration-guidance" id="duration-guidance">${durationGuidanceMarkup({choices:quickDays(source,cardio),days:state.days,guidance:currentDurationGuidance()})}</div>`;
}
function updateDurationGuidance() {
  renderDurationGuidance($('#duration-guidance'),{choices:quickDays(getSourceRegimen(),state.specialty==='cardio'),
    days:state.days,guidance:currentDurationGuidance()});
}
const deviceDivisions = (r, f) => r.valid && f.doseStepUnits > 0 ? Math.round(r.singleUnits / f.doseStepUnits) : null;
const divisionUnit = count => count === 1 ? 'działka' : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? 'działki' : 'działek';
const variantUnit = count => count === 1 ? 'wariant' : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? 'warianty' : 'wariantów';
const regimenContext = () => ({ formId: getForm()?.id, species: state.species, weight: num(state.weight), age: num(state.age), ageUnit: state.vetAgeUnit, foodChainStatus: state.foodChainStatus, days: num(state.days), calculationBlocked: getForm()?.calculationBlocked === true });
const humanContext = () => humanContextFor(state,getForm(),getSourceRegimen());
const renalViewOptions = () => {
  const source=getSourceRegimen(),assessment=renalAssessmentForState(state);
  return {state,assessment,required:!isCrClIgnored(state)&&source?.requireCrCl===true,icon,thresholds:[source?.minCrCl,source?.maxCrCl],
    criteria:apixabanReductionCriteria(source,{age:num(state.age),ageUnit:state.humanAgeUnit,
      weight:num(state.weight),serumCreatinine:assessment.serumCreatinineMgDl})};
};
const singleDoseContext = () => ({ formId:getForm()?.id, specialty:state.specialty,
  patientType:state.patientType, age:num(state.age), ageUnit:state.humanAgeUnit,
  doseMicrograms:num(state.doseMicrograms), packId:state.packageId,
  sourceConfirmations:state.sourceConfirmations });
const getAvailableRegimens = () => state.custom || isReference(getForm()) ? [] : isVeterinary()
  ? availableRegimens(REGIMENS, regimenContext()) : isSingleDose(getForm())
    ? availableSingleDoseSources(FENTANYL_SINGLE_DOSE_SOURCES, singleDoseContext())
    : availableHumanRegimens(HUMAN_SOURCE_OPTIONS, humanContext());
const humanAgeYears = () => humanAgeYearsFor(state);
const ageUnitLabel = () => ({ years: 'lat', months: 'mies.', weeks: 'tyg.', days: 'dni' })[state.vetAgeUnit] || '';
function currentRoundingOptions() {
  const form=getForm();
  return {form,source:getSourceRegimen(),context:{...humanContext(),
    doseMode:state.doseMode,roundingStep:currentRoundingStep(),roundingMode:state.roundingMode,
    baselineStep:num(state.roundingStep),
    patientKind:isVeterinary()?'animal':'human'},
    limits:form?applicableLimit(form,{includeSource:false}):{},review:roundingReview};
}
function updateRoundingReview() {
  const slot=$('#rounding-review-slot');if(!slot)return;
  const options=currentRoundingOptions(),assessment=assessDoseRounding(options);
  const complete=!!assessment&&assessment.state!=='blocked'&&resolveHumanRegimen(
    roundingValidationSource(options.source,assessment),options.context,{allowNumericOverrides:true}).valid;
  const markup=roundingReviewMarkup(assessment,{complete});
  if(slot.innerHTML!==markup)slot.innerHTML=markup;
}
const canEditSourceValues = () => !isVeterinary() && !isSingleDose(getForm()) && !isInstruction(getForm()) && editableHumanSource(getSourceRegimen());
const sourceIsModified = () => canEditSourceValues() && sourceEditState(getSourceRegimen(), state, assessDoseRounding(currentRoundingOptions())).modified;
function syncSourceRegimen({ initialize = false } = {}) {
  if (!state.regimenId) return null;
  const source = getSourceRegimen();
  if (isSingleDose(getForm())) return resolveSingleDose(getForm(), source, singleDoseContext());
  const editable = canEditSourceValues();
  if (initialize && editable) Object.assign(state, sourceInitialValues(source));
  const result = isVeterinary() ? resolveRegimen(source, regimenContext())
    : resolveRoundingRegimen(currentRoundingOptions(), { allowNumericOverrides:editable });
  state.doseMode = result.doseMode || getForm()?.defaultMode || 'perKgDose';
  if (!editable && (isVeterinary() || source?.dose != null || !source?.doseRange)) state.dose = result.dose == null ? '' : String(result.dose);
  if (!editable && (isVeterinary() || source?.frequency != null || !source?.frequencyOptions)) state.frequency = result.frequency == null ? '' : String(result.frequency);
  state.roundingStep = '';
  for (const id of ['dose', 'frequency', 'doseMode', 'roundingStep']) if ($(`#${id}`)) $(`#${id}`).value = state[id];
  return result;
}
function chooseSourceRegimen(id) {
  const source = getAvailableRegimens().find(r => r.id === id);
  if (id && !source) return;
  // Liquid starter selection keeps the same context as the former source cards.
  // In particular, changing the selector must not silently discard a lower limit.
  const retained = source && supportsLiquidChoices(getForm(),isVeterinary())
    ? { days:state.days, manualMax:state.manualMax, extraInstructions:state.extraInstructions } : null;
  resetRegimen();
  state.regimenId = source?.id || '';
  state.doseMode = getForm()?.defaultMode || 'perKgDose';
  state.roundingStep = '';
  if (source?.fixedDays) state.days = String(source.fixedDays);
  if (retained) {
    if (!source.fixedDays) state.days = retained.days;
    state.manualMax = retained.manualMax; state.extraInstructions = retained.extraInstructions;
  }
  if (source?.minimumAge && state.age === '') state.vetAgeUnit = source.minimumAge.unit;
  syncSourceRegimen({ initialize:true });
  prefillSourceTabletDose();
  ui.regimenExpanded = false;
}
function selectForm(id) {
  const f = getDrug()?.forms.find(form => form.id === id);
  if (!f) return false;
  state.formId = id;
  state.packageId = f.packOptions[0].id;
  state.doseMode = f.defaultMode || (['spray', 'gel', 'drops'].includes(f.form) ? 'units' : 'fixed');
  state.roundingStep = '';
  editingCartId = null; cartFeedback = '';
  resetRegimen();
  ui.formChosen = true;
  return true;
}
function foodChainField() {
  if (state.species !== 'horse') return '';
  return `<div class="field food-chain-field"><label for="foodChainStatus">Status w paszporcie konia · wymagany</label><select id="foodChainStatus" data-field="foodChainStatus" required><option value="unknown" ${state.foodChainStatus === 'unknown' ? 'selected' : ''}>Sprawdź i wybierz</option><option value="excluded" ${state.foodChainStatus === 'excluded' ? 'selected' : ''}>Wykluczony z uboju</option><option value="notExcluded" ${state.foodChainStatus === 'notExcluded' ? 'selected' : ''}>Niewykluczony z uboju</option></select><small>Dotyczy uboju do spożycia przez ludzi. Sprawdź wpis w paszporcie.</small></div>`;
}
function supplyNote(r, f) {
  const notes = [];
  if (f.injectionContainerUse === 'multiDose') {
    notes.push(`Zapas z nowych fiolek; jedno nakłucie na podanie. Cała dawka z jednej fiolki; resztek z różnych fiolek nie łączymy. Trwałość po otwarciu: ${n(f.shelfLifeDays)} dni${f.maxWithdrawalsPerVial ? `; najwyżej ${n(f.maxWithdrawalsPerVial)} pobrań z fiolki w tym modelu` : ''}.`);
  }
  if (r.singleUseContainers !== null && r.singleUseContainers > 0) {
    notes.push(`Pojemniki jednorazowe do otwarcia: ${n(r.singleUseContainers)} × ${n(f.singleUseUnitSize,6)} ${f.unitLabel}.`);
    if (r.unusedSingleUseUnits > 0) notes.push(`Pozostałości do odrzucenia po podaniach: ${n(r.unusedSingleUseUnits,6)} ${f.unitLabel}.`);
  }
  if (f.packageCalculationNote) notes.push(f.packageCalculationNote);
  return notes.join(' ');
}
function clearCustomProduct() {
  Object.assign(state,{customName:'',customForm:'tablet',customStrength:'',customConcentration:'',customVolume:'5',customPack:'',customFractions:'1',customDrops:'',customContainers:'1',vetRoute:''});
}
function clearPatientContext() {
  Object.assign(state,{age:'',weight:'',patientType:'adult',species:'',vetAgeUnit:'years',foodChainStatus:'unknown',humanAgeUnit:'years',renalStatus:'unknown',humanCrCl:'',humanSerumCreatinine:'',...RENAL_STATE_DEFAULTS});
  resetRegimen();
}
function startVeterinary() {
  clearCustomProduct();
  Object.assign(state,{custom:true,drugId:'',formId:'custom',packageId:'custom',doseMode:'perKgDose',roundingStep:'',rxMode:'full',search:'',category:'all',routeFilter:'all'});
  resetRegimen();
  const first = getCatalogue()[0];
  if (first) chooseDrug(first.id);
  resetProductView();
}
function switchSpecialty(value) {
  if(!['dental','cardio','veterinary'].includes(value))return;
  if(state.specialty===value){savePreference('specialty',value);return;}
  const animalTransition=isVeterinary() || value==='veterinary';
  if(animalTransition){clearPatientContext();clearCustomProduct();}
  state.specialty=value;state.search='';state.category='all';state.routeFilter='all';savePreference('specialty',value);
  if(isVeterinary())startVeterinary();else chooseDrug(DRUGS.find(d=>d.specialties.includes(value)).id);
  resetProductView();
}
if(isVeterinary())startVeterinary();else chooseDrug(DRUGS.find(d => d.specialties.includes(state.specialty)).id);
resetProductView();

function sourceRegimenPicker() {
  if ((isVeterinary() && !state.species) || isReference(getForm())) return '';
  const choices = getAvailableRegimens(), source = getSourceRegimen();
  if (!choices.length) {
    if (isInstruction(getForm())) return '<p class="small-help">Brak schematu źródłowego dla tej grupy pacjenta. Sprawdź grupę i dokumentację preparatu.</p>';
    if (state.specialty === 'cardio' && state.patientType === 'child') return '<p class="small-help">Gotowe schematy kardiologiczne obejmują dorosłych. Dla dziecka potrzebny jest odrębny schemat lekarza.</p>';
    return '';
  }
  const liquid = !source && supportsLiquidChoices(getForm(),isVeterinary()) && !state.custom;
  const optional = !source && (liquid || ui.manualRegimen);
  const picker = liquid ? liquidStarterMarkup(choices) : `<div class="source-regimen-picker">
    <div class="field">
      <label for="regimenId">${isVeterinary() ? 'Wskazanie i etap leczenia' : 'Wskazanie i schemat ze źródła'}</label>
      <select id="regimenId" data-field="regimenId">
        <option value="">Wybierz właściwy schemat…</option>
        ${choices.map(r => `<option value="${esc(r.id)}" ${r.id === state.regimenId ? 'selected' : ''}>${esc(sourceLabel(r))}</option>`).join('')}
      </select>
    </div>
    ${!source ? `<p class="small-help">${isVeterinary() ? 'Wybór uzupełni dawkę i częstość dla wskazanego etapu.' : 'Wybór uzupełni wartości określone w źródle. Gdy podano zakres, dawkę wybiera lekarz.'}</p>
      ${!optional && !isInstruction(getForm()) ? `<button class="manual-regimen-option" data-action="manual-regimen">${icon('settings')}Wprowadź własny schemat${icon('arrow')}</button>` : ''}` : ''}
  </div>`;
  if (!optional) return picker;
  return `<details class="optional-source" data-disclosure="regimenExpanded" ${ui.regimenExpanded ? 'open' : ''}>
    <summary aria-label="Tryb ręczny. Uzupełnij ze schematu" title="Uzupełnij ze schematu">${icon('book')}<span>Tryb ręczny</span>${icon('down')}</summary>
    ${picker}
  </details>`;
}

function regimenSummary(source) {
  return `<div class="regimen-summary"><div class="selection-copy">
    <strong>${esc(sourceLabel(source))}</strong>
    ${source.phaseLabel ? `<small>${canEditSourceValues() ? 'Źródło: ' : ''}${esc(source.phaseLabel)}</small>` : ''}
  </div></div>`;
}

// Entered values make an optional field visible in the progressive workflow.
// Check with blank values so that typing never changes the requirement label.
function patientRequirements(f) {
  const source = getSourceRegimen();
  const needs = isSingleDose(f) ? { age:true, weight:false, foodChain:false }
    : patientFieldsFor({ ...state, form:f, source, age:'', weight:'' });
  const renal = !isVeterinary() && (source?.renalPolicy || source?.minCrCl != null || source?.maxCrCl != null || source?.requireCrCl);
  const calculateRenal = renal && !isCrClIgnored(state) && state.renalInputMode === 'calculate';
  return { ...needs, renal, age:needs.age || calculateRenal, weight:needs.weight || calculateRenal };
}

function ageFields(required) {
  const unit = isVeterinary() ? 'vetAgeUnit' : 'humanAgeUnit';
  const options = [['years','lat'],['months','mies.'],...(isVeterinary() ? [['weeks','tyg.']] : []),['days','dni']];
  return `<div class="field age-field">
    <label for="age">Wiek <small>${required ? 'wymagany' : 'opcjonalnie'}</small></label>
    <div class="age-input-group">
      <input id="age" data-field="age" data-patient-picker type="text" inputmode="decimal" autocomplete="off" spellcheck="false" value="${esc(state.age)}" placeholder="—" ${required ? 'required' : ''}>
      <select id="${unit}" data-field="${unit}" aria-label="Jednostka wieku">${options.map(([v,l]) => `<option value="${v}" ${state[unit] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
    </div>
  </div>`;
}

function patientPanel(f) {
  if (!productReady() || isReference(f)) return '';
  const { weight, age } = patientRequirements(f);
  return `<div class="patient-fields" id="patient-title" role="group" aria-label="Masa i wiek" tabindex="-1">
    ${field('weight', `Masa ciała <small>${weight ? 'wymagana' : 'opcjonalnie'}</small>`, state.weight, '—', 'kg', `data-patient-picker ${weight ? 'required' : ''}`)}
    ${ageFields(age)}
    ${isVeterinary() && ['hamster','rat'].includes(state.species) ? '<small class="weight-conversion">Masę wpisz w gramach. 100 g = 0,1 kg.</small>' : ''}
  </div>`;
}

function patientExtras(f) {
  if (!productReady() || isReference(f)) return '';
  const { foodChain, renal } = patientRequirements(f);
  if (foodChain) return `<section class="panel patient-extras" aria-label="Dane konia">${foodChainField()}</section>`;
  if (!renal) return '';
  return `<section class="panel patient-extras" aria-label="Dodatkowe dane pacjenta">
    ${renalPanelMarkup(renalViewOptions())}
    ${getSourceRegimen()?.renalPolicy ? `<div class="field renal-details-field">
      <label class="renal-impairment-option" for="renalImpairment"><input id="renalImpairment" type="checkbox" ${state.renalStatus === 'impaired' ? 'checked' : ''}><span>Rozpoznane zaburzenia czynności nerek</span></label>
      <small>Opcjonalnie, jeśli dotyczy pacjenta. CrCl podawaj w ml/min, nie jako eGFR na 1,73 m².</small>
    </div>` : ''}
  </section>`;
}

function sourceRequirementsMarkup(source) {
  const conditions=source?.selectionRequirements || [];
  if(!conditions.length)return '';
  return `<fieldset class="source-conditions"><legend>Warunki wybranego schematu</legend><p class="small-help">Potwierdź warunki dotyczące tego pacjenta i etapu leczenia.</p>${conditions.map(item=>`<label class="source-condition"><input type="checkbox" data-source-requirement="${esc(item.id)}" ${state.sourceConfirmations.includes(item.id)?'checked':''}><span>${esc(item.label)}${item.detail?`<small>${esc(item.detail)}</small>`:''}</span></label>`).join('')}</fieldset>`;
}
function clearSourceConfirmations(field) {
  state.sourceConfirmations=field?sourceConfirmationsAfterEdit(getSourceRegimen(),state.sourceConfirmations,field):[];
  document.querySelectorAll('[data-source-requirement]').forEach(input=>{input.checked=state.sourceConfirmations.includes(input.dataset.sourceRequirement);});
}

// Keep editable, read-only and manual schedules in the same three positions.
// Instructions and single administrations retain their own applicable controls.
function regimenRows(f, source = null) {
  const veterinary = isVeterinary();
  const editable = !source || canEditSourceValues();
  const instruction = isInstruction(f);
  const title = (symbol, text) => `${icon(symbol)}<span>${text}</span>`;
  const doseTitle = title(f.form === 'tablet' ? 'pill' : 'syringe',
    esc(doseLabel()).replace(/^(Dawka|Ilość) (.+)$/, '$1 <small>$2</small>'));
  const timeTitle = title('calendar', instruction && !source?.fixedDays && !source?.minDays && !source?.maxDays
    ? 'Czas <small>jeśli ustalony</small>' : 'Czas <small>stosowania</small>');
  let dose = '';
  if (editable || (!veterinary && source?.doseRange)) {
    const mode = !source && !f.unitOnly && !['spray','gel'].includes(f.form);
    const unit = mode ? `<select id="doseMode" data-field="doseMode" aria-label="Sposób przeliczenia">${modeOptions(f)}</select>`
      : `<span class="dose-suffix">${esc(doseUnit())}</span>`;
    dose = `<div class="field"><label for="dose">${doseTitle}</label>
      <div class="dose-entry">
        <input id="dose" data-field="dose" type="text" inputmode="decimal" autocomplete="off" spellcheck="false"
          value="${esc(state.dose)}" data-patient-picker placeholder="${source?.doseRange ? 'Z zakresu' : 'Wpisz'}">
        ${unit}
      </div></div>${tabletDoseButtons()}${liquidDoseButtons()}`;
  } else if (!instruction && (veterinary || source?.dose != null)) {
    dose = fixedValueMarkup(doseTitle, state.dose !== '' ? `${n(num(state.dose),10)} ${doseUnit()}` : 'Po uzupełnieniu danych', 'source-dose-value');
  }
  const frequency = veterinary && source
    ? fixedValueMarkup(title('clock','Częstotliwość <small>na dobę</small>'), state.frequency !== '' ? `${n(num(state.frequency))} × na dobę` : '—', 'source-frequency-value')
    : frequencyFieldMarkup({ source, editable:!!source && editable, frequency:state.frequency });
  const duration = source?.fixedDays
    ? fixedValueMarkup(timeTitle, `${n(source.fixedDays)} ${source.fixedDays === 1 ? 'dzień' : 'dni'}`)
    : field('days',timeTitle,state.days,'Wpisz','dni');
  const hint = durationHint(source);
  return `<div class="regimen-fields dosing-rows${instruction ? ' instruction-rows' : ''}">
    ${dose ? `<div class="tablet-dose-field">${dose}</div>` : ''}
    ${frequency ? `<div class="frequency-column">${frequency}</div>` : ''}
    <div class="duration-field">${duration}
      ${hint ? `<p class="small-help">${esc(hint)}</p>` : ''}
      ${durationChoices(source,state.specialty === 'cardio')}
    </div>
    ${!source ? `<div class="entry-note">${icon('info')}Skróty wpisywania · schemat ustala ${veterinary ? 'lekarz weterynarii' : 'lekarz'}</div>` : !ui.regimenExpanded ? regimenSummary(source) : ''}
  </div>`;
}

function schemeHeading({ source, manual, instruction = false }) {
  const provenance = source ? (sourceIsModified() ? 'Zmodyfikowany' : 'Ze źródła') : manual ? 'Tryb ręczny' : '';
  const picker = !source || ui.regimenExpanded ? sourceRegimenPicker() : '';
  return `<div class="scheme-heading">
    <div class="section-heading"><span class="step-number">02</span>
      <h2 id="regimen-title">${instruction ? 'Sposób stosowania' : 'Schemat podawania'}</h2>
      ${source ? `<button class="text-button source-mode" data-action="edit-regimen"
        aria-label="${ui.regimenExpanded ? 'Zwiń wybór schematu' : 'Zmień schemat ze źródła'}" aria-expanded="${ui.regimenExpanded}">
        ${icon('book')}<span id="regimen-provenance">${provenance}</span>${icon('down')}
      </button>` : `<span class="trailing">${provenance}</span>`}
    </div>
    ${picker}
  </div>`;
}

function humanRegimenPanel(f) {
  const source = getSourceRegimen();
  const instruction = isInstruction(f);
  const editable = canEditSourceValues();
  return `<section class="panel regimen-panel human-regimen" aria-labelledby="regimen-title">
    ${schemeHeading({source, instruction})}
    ${source ? `<div class="human-source-body">
      ${instruction ? `<div class="instruction-summary">${icon('book')}<p>${esc(source.instructionText || source.administration || '')}</p></div>` : ''}
      ${regimenRows(f, source)}
      ${patientExtras(f)}
      ${sourceRequirementsMarkup(source)}
      ${editable ? `<div class="source-edit-note" id="source-edit-note">${sourceEditMarkup(source,state,doseUnit(),assessDoseRounding(currentRoundingOptions()))}</div>` : ''}${source.asNeeded ? `<p class="small-help">W razie potrzeby. ${source.minIntervalHours ? `Odstęp między podaniami: co najmniej ${n(source.minIntervalHours)} godz.` : ''} Zapas pokazuje maksymalne planowane zużycie.</p>` : ''}${dailyDoseSlot(f)}${instruction ? `<div class="instruction-supply">${field('instructionPacks','Liczba opakowań (jeśli ustalona)',state.instructionPacks,'Ustala lekarz','op.')}<p class="small-help">Ilości preparatu i liczby opakowań nie wyliczamy z umownej porcji. Wpisana liczba opakowań jest decyzją lekarza.</p></div>` : ''}${source.screening ? `<p class="source-screening">${icon('shield')}<span>${esc(source.screening)}</span></p>` : ''}<details class="advanced" data-disclosure="advancedOpen" ${ui.advancedOpen ? 'open' : ''}><summary>${icon('settings')}Dodatkowe zalecenia${instruction ? '' : ' i limit'}</summary><div class="advanced-grid">${!instruction && !f.unitOnly ? field('manualMax','Własny niższy limit dobowy',state.manualMax,'Opcjonalnie','mg') : ''}<div class="field full"><label for="extraInstructions">Dodatkowe zalecenia</label><input id="extraInstructions" data-field="extraInstructions" value="${esc(state.extraInstructions)}" maxlength="500" placeholder="Ustalone przez lekarza" autocomplete="off"></div></div></details><details class="source-details" data-disclosure="sourceDetailsOpen" ${ui.sourceDetailsOpen ? 'open' : ''}><summary>${icon('book')}Źródło i zakres schematu</summary><ul>${(source.notes || []).map(note => `<li>${esc(note)}</li>`).join('')}</ul>${source.administration ? `<p><strong>Sposób podania w źródle:</strong> ${esc(source.administration)}</p>` : ''}<a href="${esc(source.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(source.sourceLabel)}${source.sourceSection ? ` · ${esc(source.sourceSection)}` : ''} ↗</a>${(source.additionalSources||[]).map(item=>`<p><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${esc(item.label)} ↗</a></p>`).join('')}<p class="small-help">Źródło sprawdzone: ${esc(source.sourceCheckedAt)}. Schemat obejmuje opisane warunki, nie pełną ocenę kliniczną.</p>${!instruction ? '<button class="text-button" data-action="manual-regimen">Edytuj jako schemat ręczny</button>' : ''}</details></div>` : ''}</section>`;
}

function regimenPanel(f) {
  if (!productReady() || isReference(f)) return '';
  if (isSingleDose(f)) return singleDoseRegimenMarkup({ form:f, source:getSourceRegimen(),
    choices:getAvailableRegimens(), state, patientMarkup:'',
    conditionsMarkup:sourceRequirementsMarkup(getSourceRegimen()), icon, field,
    sourceDetailsOpen:ui.sourceDetailsOpen });
  if (!isVeterinary() && !state.custom && !(supportsLiquidChoices(f) && !getSourceRegimen()) && (getAvailableRegimens().length || isInstruction(f)) && (!ui.manualRegimen || isInstruction(f))) return humanRegimenPanel(f);
  const source = getSourceRegimen(), sourceLocked = !!state.regimenId;
  const manual = !isVeterinary() || ui.manualRegimen || !getAvailableRegimens().length;
  const instructions = `<div class="field" style="grid-column:1/-1"><label for="extraInstructions">${!isVeterinary() && f.form === 'injection' ? 'Droga i sposób podania (wymagane)' : 'Dodatkowe zalecenia do D.S.'}</label><input id="extraInstructions" data-field="extraInstructions" value="${esc(state.extraInstructions)}" placeholder="Np. wstrząsnąć przed użyciem" maxlength="500" autocomplete="off" ${!isVeterinary() && f.form === 'injection' ? 'required' : ''}></div>`;
  const requiredInstructions = !isVeterinary() && f.form === 'injection';
  return `<section class="panel regimen-panel" aria-labelledby="regimen-title">
    ${schemeHeading({source, manual})}
    ${!sourceLocked && !manual ? patientExtras(f) : ''}
    ${sourceLocked || manual ? `<fieldset class="regimen-body">
      ${regimenRows(f, source)}
      ${patientExtras(f)}
      ${dailyDoseSlot(f)}${f.measurementNote ? `<p class="measurement-note">${icon('info')}<span>${esc(f.measurementNote)}</span></p>` : ''}${f.combinationNote ? `<p class="small-help">${esc(f.combinationNote)}</p>` : ''}${source?.screening ? `<p class="source-screening">${icon('shield')}<span>${esc(source.screening)}</span></p>` : ''}${requiredInstructions ? instructions : ''}<details class="advanced" data-disclosure="advancedOpen" ${ui.advancedOpen ? 'open' : ''}><summary>${icon('settings')}Szczegóły przeliczenia i zalecenia</summary><div class="advanced-grid">${!f.unitOnly?field('manualMax','Limit dobowy z ChPL (opcjonalnie)',state.manualMax,'Ustalony przez lekarza','mg'):''}${!requiredInstructions ? instructions : ''}</div><p class="small-help">Limit ręczny może zaostrzyć limit katalogowy. Uwzględnienie innych leków z tą samą substancją wymaga oceny lekarza.</p></details>${source ? `<details class="source-details" data-disclosure="sourceDetailsOpen" ${ui.sourceDetailsOpen ? 'open' : ''}><summary>${icon('book')}Źródło i objaśnienia schematu</summary><ul>${(source.notes || []).map(t => `<li>${esc(t)}</li>`).join('')}</ul><a href="${esc(source.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(source.sourceLabel)} · sekcje ${esc(source.sourceSection)} ↗</a><p class="small-help">Sprawdzenie źródła: ${esc(source.sourceCheckedAt)}. Potwierdź aktualność dla preparatu.</p><button class="text-button" data-action="manual-regimen">Edytuj schemat ręcznie</button></details>` : ''}</fieldset>` : ''}</section>`;
}

function resultPanel(f) {
  if (!ui.productChosen) return '';
  if (!productReady()) return `<aside class="result-column" id="result" aria-label="Wynik obliczenia"><div class="empty-workflow">${icon('calc')}<h2>Wybierz postać i moc preparatu</h2><p>Obliczenie i zapis pojawią się tutaj.</p></div></aside>`;
  if (isReference(f)) return `<aside class="result-column" id="result"><div class="empty-workflow reference-result">${icon('book')}<h2>Karta informacyjna</h2><p>${esc(f.marketStatusLabel || f.calculationNote || 'Dokumentacja tej postaci wymaga osobnej weryfikacji przed zastosowaniem.')}</p><small>Ta pozycja nie uzupełnia dawki ani recepty.</small></div></aside>`;
  if (isSingleDose(f)) return singleDoseResultMarkup({ form:f, state, icon });
  return `<aside class="result-column" id="result" aria-label="Wynik obliczenia"><div class="result-card"><div class="result-top"><div class="result-title">${isInstruction(f) ? 'Sposób stosowania' : 'Na jedno podanie'} <span class="live-tag">Na żywo</span></div><div class="dose-output"><span class="number" id="dose-value">—</span><span class="unit" id="dose-unit">${esc(f.unitLabel)}</span></div><p class="frequency-output" id="frequency-output">Uzupełnij schemat podawania</p><div class="dose-equivalent" id="dose-equivalent">Wynik pojawi się automatycznie.</div></div><div class="result-body"><p class="cart-editing-note" id="cart-editing-note" hidden></p><div class="safety-heading"><span>Kontrola dawki</span><span class="status-badge" id="status-badge">${icon('info')} Oczekuje na dane</span></div><div class="dose-meter" id="dose-meter"><span style="width:0%"></span></div><div class="limit-text" id="limit-text"><span>Dawka dobowa</span><span>—</span></div><div class="result-alerts" id="result-alerts"></div><div class="result-review" id="result-review"></div><div class="supply-box"><div class="supply-head">${icon('box')}<span>${state.regimenId ? 'Na wybrany etap' : 'Na całą kurację'}</span><span id="total-units">—</span></div><div class="package-result" id="package-result">— opakowań</div><div class="package-description" id="package-description"></div>${!state.custom && f.packOptions.length > 1 ? `<select class="package-select" id="packageId" data-field="packageId" aria-label="Wielkość opakowania">${f.packOptions.map(p => `<option value="${p.id}" ${p.id === state.packageId ? 'selected' : ''}>Opakowanie: ${esc(p.label)}</option>`).join('')}</select>` : ''}<div id="best-package"></div></div><div class="rx-section"><div class="rx-heading"><h3>${isVeterinary() ? 'Zalecenia do dokumentacji' : 'Zapis do dokumentacji'}</h3><div class="rx-tabs"><button data-action="rx-mode" data-value="full" class="${state.rxMode === 'full' ? 'active' : ''}" aria-pressed="${state.rxMode === 'full'}">${prescriptionPrefix(f,isVeterinary()) === 'Rp.' ? 'Rp. + D.S.' : 'Preparat + D.S.'}</button><button data-action="rx-mode" data-value="ds" class="${state.rxMode === 'ds' ? 'active' : ''}" aria-pressed="${state.rxMode === 'ds'}">Zalecenia</button></div></div><div class="rx-output"><pre class="rx-preview placeholder" id="rx-preview">Wprowadź schemat i wymagane dane, aby przygotować zapis.</pre>${decimalRoundingMarkup({supported:supportsDecimalRounding(f,getSourceRegimen())||hasScopedRoundingEvidence(f,getSourceRegimen()),customSupported:supportsDecimalRounding(f,getSourceRegimen()),mode:state.roundingMode,places:state.roundingPlaces,unit:f.unitLabel})}</div></div><label class="confirm-row"><input id="confirmed" type="checkbox" ${state.confirmed ? 'checked' : ''}><span>${isVeterinary() ? 'Potwierdzam jako lekarz weterynarii wskazanie, etap, drogę podania i schemat dla tego pacjenta. Sprawdziłem przeciwwskazania, inne leki i aktualną dokumentację preparatu.' : 'Potwierdzam dobór preparatu i schemat w aktualnej dokumentacji dla tego pacjenta.'}</span></label><div class="result-actions"><button class="copy-button" id="copy-button" data-action="copy" disabled>${icon('copy')}${state.rxMode === 'ds' ? 'Kopiuj zalecenia' : 'Kopiuj zapis'}</button><button class="cart-add-button" id="cart-add" data-action="cart-add" disabled>${icon('cart')}Dodaj do koszyka</button></div><div class="cart-add-feedback" id="cart-add-feedback" role="status" aria-live="polite"></div><p class="copy-caption" id="result-requirements">Uzupełnij dane i potwierdź schemat.</p></div></div><p class="result-footnote">${icon('shield')}Kalkulator wspiera przeliczenie i odczyt instrukcji. Nie ocenia wszystkich przeciwwskazań ani interakcji.</p></aside>`;
}

function mobileSummary(f) {
  if (!productReady() || isReference(f)) return '';
  return `<button type="button" class="mobile-action-bar" id="mobile-action-bar" data-action="result" aria-haspopup="dialog" aria-controls="result-sheet">
    <span class="mobile-action-summary" aria-live="polite" aria-atomic="true">
      <small id="mobile-action-label">Na jedno podanie</small>
      <span class="mobile-action-amount"><strong id="mobile-action-value">—</strong><span class="mobile-result-warning">${icon('alert')} Uwagi</span></span>
    </span>
    <span class="mobile-action-open">Podsumowanie${icon('down')}</span>
  </button>
  <dialog id="result-sheet" aria-labelledby="result-sheet-title">
    <div class="result-sheet-heading">
      <h2 id="result-sheet-title" tabindex="-1" autofocus>Podsumowanie</h2>
      <button type="button" class="icon-button" data-action="close-result" aria-label="Zamknij podsumowanie">${icon('close')}</button>
    </div>
  </dialog>`;
}

// Move the live result so package, rounding, confirmation and cart controls
// always share the same state and event handlers in both layouts.
const mobileResultLayout = window.matchMedia('screen and (max-width: 780px)');
function placeResult() {
  const sheet = $('#result-sheet');
  if (!sheet) return;
  const result = $('#result');
  if (mobileResultLayout.matches) {
    result.tabIndex = 0;
    sheet.append(result);
  } else if (sheet.contains(result)) {
    selectMenus.close();
    sheet.close();
    $('.result-jumps', result)?.remove();
    result.removeAttribute('tabindex');
    $('.calculator-grid').append(result);
  }
}
mobileResultLayout.addEventListener('change', placeResult);

function resultFieldLinks() {
  $('.result-jumps')?.remove();
  if (latest?.valid) return;
  const fields = [['weight', 'Masa ciała'], ['age', 'Wiek']];
  if ($('#regimenId') && !$('#regimenId').closest('.optional-source')) fields.push(['regimenId', 'Schemat']);
  if (!isInstruction(getForm())) fields.push(['dose', 'Dawka'], ['doseMicrograms', 'Dawka'], ['frequency', 'Częstotliwość'], ['days', 'Czas']);
  const links = fields.filter(([id]) => {
    const input = document.getElementById(id);
    if (!input || input.disabled || input.value) return false;
    return input.required || !['age','weight'].includes(id);
  }).map(([id,label]) => `<button type="button" data-action="complete-patient-data" data-focus-field="${id}">${label}</button>`);
  if (links.length) {
    $('#result .result-body').insertAdjacentHTML('afterbegin', `<div class="result-jumps"><span>Uzupełnij</span>${links.join('')}</div>`);
  }
}

function openResultSheet() {
  const sheet = $('#result-sheet');
  if (!sheet || sheet.open || !mobileResultLayout.matches) return;
  patientPickers.close(false);
  selectMenus.close();
  resultFieldLinks();
  $('#mobile-action-bar').focus({preventScroll:true});
  sheet.showModal();
  $('#result').scrollTop = 0;
}

function specialtyPicker() {
  return `<div class="field specialty-field"><label for="specialty">Specjalizacja</label><select id="specialty" data-field="specialty">${SPECIALTIES.map(item => `<option value="${item.id}" data-icon="${item.icon}" ${item.id === state.specialty ? 'selected' : ''}>${item.label}</option>`).join('')}</select></div>`;
}

function appHeader(f) {
  return `<header class="topbar">
    <h1><button class="brand" data-action="calculator" aria-label="RxCalc — kalkulator dawkowania">
      <span class="brand-mark"><img src="./icons/icon.svg" width="512" height="512" alt=""></span>
      <span class="brand-word">Rx<span class="brand-calc">Calc</span></span><span class="pro">BETA</span>
    </button></h1>
    ${productReady() && !state.custom ? `<span class="header-product" hidden>${esc(f.label)}</span>` : ''}
    <nav class="topbar-actions" aria-label="Nawigacja główna">
      <button class="favorites-open" data-action="favorites" aria-label="Ulubione">${icon('star')}<span>Ulubione</span>${visibleFavorites().length ? `<span class="cart-count">${visibleFavorites().length}</span>` : ''}</button>
      <button class="cart-open" data-action="cart-open" aria-label="Koszyk recepty">${icon('cart')}<span>Koszyk</span><span class="cart-count" data-cart-count>${prescriptionCart.items.length}</span></button>
      <span class="online-status" id="online-status"><span class="dot"></span><span id="connection-text">Obliczenia na urządzeniu</span></span>
      <button class="icon-button" data-action="theme" aria-label="Zmień motyw" title="Zmień motyw">${icon(theme === 'dark' ? 'sun' : 'moon')}</button>
      <button class="new-patient" data-action="reset" aria-label="Nowy pacjent — wyczyść dane, schemat i koszyk" title="Nowy pacjent — wyczyść dane, schemat i koszyk">${icon('newPatient')}<span>Nowy pacjent</span></button>
    </nav>
  </header>`;
}

function productPanel(f) {
  const vet = isVeterinary();
  const compact = productReady() && !ui.productExpanded && !state.custom;
  const context = `<div class="visit-context" role="group" aria-label="Profil pracy i pacjent">
    <div class="context-selectors">${specialtyPicker()}${vet ? `<div class="field species-field"><label for="species">Gatunek zwierzęcia</label><select id="species" data-field="species" required><option value="">Wybierz gatunek</option>${ANIMALS.map(a => `<option value="${a.id}" ${state.species === a.id ? 'selected' : ''}>${a.label}</option>`).join('')}</select></div>` : `<div class="patient-type"><div class="field-label">Grupa pacjenta</div><div class="segmented patient-segmented" data-patient-type="${state.patientType}" role="group" aria-label="Grupa pacjenta"><span class="patient-type-thumb" aria-hidden="true"></span><button data-action="patient-type" data-value="adult" class="${state.patientType === 'adult' ? 'active' : ''}" aria-pressed="${state.patientType === 'adult'}">Dorosły</button><button data-action="patient-type" data-value="child" class="${state.patientType === 'child' ? 'active' : ''}" aria-pressed="${state.patientType === 'child'}">Dziecko</button></div></div>`}</div>
    ${patientPanel(f)}
  </div>`;
  return `<section class="panel product-panel${compact ? ' product-selected' : ''}" aria-labelledby="drug-title">
    <div class="section-heading${compact ? ' visually-hidden' : ''}"><h2 id="drug-title">${ui.productChosen ? 'Wybrany preparat' : 'Wybierz preparat'}</h2><span class="trailing">${vet && !state.species ? '' : `${getSpeciesCatalogue().length} w katalogu`}</span></div>
    ${compact ? productPicker(f) + context : context + productPicker(f)}
  </section>`;
}

function clinicalNote(vet) {
  return `<div class="clinical-note">${icon('info')}<span>${state.demo ? '<strong>Przykład arytmetyczny.</strong> Dane demonstracyjne. Kopiowanie wyłączone.' : vet ? 'Wskazanie i schemat potwierdza lekarz weterynarii w aktualnej dokumentacji.' : 'Schemat ustala lekarz. Potwierdź go w aktualnej ChPL.'}</span><button data-action="about">Zakres kalkulatora</button></div>`;
}

let productObserver;
function observeProduct() {
  productObserver?.disconnect();
  const summary = $('.product-selected .product-summary'), label = $('.header-product');
  if (!summary || !label || !('IntersectionObserver' in window)) return;
  const header = $('.topbar');
  productObserver = new IntersectionObserver(([entry]) => {
    label.hidden = entry.boundingClientRect.bottom > header.getBoundingClientRect().bottom;
  }, {rootMargin:`-${header.offsetHeight}px 0px 0px`});
  productObserver.observe(summary);
}

function render() {
  cancelCartFeedback();
  catalogueMotion.cancel();
  const previousFocus = document.activeElement;
  const focusId = previousFocus?.id;
  const focusField = previousFocus?.dataset?.pickerId || previousFocus?.dataset?.selectId || focusId;
  patientPickers.close(false);
  selectMenus.close();
  const focusAction = previousFocus?.dataset?.action, focusValue = previousFocus?.dataset?.value;
  const vet = isVeterinary(), f = getForm();
  syncSourceRegimen();
  $('#app').innerHTML = `
    <div class="workspace">
      ${appHeader(f)}
      <main id="main">
        <div id="update-slot"></div>
        ${state.demo ? clinicalNote(vet) : ''}
        <div class="calculator-grid${!ui.productChosen ? ' catalogue-start' : ''}${catalogueExpanded() ? ' catalogue-browsing' : ''}">
          <div class="left-stack">
            ${productPanel(f)}
            ${regimenPanel(f)}
            ${productReady() ? `<div class="source-row">${icon('book')}<span>${f.sourceUrl ? `<a href="${esc(f.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(f.sourceLabel)} ↗</a> · ` : ''}<button data-action="source" class="text-button">Uwagi do preparatu</button><br>${state.custom ? 'Dane preparatu wprowadzone ręcznie.' : `Dane katalogowe: ${esc(f.sourceCheckedAt || CATALOGUE_META.sourceCheckedAt)}.`}</span></div>` : ''}
          </div>
          ${resultPanel(f)}
        </div>
        ${!state.demo ? clinicalNote(vet) : ''}
        <footer class="page-footer"><span>${icon('lock')} Dane pacjenta pozostają w tej karcie</span><div class="footer-links">${!vet ? '<button data-action="example">Przykład obliczenia</button>' : ''}<button data-action="install">Zainstaluj</button><button data-action="about">O aplikacji</button></div></footer>
      </main>
    </div>
    ${mobileSummary(f)}`;
  placeResult();
  $('#result-sheet')?.addEventListener('click', event => {
    if (event.target === event.currentTarget) event.currentTarget.close();
  });
  observeProduct();
  selectMenus.enhance($('#app'));
  patientPickers.enhance($('#app'));
  renderDrugs(); updateResult(); updateConnection(); showUpdate();
  $('#app').querySelectorAll('details[data-disclosure]').forEach(el => el.addEventListener('toggle', () => { if(el.isConnected) ui[el.dataset.disclosure] = el.open; }));
  let nextFocus = focusId ? document.getElementById(focusId) : null;
  if(!nextFocus && focusAction) nextFocus = [...$('#app').querySelectorAll('[data-action]')].find(el => el.dataset.action === focusAction && el.dataset.value === focusValue);
  if(!nextFocus && ['drug','form','product','favorite-select'].includes(focusAction)) nextFocus = $('[data-action="edit-product"]');
  if(!nextFocus && ['formId','productVariant'].includes(focusField)) nextFocus = $('[data-action="edit-product"]');
  if(!nextFocus && focusField === 'regimenId') nextFocus = $('[data-action="edit-regimen"]');
  const collapsed = nextFocus?.closest('details:not([open])');
  if (collapsed) nextFocus = collapsed.querySelector(':scope > summary');
  if(nextFocus && previousFocus !== document.body) {
    if(nextFocus.tagName === 'SELECT') selectMenus.focus(nextFocus.id);
    else nextFocus.focus({preventScroll:true});
  }
  updateKeyboardState();
  viewportLayout.refresh();
}

function renderProductSelection() {
  render();
  viewportLayout.showSection($('.product-panel'));
}

function productTitle(label) {
  const [name, ...strength] = String(label).split(' · ');
  return esc(name) + (strength.length ? ` <span class="product-strength">${esc(strength.join(' · '))}</span>` : '');
}

function productPicker(f) {
  const vet = isVeterinary(), catalogue = getCatalogue();
  if (vet && !state.species) return `<div class="empty-search">${icon('paw')}<p>Wybierz gatunek zwierzęcia powyżej.<br>Pokażemy preparaty przypisane do tego gatunku.</p></div>`;
  if (state.custom && ui.productChosen) return `${customFields()}<button class="custom-trigger" data-action="custom">${icon('book')}Wróć do katalogu preparatów</button>`;
  const drug = getDrug(), routes = [...new Set(getSpeciesCatalogue().flatMap(d => d.forms.map(x => x.routeCode)))].filter(code => ROUTES[code]);
  const categories = (CATEGORIES[state.specialty] || []).filter(c => catalogue.some(d => d.category === c.id));
  const expanded = ui.productExpanded || !ui.productChosen;
  const summary = ui.productChosen && drug ? `<div class="product-summary"><span class="drug-icon">${icon(['tablet','capsule'].includes(f.form) ? 'pill' : 'bottle')}</span><div class="selection-copy"><strong>${ui.formChosen ? productTitle(f.label) : esc(drug.name)}</strong><small>${ui.formChosen ? `${esc(shortForm(f))}${f.routeLabel ? ` · ${esc(f.routeLabel)}` : ''} · <span id="selected-package">${esc(currentPackage(f).label)}</span>` : 'Wybierz konkretny preparat i opakowanie poniżej'}</small>${ui.formChosen && (productKindLabel(f) || f.marketStatusLabel) ? `<span class="product-classification">${esc([productKindLabel(f),f.marketStatusLabel].filter(Boolean).join(' · '))}</span>` : ''}</div><button class="favorite-button ${favoriteIds.includes(state.drugId) ? 'saved' : ''}" data-action="favorite" aria-pressed="${favoriteIds.includes(state.drugId)}" aria-label="${favoriteIds.includes(state.drugId) ? 'Usuń preparat z ulubionych' : 'Dodaj preparat do ulubionych'}">${icon('star')}<span>${favoriteIds.includes(state.drugId) ? 'Zapisany' : 'Zapisz'}</span></button><button class="text-button" data-action="edit-product" aria-expanded="${expanded}">${expanded ? 'Zamknij wybór' : 'Zmień'}</button></div>` : '';
  const picker = expanded ? `<div class="picker-toolbar"><div class="search-wrap">${icon('search')}<input id="search" type="search" value="${esc(state.search)}" placeholder="Substancja, nazwa lub moc…" aria-label="Szukaj preparatu" autocomplete="off"></div><button class="filter-toggle" data-action="filters" aria-expanded="${ui.filtersOpen}" aria-controls="picker-filters">${icon('settings')}Filtry${state.category !== 'all' || state.routeFilter !== 'all' ? ' •' : ''}</button></div><div class="picker-filters" id="picker-filters" ${ui.filtersOpen ? '' : 'hidden'}><div class="categories" aria-label="Kategorie"><button class="${state.category === 'all' ? 'active' : ''}" data-action="category" data-value="all" aria-pressed="${state.category === 'all'}">Wszystkie</button>${categories.map(c => `<button class="${state.category === c.id ? 'active' : ''}" data-action="category" data-value="${c.id}" aria-pressed="${state.category === c.id}">${c.label}</button>`).join('')}</div>${vet && routes.length > 1 ? `<div class="route-filters" role="group" aria-label="Droga podania"><span>Podanie</span><button data-action="route" data-value="all" class="${state.routeFilter === 'all' ? 'active' : ''}">Każda droga</button>${routes.map(code => `<button data-action="route" data-value="${code}" class="${state.routeFilter === code ? 'active' : ''}">${ROUTES[code]}</button>`).join('')}</div>` : ''}</div><div id="favorites-inline"></div><div class="catalogue-heading" id="catalogue-heading"></div><div class="drug-list" id="drug-list"></div><div id="catalogue-more"></div>` : '';
  let variants = '';
  if (ui.productChosen && drug && (!ui.formChosen || expanded)) {
    if (state.specialty === 'dental') {
      const options = catalogueProducts([drug]);
      variants = `<div class="form-selection"><div class="field"><label for="productVariant">Preparat, moc i opakowanie</label><select id="productVariant" data-field="productVariant"><option value="">Wybierz konkretny wariant…</option>${options.map(row => `<option value="${esc(row.key)}" ${ui.formChosen && row.form.id === state.formId && row.pack.id === state.packageId ? 'selected' : ''}>${esc(row.form.label)} · ${esc(row.pack.label)}</option>`).join('')}</select></div><p class="small-help">Wielkości opakowań według dokumentacji. Dostępność w aptece nie jest sprawdzana.</p></div>`;
    } else if (drug.forms.length > 1) {
      variants = `<div class="form-selection"><div class="selected-label"><span>Postać i moc preparatu</span></div>${drug.forms.length <= 3 ? `<div class="form-chips">${drug.forms.map(x => `<button class="${ui.formChosen && x.id === f.id ? 'active' : ''}" data-action="form" data-value="${x.id}">${esc(x.label)}</button>`).join('')}</div>` : `<div class="field variant-select"><label for="formId">Wybierz wariant</label><select id="formId" data-field="formId"><option value="">Wybierz postać i moc…</option>${drug.forms.map(x => `<option value="${esc(x.id)}" ${ui.formChosen && x.id === f.id ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></div>`}</div>`;
    }
  }
  const reference = productReady() && isReference(f) ? `<div class="catalogue-notice reference-only">${icon('info')}<div><strong>Karta informacyjna · bez dawkowania</strong><p>${esc(f.calculationNote || f.marketStatusLabel)}</p><a href="${esc(f.sourceUrl)}" target="_blank" rel="noopener noreferrer">Otwórz źródło preparatu ↗</a></div></div>` : '';
  const custom = expanded || vet && f?.calculationBlocked && ui.productChosen ? `<button class="custom-trigger" data-action="custom">${icon('plus')}${vet && f?.calculationBlocked && ui.productChosen ? 'Wprowadź przygotowany roztwór ręcznie' : 'Nie ma preparatu? Wprowadź własny'}</button>` : '';
  return summary + picker + variants + reference + custom;
}

function customFields() {
  const liquid = ['suspension','solution','injection','drops'].includes(state.customForm);
  const oralMass = ['oralPaste','oralPowder','oralGel'].includes(state.customForm);
  return `<div class="custom-fields"><div class="field full"><label for="customName">Nazwa i moc preparatu</label><input id="customName" data-field="customName" value="${esc(state.customName)}" placeholder="Pełna nazwa, moc i postać" maxlength="160" autocomplete="off"></div><div class="field full"><label for="customForm">Postać leku</label><select id="customForm" data-field="customForm">${Object.entries(forms).filter(([id]) => isVeterinary() || !['oralPaste','oralPowder','oralGel'].includes(id)).map(([id,[label]]) => `<option value="${id}" ${id === state.customForm ? 'selected' : ''}>${label}</option>`).join('')}</select></div>${liquid ? `${field('customConcentration', 'Substancja w stężeniu', state.customConcentration, 'np. 400', 'mg')}${field('customVolume', 'W objętości', state.customVolume, 'np. 5', 'ml')}` : field('customStrength', oralMass ? 'Substancja w 1 g preparatu' : ['tablet','capsule'].includes(state.customForm) ? 'Moc 1 tabletki / kapsułki' : 'Substancja w 1 jednostce (opcjonalnie)', state.customStrength, oralMass ? 'Z dokumentacji produktu' : 'np. 500', oralMass ? 'mg/g' : 'mg')}${field('customPack', state.customForm === 'injection' ? 'Objętość 1 ampułki / strzykawki' : 'Wielkość opakowania', state.customPack, state.customForm === 'injection' ? 'np. 1' : 'np. 20', forms[state.customForm][1])}${state.customForm === 'injection' ? field('customContainers','Ampułek w opakowaniu',state.customContainers,'np. 10','szt.') : ''}${state.customForm === 'drops' ? field('customDrops','Kalibracja preparatu',state.customDrops,'Z ChPL','kropli/ml') : ''}${state.customForm === 'tablet' ? `<div class="field full"><label for="customFractions">Podzielność potwierdzona w ChPL</label><select id="customFractions" data-field="customFractions"><option value="1" ${state.customFractions==='1'?'selected':''}>Tylko cała tabletka / kapsułka</option><option value="1,0.5" ${state.customFractions==='1,0.5'?'selected':''}>Cała tabletka lub połowa</option><option value="1,0.25,0.5,0.75" ${state.customFractions==='1,0.25,0.5,0.75'?'selected':''}>Podział na ćwiartki</option></select></div>` : ''}${isVeterinary() ? `<div class="field full"><label for="vetRoute">Droga podania (wymagana)</label><input id="vetRoute" data-field="vetRoute" value="${esc(state.vetRoute)}" placeholder="Np. doustnie" maxlength="100" autocomplete="off" required></div>` : ''}</div><p class="small-help">${isVeterinary() ? 'Wprowadź dane z odpowiedniego źródła weterynaryjnego. Schemat i stężenie nie są dobierane automatycznie.' : 'Wprowadź dane dokładnie z ChPL.'} Dla pasty, żelu i granulatu doustnego podaj mg substancji w 1 g całego preparatu, a opakowanie w gramach preparatu. Dla kropli opakowanie podaj w liczbie kropli. Dla aerozolu — w liczbie dozowanych rozpyleń. Dla postaci „Iniekcja” ampułki / ampułkostrzykawki są jednorazowe; pozostałość po podaniu jest odrzucana.</p>`;
}
function modeOptions(f) {
  const opts = [
    ['fixed','mg','Dawka jednorazowa · mg'],
    ['perKgDay','mg/kg/d','Według masy · mg/kg/dobę'],
    ['perKgDose','mg/kg','Według masy · mg/kg/podanie'],
    ['units',f.unitLabel,`Ilość preparatu · ${f.unitLabel}/podanie`],
  ];
  return opts.map(([id,unit,label]) => `<option value="${id}" data-short-label="${esc(unit)}" ${state.doseMode === id ? 'selected' : ''}>${esc(label)}</option>`).join('');
}
const doseLabel = () => {
  const form=getForm();
  const ingredient=form?.doseBasisIngredient&&(form.ingredients?.length>1||form.activeIngredients?.length>1)?form.doseBasisIngredient:'';
  return ({fixed:ingredient?`Dawka ${ingredient} na podanie`:'Dawka jednorazowa',perKgDay:ingredient?`Dawka ${ingredient} na kg / dobę`:'Dawka na kg / dobę',perKgDose:ingredient?`Dawka ${ingredient} na kg / podanie`:'Dawka na kg / podanie',units:'Ilość na podanie'})[state.doseMode];
};
const doseUnit = () => ({ fixed:'mg', perKgDay:'mg/kg/d', perKgDose:'mg/kg', units:getForm().unitLabel }[state.doseMode]);

function dailyDoseSlot(form) {
  return supportsDailyDose(form) && !isInstruction(form) && !isReference(form)
    ? '<div id="rounding-review-slot"></div><div class="daily-dose-note" id="daily-dose-note" aria-labelledby="daily-dose-title"></div>' : '';
}

function suspensionLimitContext(form) {
  if (form.id === 'augmentin-400-57') {
    if (state.patientType === 'adult' || num(state.weight) >= 40) {
      return 'ChPL tej zawiesiny opisuje zakresy dla dzieci poniżej 40 kg; dzieciom od 40 kg wskazuje postaci lub moce stosowane u dorosłych.';
    }
    return 'Zakres stomatologiczny w aplikacji dotyczy dzieci od 2 miesięcy i poniżej 40 kg: do 45 mg amoksycyliny/kg/dobę oraz około 6,4 mg kwasu klawulanowego/kg/dobę, w 2 podaniach. Wybierz ten schemat, aby zastosować jego granicę. Większe zakresy z ChPL dotyczą innych, określonych zakażeń.';
  }
  if (form.id === 'ospamox-250' || form.id === 'ospamox-500') {
    return 'Wybierz schemat ze źródła, aby zobaczyć jego granicę dobową. ChPL amoksycyliny określa różne zakresy zależnie od wskazania i masy pacjenta.';
  }
  if (form.id === 'nystatyna-teva') {
    return 'Ilość nystatyny pokazujemy w j.m. Punkt odniesienia zależy od wybranego wskazania; ChPL nie ustanawia jednego wspólnego maksimum dobowego.';
  }
  return getSourceRegimen()
    ? 'Wybrany schemat nie określa osobnego liczbowego maksimum dobowego. Obowiązują jego dawka, częstość i warunki stosowania.'
    : 'Dla tego schematu nie określono liczbowego limitu dobowego. Zależy on od preparatu, wskazania i danych pacjenta.';
}

function updateDailyDoseNote(form,input,sourceCheck,limit) {
  const node=$('#daily-dose-note');
  if (!node) return;
  const source=getSourceRegimen();
  const manual=num(state.manualMax);
  const kind=manual>0 && limit.daily===manual ? 'manual' : 'catalogue';
  const ingredientOverride=form.activityIngredients || null;
  const roundingAssessment=assessDoseRounding(currentRoundingOptions());
  const note=ingredientDailyDose({form,drug:getDrug(),input,source:roundingValidationSource(source,roundingAssessment),sourceCheck,limit:{...limit,kind},ingredientOverride,sourceContext:isVeterinary()?regimenContext():humanContext()});
  if (!note) { node.hidden=true;return; }
  node.hidden=false;
  // A source-valid probe checks patient eligibility separately from the dose.
  // Otherwise an excessive dose would suppress its own comparison. Probe values
  // are never stored, used for daily arithmetic, or offered as a treatment.
  // Duration is deliberately independent of this daily preview.
  const previewDays=source?.fixedDays||source?.minDays||1;
  const eligibility=!source?null:isVeterinary()
    ?resolveRegimen(source,{...regimenContext(),days:previewDays})
    :resolveHumanRegimen(source,{...humanContext(),days:previewDays,
      dose:source.dose??source.doseRange?.min??null,
      frequency:source.frequency??source.frequencyOptions?.[0]??null});
  const actualCheck=source&&!isVeterinary()
    ?resolveRoundingRegimen(currentRoundingOptions(),{allowNumericOverrides:canEditSourceValues(),previewDuration:true}):null;
  const doseProblems=actualCheck&&input.dose>0&&input.frequency>0
    ?[...actualCheck.errors,...actualCheck.warnings]:[];
  const markup=dailyDoseMarkup({note,input,source,eligibility,doseProblems,roundingAssessment,modified:sourceIsModified(),
    referenceContext:{formId:form.id,patientType:state.patientType,renalStatus:state.renalStatus,crcl:humanContext().crcl},
    context:suspensionLimitContext(form),
    canChooseSource:!source&&getAvailableRegimens().length>0,
    veterinary:isVeterinary(),icon});
  const meterContext = dailyDoseMotionContext({note, form, source, specialty:state.specialty,
    patientType:state.patientType, species:state.species});
  renderDailyDoseNote(node, markup, meterContext);
  return note;
}

function updateSourceEditNotice() {
  const slot=$('#source-edit-note');
  if (!slot || !canEditSourceValues()) return;
  const modified=sourceIsModified();
  const markup=sourceEditMarkup(getSourceRegimen(),state,doseUnit(),assessDoseRounding(currentRoundingOptions()));
  if (slot.innerHTML!==markup) slot.innerHTML=markup;
  if ($('#regimen-provenance')) $('#regimen-provenance').textContent=modified?'Zmodyfikowany':'Ze źródła';
  const confirmation=$('#confirmed + span');
  if (confirmation) confirmation.textContent=modified
    ? 'Potwierdzam jako lekarz zmodyfikowane dawkowanie, jego zgodność z pacjentem i dodatkowe zalecenia. Sprawdziłem odstępstwa od źródła.'
    : 'Potwierdzam dobór preparatu i schemat w aktualnej dokumentacji dla tego pacjenta.';
}

function currentTabletDoseChoices() {
  const form=getForm();
  if(!form||!productReady())return [];
  const limit=applicableLimit(form);
  return tabletDoseChoices(form,{doseMode:state.doseMode,source:getSourceRegimen(),allowFixedSource:canEditSourceValues(),frequency:num(state.frequency),maxSingleMg:limit.single,maxDailyMg:limit.daily});
}
function currentLiquidDoseView() {
  const options={source:getSourceRegimen(),doseMode:state.doseMode,veterinary:isVeterinary()};
  if(!supportsLiquidDoseView(getForm(),options))return 'volume';
  return ui.liquidDoseView || defaultLiquidDoseView(getForm(),options);
}
function currentLiquidDoseChoices() {
  const form=getForm();
  if(!form||!productReady())return [];
  const source=getSourceRegimen(),limit=applicableLimit(form,{includeSource:false});
  const eligibility=source&&!isVeterinary()?resolveHumanRegimen(source,{...humanContext(),
    days:source.fixedDays||source.minDays||1,dose:source.dose??source.doseRange?.min??null,
    frequency:source.frequency??source.frequencyOptions?.[0]??null}):null;
  return liquidDoseChoices(form,{doseMode:state.doseMode,weight:num(state.weight),frequency:num(state.frequency),
    source,maxSingleMg:limit.single,maxDailyMg:limit.daily,roundingStep:currentRoundingStep(),veterinary:isVeterinary(),eligibility,
    roundingContext:currentRoundingOptions(),view:currentLiquidDoseView(),roundDoseChoices:state.roundingMode!=='off'});
}
function liquidDoseButtons() {
  return `<div class="liquid-dose-slot">${liquidDoseChoicesMarkup(currentLiquidDoseChoices(),{dose:num(state.dose),unit:doseUnit(),basis:getForm()?.doseBasisIngredient})}</div>`;
}
function updateLiquidDoseButtons() {
  const slot=$('.liquid-dose-slot');if(!slot)return;
  const markup=liquidDoseChoicesMarkup(currentLiquidDoseChoices(),{dose:num(state.dose),unit:doseUnit(),basis:getForm()?.doseBasisIngredient});
  if(slot.innerHTML!==markup){
    const focused=slot.contains(document.activeElement)?document.activeElement:null;
    const action=focused?.dataset.action,value=focused?.dataset.value;
    const toolsOpen = slot.querySelector('.liquid-dose-tools')?.open;
    slot.innerHTML=markup;
    const tools = slot.querySelector('.liquid-dose-tools');
    if (toolsOpen && tools) tools.open = true;
    if(action&&value)Array.from(slot.querySelectorAll('button[data-action]:not(:disabled)'))
      .find(button=>button.dataset.action===action&&button.dataset.value===value)?.focus({preventScroll:true});
  }
}
function prefillSourceTabletDose() {
  // One-time convenience within an explicitly selected source range, never a weight-based dose.
  if(state.dose!==''||isVeterinary()||state.custom||!getSourceRegimen()?.doseRange||getSourceRegimen()?.lockSourceValues)return;
  const whole=currentTabletDoseChoices().find(choice=>choice.tablets===1&&choice.withinLimits);
  if(whole)state.dose=String(whole.value);
}
const tabletChoiceLabel = choice => `${choice.tablets===0.5?'½':choice.tablets} ${getForm()?.unitLabel||'tabl.'}`;
const tabletChoiceSelected = choice => choice.allowed&&num(state.dose)===choice.value;
function tabletCanSplitInHalf() {
  const fractions=getForm()?.allowedFractions;
  return Array.isArray(fractions)&&fractions.includes(0.5);
}
function tabletAmountIcon(tablets, splittable=tabletCanSplitInHalf()) {
  const whole = (x,y) => `<rect x="${x}" y="${y}" width="32" height="12" rx="6" fill="currentColor" fill-opacity=".12"/>${splittable?`<path d="M${x+16} ${y+3}v6"/>`:''}`;
  const shape = tablets===0.5
    ? '<path d="M32 10H22a6 6 0 0 0 0 12h10l-1.5-3 3-3-3-3 1.5-3Z" fill="currentColor" fill-opacity=".12"/>'
    : tablets===2 ? whole(2,1)+whole(14,19) : whole(8,10);
  return `<svg class="tablet-dose-icon" data-splittable="${splittable}" viewBox="0 0 48 32" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${shape}</svg>`;
}
function tabletChoiceReason(choice) {
  if(choice.reason==='Brak podziału na połowy')return getForm()?.unitLabel==='kaps.'?'Tylko w całości':'Brak podziału';
  return choice.reason;
}
function tabletChoiceDetail(choice) {
  const warning=choice.warnings.find(item=>item.message===choice.reason);
  if(!warning)return '';
  if(warning.limit)return `${n(warning.actual,6)} ${warning.unit} · limit ${n(warning.limit,6)}`;
  const source=getSourceRegimen(),range=source?.doseRange;
  if(range)return `Zakres: ${n(range.min,6)}–${n(range.max,6)} ${doseUnit()}`;
  if(source?.dose)return `Źródło: ${n(source.dose,6)} ${doseUnit()}`;
  return '';
}
function tabletChoiceTitle(choice) {
  return [tabletChoiceReason(choice),tabletChoiceDetail(choice)].filter(Boolean).join(' · ')
    ||`${tabletChoiceLabel(choice)} = ${n(choice.mg,6)} mg`;
}
function tabletDoseButtons() {
  return `<div class="tablet-dose-slot">${tabletDoseChoicesMarkup(currentTabletDoseChoices())}</div>`;
}
function tabletDoseChoicesMarkup(choices) {
  if(!choices.length)return '';
  return `<div class="tablet-dose-choices" role="group" aria-label="Dawka jednorazowa według liczby ${getForm()?.unitLabel==='kaps.'?'kapsułek':'tabletek'}">${choices.map(choice=>`<button type="button" class="tablet-dose-choice ${tabletChoiceSelected(choice)?'active':''} ${choice.severity?'tablet-dose-'+choice.severity:''}" data-action="tablet-dose" data-value="${choice.tablets}" aria-pressed="${tabletChoiceSelected(choice)}" ${choice.allowed?'':'disabled'} title="${esc(tabletChoiceTitle(choice))}">${tabletAmountIcon(choice.tablets)}<strong><span class="tablet-dose-amount">${n(choice.mg,6)}</span> <small>mg</small></strong><span>${esc(tabletChoiceLabel(choice))}</span><small class="tablet-dose-reason">${esc(tabletChoiceReason(choice))}</small><small class="tablet-dose-detail">${esc(tabletChoiceDetail(choice))}</small></button>`).join('')}</div>`;
}
function updateTabletDoseButtons() {
  const slot=document.querySelector('.tablet-dose-slot');
  if(!slot)return;
  const choices=currentTabletDoseChoices();
  const buttons=slot.querySelectorAll('[data-action="tablet-dose"]');
  if(buttons.length!==choices.length){slot.innerHTML=tabletDoseChoicesMarkup(choices);return;}
  const splittable=tabletCanSplitInHalf();
  buttons.forEach(button=>{
    const choice=choices.find(item=>item.tablets===num(button.dataset.value));
    if(!choice){button.disabled=true;return;}
    button.disabled=!choice.allowed;
    button.classList.toggle('active',tabletChoiceSelected(choice));
    button.classList.toggle('tablet-dose-critical',choice.severity==='critical');
    button.classList.toggle('tablet-dose-warning',choice.severity==='warning');
    button.setAttribute('aria-pressed',String(tabletChoiceSelected(choice)));
    button.title=tabletChoiceTitle(choice);
    button.querySelector('.tablet-dose-amount').textContent=n(choice.mg,6);
    button.querySelector('.tablet-dose-reason').textContent=tabletChoiceReason(choice);
    button.querySelector('.tablet-dose-detail').textContent=tabletChoiceDetail(choice);
    const doseIcon=button.querySelector('.tablet-dose-icon');
    if(doseIcon&&doseIcon.dataset.splittable!==String(splittable))doseIcon.outerHTML=tabletAmountIcon(choice.tablets,splittable);
  });
}

function highlightedSearchText(value) {
  return highlightSegments(value, state.search).map(part => part.matched
    ? `<strong class="search-match">${esc(part.text)}</strong>` : esc(part.text)).join('');
}
function productSearchHit(row) {
  const substance = row.drug.substanceLabel || row.drug.substance || '';
  const visibleText = new Set([row.form.label, row.pack.label, substance]);
  const details = searchMatchDetails(row.drug, state.search, row.form, row.pack)
    .filter(detail => !visibleText.has(detail.text));
  const explanation = details.length ? `<span class="search-explanation"><span class="search-explanation-label">Pasuje:</span> ${details.map(detail => highlightedSearchText(detail.text)).join(' · ')}</span>` : '';
  return `<button class="drug-card product-hit" data-action="product" data-value="${esc(row.key)}"><span class="drug-icon">${icon(row.form.form === 'tablet' ? 'pill' : 'bottle')}</span><span class="product-hit-copy"><span class="drug-name">${highlightedSearchText(row.form.label)}</span><span class="product-pack">${highlightedSearchText(row.pack.label)}</span><span class="drug-description">${highlightedSearchText(substance)}${isReference(row.form) ? ' · karta informacyjna' : productKindLabel(row.form) ? ` · ${esc(productKindLabel(row.form))}` : ''}</span>${explanation}</span><span class="product-hit-arrow">${icon(isReference(row.form) ? 'book' : 'arrow')}</span></button>`;
}

function renderDrugs() {
  catalogueMotion.cancel();
  $('.calculator-grid')?.classList.toggle('catalogue-browsing', catalogueExpanded());
  const node = $('#drug-list'); if (!node) return;
  const query = normalize(state.search);
  node.classList.toggle('exact-products', !!query);
  if (query) {
    const products = searchProducts(getCatalogue().filter(d => state.category === 'all' || d.category === state.category), state.search);
    const shown = products.slice(0,ui.showAll ? products.length : 8);
    node.hidden = false;
    $('#favorites-inline').innerHTML = '';
    $('#catalogue-heading').textContent = `${products.length} ${variantUnit(products.length)} · preparat, moc i opakowanie`;
    node.innerHTML = shown.length ? shown.map(productSearchHit).join('') : '<div class="empty-search">Nie znaleziono takiego wariantu.<br>Wpisz nazwę, substancję lub moc.</div>';
    $('#catalogue-more').innerHTML = products.length > 8 ? `<button class="show-more" data-action="browse-catalogue" aria-expanded="${ui.showAll}">${ui.showAll ? 'Pokaż mniej' : `Pozostałe warianty (${products.length - 8})`} ${icon('down')}</button>` : '';
    return;
  }
  const filtering = !!query || state.category !== 'all' || state.routeFilter !== 'all';
  const list = getCatalogue().filter(d => (state.category === 'all' || d.category === state.category) && normalize([d.name,d.substance,d.substanceLabel,...d.searchTerms,...d.forms.flatMap(f => [f.label,f.routeLabel])].join(' ')).includes(query));
  const favorites = !filtering && !ui.showAll ? visibleFavorites() : [];
  $('#favorites-inline').innerHTML = favorites.length ? `<div class="catalogue-heading"><span>${icon('star')} Twoje ulubione</span>${favorites.length > 4 ? '<button class="text-button" data-action="favorites">Wszystkie ulubione</button>' : ''}</div><div class="favorite-shortcuts">${favorites.slice(0,4).map(d => `<button data-action="favorite-select" data-value="${esc(d.id)}"><strong>${esc(d.name)}</strong><small>${d.forms.length === 1 ? esc(d.forms[0].label) : `${d.forms.length} warianty`}</small></button>`).join('')}</div>` : '';
  const shown = favorites.length ? [] : list.slice(0, filtering || ui.showAll ? list.length : 6);
  node.hidden = favorites.length > 0;
  $('#catalogue-heading').textContent = favorites.length ? '' : filtering ? `${list.length} ${list.length === 1 ? 'wynik' : list.length % 10 >= 2 && list.length % 10 <= 4 && (list.length % 100 < 12 || list.length % 100 > 14) ? 'wyniki' : 'wyników'}` : list.length && list.every(d => d.forms.every(f => f.calculationBlocked)) ? 'Karty informacyjne' : 'Katalog preparatów';
  node.innerHTML = shown.length ? shown.map(d => `<button class="drug-card ${ui.productChosen && d.id === state.drugId ? 'selected' : ''}" data-action="drug" data-value="${esc(d.id)}" aria-pressed="${ui.productChosen && d.id === state.drugId}"><span class="drug-icon">${icon(d.forms[0].form === 'tablet' ? 'pill' : 'bottle')}</span><span><span class="drug-name">${esc(d.name)}</span><span class="drug-description">${esc(isVeterinary() ? d.substanceLabel || d.substance : d.forms[0].label.split(' · ')[0])} · ${isReference(d.forms[0]) ? 'karta informacyjna' : d.forms.length === 1 ? shortForm(d.forms[0]) : `${d.forms.length} warianty`}${isVeterinary() && d.forms[0].routeCode === 'iv' ? ' · dożylnie' : ''}</span></span><span class="drug-check">${ui.productChosen && d.id === state.drugId ? icon('check') : ''}</span></button>`).join('') : favorites.length ? '' : '<div class="empty-search">Nie znaleziono preparatu.<br>Zmień wyszukiwanie lub filtry.</div>';
  $('#catalogue-more').innerHTML = !filtering && (favorites.length || list.length > 6 || ui.showAll && visibleFavorites().length) ? `<button class="show-more" data-action="browse-catalogue" aria-expanded="${ui.showAll}">${ui.showAll ? 'Zwiń katalog' : favorites.length ? `Pokaż cały katalog (${list.length})` : `Pokaż wszystkie (${list.length})`} ${icon('down')}</button>` : '';
}
function shortForm(f) { return f.shortFormLabel || ({tablet:'tabletki',suspension:'zawiesina',oralPaste:'pasta doustna',oralGel:'żel doustny',oralPowder:'granulat doustny',spray:'aerozol',solution:'roztwór',gel:'żel',drops:'krople',injection:'iniekcja'})[f.form] || f.form; }
function applicableLimit(f,{includeSource=true}={}) {
  const age=isVeterinary()?num(state.age):humanAgeYears(),weight=num(state.weight);
  const humanSource = includeSource && !isVeterinary() && getSourceRegimen() ? resolveRoundingRegimen(currentRoundingOptions()) : null;
  return doseLimitsFor(f,{age,weight,manualMax:state.manualMax,sourceCheck:humanSource});
}
function makeInput(packageOverride) {
  const f=getForm(), limit=applicableLimit(f), pack=packageOverride||f.packOptions.find(p=>p.id===state.packageId)||f.packOptions[0];
  return calculationInputFor(state,f,pack,{roundingStep:currentRoundingStep(),limits:limit});
}
function updateInstructionResult(check) {
  const f=getForm(),source=getSourceRegimen(),pack=currentPackage(f),count=num(state.instructionPacks);
  const r={valid:!!source&&!!check?.valid,errors:[...(check?.errors||[])],warnings:[...(check?.warnings||[])],status:'incomplete'};
  if(count!==null && (!Number.isInteger(count)||count<=0||count>10000)) {r.valid=false;r.errors.push('Liczba opakowań musi być dodatnią liczbą całkowitą.');}
  const durationWarning=durationResultWarning(state.days,currentDurationGuidance());
  if(durationWarning&&!r.warnings.includes(durationWarning))r.warnings.push(durationWarning);
  r.status=r.valid?'warning':'incomplete';
  latest=r;
  const ds=source?instructionDosingText({source,frequency:num(state.frequency),days:num(state.days),extraInstructions:state.extraInstructions}):'';
  const instructionHeader=prescriptionPrefix(f)==='Rp.'
    ? prescriptionHeader({form:f,pack,packages:count})
    : `Preparat: ${f.label}\n${productKindLabel(f)}\nOpakowanie: ${pack.label}${count!==null?`\nIlość: ${n(count)} op. — ustalona przez lekarza`:''}`;
  latestTexts=Object.fromEntries(['full','ds'].map(mode=>[mode,r.valid?prescriptionText({mode,source,dosing:ds,header:instructionHeader}):'']));
  latestText=latestTexts[state.rxMode];
  $('#dose-value').textContent=source?'Instrukcja':'—';
  $('#dose-value').classList.add('instruction-number');
  $('#dose-unit').textContent='';
  $('#frequency-output').textContent=source?(state.frequency!==''?`${source.asNeeded?'W razie potrzeby, do ':''}${n(num(state.frequency))} × na dobę${state.days!==''?` · ${n(num(state.days))} dni`:''}`:source.professionalUse?'Procedura stomatologiczna':'Stosowanie według instrukcji źródłowej'):'Wybierz właściwy schemat';
  $('#dose-equivalent').textContent=source?.instructionText||'Instrukcja pojawi się po wyborze wskazania.';
  $('#dose-equivalent').classList.add('instruction-equivalent');
  $('#dose-meter').hidden=true;
  const badge=$('#status-badge');badge.className='status-badge';badge.innerHTML=icon('info')+(r.valid?'Instrukcja ze źródła':source?'Uzupełnij kontekst':'Wybierz schemat');
  $('#limit-text').innerHTML=`<span class="instruction-limit">${esc(source?.limitLabel||'Dla tej postaci nie wyliczamy dawki z umownej masy porcji.')}</span>`;
  $('#result-alerts').innerHTML=[...new Set(r.errors)].map(message=>`<div class="alert neutral">${icon('info')}<span>${esc(message)}</span></div>`).join('')+r.warnings.map(message=>`<div class="alert warning">${icon('info')}<span>${esc(message)}</span></div>`).join('');
  const review=[['Preparat',f.label],['Rodzaj',productKindLabel(f)||'Preparat miejscowy'],['Wskazanie',source?.indication||'Wybierz schemat'],['Sposób podania',f.routeLabel||'Według instrukcji']];
  if(source?.professionalUse||f.professionalUse)review.push(['Aplikacja','Procedura gabinetowa · wykonuje stomatolog']);
  $('#result-review').innerHTML=`<h3>Sprawdź przed skopiowaniem</h3><dl>${review.map(([key,value])=>`<div><dt>${esc(key)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;
  $('#total-units').textContent='Bez szacowania zużycia';
  $('#package-result').textContent=count!==null&&Number.isInteger(count)&&count>0?`${n(count)} op. × ${pack.label}`:pack.label;
  $('#package-description').textContent=count!==null?'Liczba opakowań wpisana przez lekarza.':'Liczbę opakowań można wpisać przy instrukcji. Nie obliczamy jej z długości paska, kropli ani liczby kieszonek.';
  $('#best-package').innerHTML='';
  if($('#selected-package'))$('#selected-package').textContent=pack.label;
  $('#rx-preview').textContent=r.valid?latestText:source?'Uzupełnij wskazane dane, aby przygotować instrukcję.':'Wybierz schemat źródłowy, aby przygotować instrukcję.';
  $('#rx-preview').classList.toggle('placeholder',!r.valid);
  const confirmed=$('#confirmed');confirmed.checked=state.confirmed;confirmed.disabled=!r.valid||state.demo;
  $('#copy-button').disabled=!r.valid||!state.confirmed||state.demo;
  $('#copy-button').innerHTML=`${icon('copy')}${state.rxMode==='ds'?'Kopiuj zalecenia':'Kopiuj zapis'}`;
  $('#result-requirements').textContent=!r.valid?'Uzupełnij kontekst i sprawdź ograniczenia.':!state.confirmed?'Potwierdź zgodność instrukcji z pacjentem i dokumentacją.':'Gotowe do skopiowania.';
  if($('#mobile-action-value'))$('#mobile-action-value').textContent=r.valid?'Instrukcja gotowa':'Sprawdź instrukcję';
  if($('#mobile-action-label'))$('#mobile-action-label').textContent='Zalecenia do dokumentacji';
}

function updateSingleDoseResult() {
  const form=getForm(),source=getSourceRegimen(),context=singleDoseContext();
  const result=resolveSingleDose(form,source,context);
  latest=result;
  latestTexts=Object.fromEntries(['full','ds'].map(mode=>[
    mode,buildSingleDoseText(getDrug(),form,source,result,context,{mode}),
  ]));
  latestText=latestTexts[state.rxMode];
  if(!result.valid)state.confirmed=false;
  updateSingleDoseView(document,{form,source,context,result,confirmed:state.confirmed,
    demo:state.demo,text:latestText,rxMode:state.rxMode,icon});
}
function updateResult() {
  try {
    updateResultContent();
    const bar = $('#mobile-action-bar');
    if (bar && latest) {
      const critical = latest.status === 'critical';
      const warning = !!$('#result .alert.warning');
      bar.dataset.status = critical ? 'critical' : warning ? 'warning' : '';
      if (critical) {
        $('#mobile-action-label').textContent = $('#result .safety-heading > span').textContent;
        $('#mobile-action-value').textContent = $('#result .status-badge').textContent;
      } else if (isSingleDose(getForm()) && !latest.valid) {
        $('#mobile-action-value').textContent = 'Uzupełnij dane';
      }
    }
  } finally {
    if($('#renal-panel'))updateRenalPanel(document,renalViewOptions());
    updateCartControls();selectMenus.refresh();patientPickers.refresh();
    if(!isSingleDose(getForm())) {
      updateDecimalRounding();updateTabletDoseButtons();updateLiquidDoseButtons();
      document.querySelectorAll('[data-action="frequency"]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.value === state.frequency));
      });
      updateSourceEditNotice();updateRoundingReview();updateDurationGuidance();
    }
  }
}
function updateResultContent() {
  if(productReady()&&isSingleDose(getForm())&&$('#single-dose-value')) {
    updateSingleDoseResult();return;
  }
  if(!productReady() || !$('#dose-value')) {
    latest=null;latestText='';latestTexts={full:'',ds:''};state.confirmed=false;
    return;
  }
  const sourceCheck=syncSourceRegimen();
  if(isInstruction(getForm())) { updateInstructionResult(sourceCheck); return; }
  const f=getForm(),input=makeInput(),roundingAssessment=sourceCheck?.rounding||null,
    r=applyRoundingPresentation(calculate(input),roundingAssessment),limit=applicableLimit(f);
  const dailyNote=updateDailyDoseNote(f,input,sourceCheck,limit);
  if(sourceCheck){r.errors.push(...sourceCheck.errors);r.warnings.push(...sourceCheck.warnings);if(!sourceCheck.valid){r.valid=false;if(r.status!=='critical')r.status='incomplete';}else if(sourceCheck.warnings.length&&r.status==='ok')r.status='warning';}
  if(sourceCheck && !isVeterinary()) {
    if(sourceCheck.maxUnitsPerDose != null && r.singleUnits > sourceCheck.maxUnitsPerDose + 1e-9) { r.errors.push('Ilość na podanie przekracza limit tego schematu.');r.valid=false;r.status='critical'; }
    if(sourceCheck.maxDailyUnits != null && r.dailyUnits > sourceCheck.maxDailyUnits + 1e-9) { r.errors.push('Dobowa ilość preparatu przekracza limit tego schematu.');r.valid=false;r.status='critical'; }
  }
  const durationWarning=durationResultWarning(state.days,currentDurationGuidance());
  if(durationWarning&&!r.warnings.includes(durationWarning)){
    r.warnings.push(durationWarning);
    if(r.status==='ok')r.status='warning';
  }
  const selectedSource=getSourceRegimen();
  const sourceApplicable=!sourceCheck||sourceCheck.valid||canEditSourceValues()&&resolveHumanRegimen(selectedSource,{
    ...humanContext(),dose:selectedSource.dose??selectedSource.doseRange?.min,
    frequency:selectedSource.frequency??selectedSource.frequencyOptions?.[0],
  }).valid;
  if(state.custom && !state.customName.trim() && r.valid){r.valid=false;r.status='incomplete';r.errors.push('Wprowadź pełną nazwę, moc i postać preparatu.');}
  if(isVeterinary() && r.valid && !f.routeLabel?.trim()){r.valid=false;r.status='incomplete';r.errors.push('Uzupełnij drogę podania preparatu.');}
  if(!isVeterinary() && f.form==='injection' && r.valid && !state.extraInstructions.trim()){r.valid=false;r.status='incomplete';r.errors.push('Uzupełnij drogę i sposób podania w szczegółach schematu.');}
  Object.assign(r,applySourceComparisonPresentation(r,{source:selectedSource,sourceCheck,note:dailyNote,modified:sourceIsModified()}));
  r.rounding=roundingAssessment;
  latest=r;
  if($('#source-dose-value')) $('#source-dose-value').textContent=state.dose !== '' ? `${n(num(state.dose),10)} ${doseUnit()}` : 'Po uzupełnieniu danych';
  if($('#source-frequency-value')) $('#source-frequency-value').textContent=state.frequency !== '' ? `${n(num(state.frequency))} × na dobę` : '—';
  const quantitiesAvailable=sourceApplicable&&!(f.doseStepUnits>0&&!r.valid);
  const hasResult=r.singleUnits!==null&&quantitiesAvailable;
  const divisions=deviceDivisions(r,f);
  $('#dose-value').textContent=hasResult?n(divisions??r.singleUnits,isVeterinary()?10:6):'—';
  $('#dose-value').classList.toggle('compact-number', $('#dose-value').textContent.length > 9);
  $('#dose-unit').textContent=divisions!==null?divisionUnit(divisions):f.unitLabel;
  const durationSummary=dosingDuration({source:selectedSource,days:input.days}).summary;
  $('#frequency-output').textContent=hasResult?`${getSourceRegimen()?.asNeeded ? 'Doraźnie, do ' : ''}${n(input.frequency)} × na dobę${durationSummary ? ` · ${durationSummary}` : ''}`:'Uzupełnij schemat podawania';
  let equivalent=hasResult?(r.singleMg!==null?`${n(r.singleMg,4)} mg${f.doseBasisIngredient?' '+f.doseBasisIngredient:''} na podanie`:`Ilość preparatu na jedno podanie`):'Dawka, częstotliwość i czas stosowania.';
  if(hasResult && f.activityIngredients?.length) equivalent=f.activityIngredients.map(i=>`${n(r.singleUnits*i.amount/i.perMl,4)} ${i.unit} ${i.name.toLowerCase()} na podanie`).join(' · ');
  if(f.ingredients && hasResult) equivalent+=` · ${n(r.singleUnits*f.ingredients[1].amountMg/f.ingredients[1].perMl,3)} mg kw. klawulanowego`;
  if(hasResult && f.activeIngredients?.length>1) equivalent+=' · '+f.activeIngredients.slice(1).map(i=>`${n(r.singleUnits*i.strengthMg,4)} mg (${i.substanceLabel})`).join(' · ');
  if(divisions!==null) equivalent+=` · około ${n(r.singleUnits,6)} ${f.unitLabel} preparatu · ${f.doseStepLabel || 'podziałka przyrządu'}`;
  if(hasResult && input.weight > 0 && r.dailyMg !== null && !isVeterinary()) equivalent+=` · ${n(r.dailyMg/input.weight,3)} mg/kg/dobę${f.doseBasisIngredient ? ` ${f.doseBasisIngredient}` : ''}`;
  $('#dose-equivalent').textContent=equivalent;
  const showStatus=!!state.regimenId||hasResult||r.status==='critical';
  const badge=$('#status-badge'); badge.className=`status-badge ${showStatus?r.status:''}`;
  badge.innerHTML=icon(r.status==='critical'?'alert':r.status==='ok'?'check':'info')+(showStatus?({ok:'Brak przekroczeń limitów',warning:'Wymaga sprawdzenia',critical:'Sprawdź schemat',incomplete:'Niepełna ocena'})[r.status]:'Oczekuje na dane');
  if(r.sourceComparison&&r.status==='ok')badge.innerHTML=icon('info')+'Zgodność liczbowa ze schematem';
  if(roundingAssessment?.state==='rule'&&r.valid&&!r.warnings.length){badge.innerHTML=icon('info')+roundingAssessment.label;badge.classList.add('rounding-rule');}
  else if(roundingAssessment&&roundingAssessment.state!=='rule'&&r.status!=='critical'){badge.innerHTML=icon('info')+(roundingAssessment.state==='reviewed'?'Zaokrąglenie ocenione':'Zaokrąglenie do oceny');badge.classList.add('rounding-'+roundingAssessment.state);}
  const meter=$('#dose-meter');meter.className=`dose-meter ${r.status}`;
  const comparison=r.sourceComparison;
  const meterRatio=r.maxRatio??comparison?.ratio??null;
  meter.hidden=meterRatio===null;
  meter.firstElementChild.style.width=meterRatio!==null?`${Math.min(100,Math.max(0,meterRatio*100))}%`:'0%';
  $('#limit-text').innerHTML=`<span>${comparison?`${n(comparison.daily,3)} ${esc(comparison.unit)} / dobę`:quantitiesAvailable&&r.dailyMg!==null?`${n(r.dailyMg,3)} mg / dobę`:quantitiesAvailable&&r.dailyUnits!==null?`${n(r.dailyUnits,3)} ${esc(f.unitLabel)} / dobę`:'Dawka dobowa'}</span><span>${limit.daily!==null?`limit ${n(limit.daily)} mg/dobę${sourceCheck?.maxDailyMgPerKg ? ` · ${n(sourceCheck.maxDailyMgPerKg)} mg/kg/dobę` : ''}`:sourceCheck?.maxDailyUnits ? `limit ${n(sourceCheck.maxDailyUnits)} ${esc(f.unitLabel)}/dobę`:comparison?`${n(comparison.referenceDaily,3)} ${esc(comparison.unit)}/dobę · ${esc(comparison.label)}`:'Brak liczbowego limitu'}</span>`;
  $('#limit-text').title=limit.daily!==null?limit.label:comparison?'Punkt odniesienia dla wybranego schematu; nie jest uniwersalnym maksimum.':'Brak limitu nie oznacza potwierdzenia bezpieczeństwa.';
  const started=!!state.regimenId||f.calculationBlocked||r.status==='critical'||state.dose!==''||state.frequency!==''||state.days!=='';
  const missingPatientIssues=(sourceCheck?.issues||[]).filter(issue=>issue.kind==='missing');
  const missingPatientMessages=new Set(missingPatientIssues.map(issue=>issue.message));
  const missingPatientStatus=missingPatientIssues.length?clinicalStatusMarkup(dailyDosePresentationModel({
    source:selectedSource,eligibility:{valid:false,issues:missingPatientIssues,errors:[...missingPatientMessages]}})):'';
  let messages=[...resultErrorMessages(r,{sourceCheck,limitOrigins:limit.origins}).filter(t=>!missingPatientMessages.has(t)).map(t=>[t,r.status==='critical'?'critical':'neutral']),...r.warnings.map(t=>[t,'warning']),...(r.notices||[]).filter(item=>item.sourceComparison===true).map(item=>[item.message,'neutral'])];
  if(hasResult && f.unmodelledShelfLifeMonths && input.days>180)messages.push([`Po otwarciu preparat zachowuje trwałość przez ${f.unmodelledShelfLifeMonths} miesięcy. Wyliczenie opakowań opiera się na pojemności; przy tej długości terapii trzeba je sprawdzić z datami otwarcia i ważności.`, 'warning']);
  const pack=f.packOptions.find(p=>p.id===state.packageId)||f.packOptions[0];
  if($('#selected-package')) $('#selected-package').textContent=pack.label;
  if(hasResult && pack.estimated)messages.push(['Wydajność opakowania jest szacunkowa. Uwzględnij przygotowanie pompki.','warning']);
  if(state.demo)messages.unshift(['Przykład arytmetyczny. Kopiowanie wyłączone — rozpocznij od „Nowy pacjent”.','neutral']);
  if(sourceCheck?.limitLabel) messages.push([sourceCheck.limitLabel,'neutral']);
  if(roundingAssessment?.state==='reviewed')messages.push([roundingAuditText(roundingAssessment),'rounding-reviewed']);
  messages=messages.filter(([message],index)=>messages.findIndex(([other])=>other===message)===index);
  $('#result-alerts').innerHTML=started?missingPatientStatus+messages.map(([m,c])=>`<div class="alert ${c}">${icon(c==='critical'?'alert':'info')}<span>${esc(m)}</span></div>`).join(''):'';
  $('#total-units').textContent=quantitiesAvailable&&r.totalUnits!==null?`${n(r.totalUnits,4)} ${f.unitLabel}`:'—';
  $('#package-result').textContent=quantitiesAvailable&&r.packages!==null?`${getSourceRegimen()?.asNeeded ? 'Do ' : ''}${n(r.packages)} op. × ${pack.label}`:'— opakowań';
  $('#package-description').textContent=quantitiesAvailable&&r.leftoverUnits!==null?`${n(r.leftoverUnits,4)} ${f.unitLabel} nadmiaru${r.expiryWasteUnits>0?` · w tym ${n(r.expiryWasteUnits,3)} ${f.unitLabel} po terminie przydatności`:''}`:'';
  if(quantitiesAvailable&&r.packages!==null) $('#package-description').textContent+=' '+supplyNote(r,f);
  const alternatives=(quantitiesAvailable?f.packOptions:[]).map(p=>({p,r:calculate(makeInput(p))})).filter(x=>x.r.valid).sort((a,b)=>a.r.leftoverUnits-b.r.leftoverUnits||a.r.packages-b.r.packages);
  const best=alternatives[0];
  $('#best-package').innerHTML=best && best.p.id!==state.packageId && !state.custom?`<button class="best-package" data-action="best-package" data-value="${esc(best.p.id)}">${icon('arrow')}Mniej nadmiaru / opakowań: ${n(best.r.packages)} × ${esc(best.p.label)}</button>`:'';
  latestTexts=Object.fromEntries(['full','ds'].map(mode=>[mode,r.valid?prescription(r,f,input,mode):'']));
  latestText=latestTexts[state.rxMode];
  const preview=$('#rx-preview'); preview.classList.toggle('placeholder',!r.valid);
  preview.textContent=f.calculationBlocked?'Koncentrat wymaga przygotowania. Ta karta nie generuje dawkowania do podania.':r.valid?latestText:(hasResult||(sourceCheck&&!sourceCheck.valid)||r.status==='critical'?'Zapis będzie dostępny po usunięciu wskazanych niezgodności.':'Wprowadź dawkę, częstotliwość i czas stosowania, aby przygotować zapis.');
  $('#copy-button').disabled=!r.valid||!state.confirmed||state.demo;
  $('#copy-button').innerHTML=`${icon('copy')}${state.rxMode==='ds'?'Kopiuj zalecenia':'Kopiuj zapis'}`;
  const confirmed=$('#confirmed');confirmed.checked=state.confirmed;confirmed.disabled=!r.valid||state.demo;
  const source=getSourceRegimen();
  const review=[['Preparat',state.custom?state.customName||'Uzupełnij nazwę':f.label],['Droga podania',f.routeLabel||(!isVeterinary()&&f.form==='injection'?state.extraInstructions:'Według schematu lekarza')]];
  if(isVeterinary())review.unshift(['Pacjent',`${getAnimal()?.label||'—'} · ${state.weight!==''?`${n(num(state.weight),6)} kg`:'uzupełnij masę'}`]);
  else if(state.age!==''||state.weight!=='')review.push(['Pacjent',[state.age!==''?`${n(num(state.age))} ${({years:'lat',months:'mies.',days:'dni'})[state.humanAgeUnit]}`:'',state.weight!==''?`${n(num(state.weight),6)} kg`:''].filter(Boolean).join(' · ')]);
  if(isVeterinary()&&state.age!=='')review.push(['Wiek',`${n(num(state.age),6)} ${ageUnitLabel()}`]);
  if(source) {
    review.push([sourceIsModified()?'Źródło odniesienia':'Wskazanie i schemat',[source.indication,source.phaseLabel].filter(Boolean).join(' · ')]);
    if(sourceIsModified())review.push(['Schemat','Zmodyfikowany przez użytkownika'],['Wpisane wartości',`${n(input.dose,6)} ${doseUnit()} · ${n(input.frequency)} × na dobę`]);
  }
  else {
    const awaitingSource = !ui.manualRegimen && getAvailableRegimens().length && !supportsLiquidChoices(f,isVeterinary());
    review.push(['Schemat', awaitingSource ? (isVeterinary() ? 'Wybierz wskazanie i etap' : 'Wybierz wskazanie i schemat') : 'Tryb ręczny']);
  }
  if(f.requiresFoodChainExclusion||source?.requiresFoodChainExclusion)review.push(['Paszport',({excluded:'Wykluczony z uboju',notExcluded:'Niewykluczony z uboju',unknown:'Do sprawdzenia'})[state.foodChainStatus]]);
  $('#result-review').innerHTML=`<h3>Sprawdź przed skopiowaniem</h3><dl>${review.map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  $('#result-requirements').textContent=state.demo?'Przykład · kopiowanie wyłączone.':!r.valid?'Uzupełnij dane i usuń wskazane niezgodności.':!state.confirmed?'Potwierdź schemat powyżej, aby skopiować.':'Gotowe do wklejenia w systemie gabinetowym.';
  $('#mobile-action-label').textContent=r.valid?$('#frequency-output').textContent:started?'Sprawdź dane':'Na jedno podanie';
  $('#mobile-action-value').textContent=`${r.valid?$('#dose-value').textContent:'—'} ${$('#dose-unit').textContent}`;

}
function prescription(r,f,input,mode=state.rxMode) {
  if(isSingleDose(f))return '';
  const unit=f.unitLabel==='rozp.'?'rozpyleń':f.unitLabel;
  const source=getSourceRegimen();
  const divisions=deviceDivisions(r,f);
  const amount=divisions!==null?`${n(divisions)} ${divisions===1?'działkę':divisionUnit(divisions)} strzykawki (około ${n(r.singleUnits,6)} ${unit} preparatu)`:`${n(r.singleUnits,isVeterinary()?10:6)} ${unit}`;
  let ds=isVeterinary()?`D.S. Stosować ${amount}${f.routeLabel?' '+f.routeLabel:''}, ${n(input.frequency)} ${input.frequency===1?'raz':'razy'} na dobę${dosingDuration({source,days:input.days}).dosingSuffix}.`:humanDosingText({source,sourceModified:sourceIsModified(),amount,route:f.routeLabel,frequency:input.frequency,days:input.days,effectiveDailyLimit:input.maxDailyMg,extraInstructions:state.extraInstructions});
  if(divisions!==null && f.doseStepLabel) ds+=` Kalibracja: ${f.doseStepLabel}.`;
  if(isVeterinary()&&source?.administration) ds+=' '+source.administration;
  if(isVeterinary()&&state.extraInstructions.trim()) ds+=' '+state.extraInstructions.trim();
  const veterinaryContext=isVeterinary()?`Gatunek: ${getAnimal()?.label || '—'}. Masa ciała: ${n(input.weight,6)} kg.${f.requiresFoodChainExclusion?' Status w paszporcie: wykluczony z uboju do spożycia przez ludzi.':''}`:'';
  const name=state.custom?state.customName.trim():`${getDrug().substance}\n${f.label}`;
  const pack=f.packOptions.find(p=>p.id===state.packageId)||f.packOptions[0];
  const header=prescriptionHeader({form:f,name,pack,packages:r.packages,veterinary:isVeterinary()})+`${source?.asNeeded?'\nZapas odpowiada maksymalnemu planowanemu zużyciu doraźnemu.':''}${supplyNote(r,f)?'\nZapas: '+supplyNote(r,f):''}`;
  const text=prescriptionText({mode,header,dosing:ds,source,veterinaryContext});
  const rounding=!isVeterinary()?assessDoseRounding(currentRoundingOptions()):null;
  // Rule provenance lives in the inline details and immutable cart snapshot.
  const audit=rounding?.state==='reviewed'?roundingAuditText(rounding):'';
  return text+(audit&&mode!=='ds'?'\n\n'+audit:'');
}
function dirty() { cancelCartFeedback();state.confirmed=false;roundingReview=null;cartFeedback=''; }
function updateDecimalRounding() {
  const mode=$('#roundingMode'),places=$('#roundingPlaces'),preview=$('#rounding-preview');
  if(!mode||!places||!preview)return;
  mode.value=normalizeRoundingMode(state.roundingMode);
  const custom=mode.value==='custom'&&supportsDecimalRounding(getForm(),getSourceRegimen());
  $('#rounding-custom-controls').hidden=!custom;
  places.disabled=!custom;
  places.value=String(normalizeDecimalPlaces(state.roundingPlaces,1));
  const suffix=$('#rounding-places-label');
  if(suffix)suffix.textContent=places.value==='1'?'miejsca':'miejsc';
  const r=latest,unit=getForm()?.unitLabel||'',details=$('#rounding-details'),content=$('#rounding-details-content');
  details.hidden=true;
  content.textContent='';
  if(!Number.isFinite(r?.theoreticalUnits)){preview.textContent='';return;}
  const assessment=r.rounding;
  if(assessment?.state==='rule') {
    preview.textContent=`${n(r.singleUnits,3)} ${unit} · według reguły`;
    details.hidden=false;
    content.innerHTML=`<p>${esc(`${n(assessment.referenceMl,6)} → ${n(assessment.ml,3)} ${unit} · +${n(assessment.deltaPercent,2)}%. Amoksycylina: ${n(assessment.referenceSingleMg)} → ${n(assessment.singleMg)} mg; kwas klawulanowy: ${n(assessment.companionSingleMg,3)} mg na podanie.`)}</p><p>Reguła dotyczy wybranego przeliczenia 875 mg dla dorosłego ≥40 kg z trudnością połykania tabletek. Nie zmienia częstotliwości ani czasu leczenia. Dobór schematu potwierdza lekarz.</p><p>${(assessment.policy?.evidence||[]).map(source=>`<a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.label)}</a>`).join(' · ')}</p>`;
    return;
  }
  if(mode.value==='auto') {
    preview.textContent=assessment?.state==='blocked'?'Sprawdź ograniczenia':'Brak reguły';
    details.hidden=false;
    content.textContent=assessment?.state==='blocked'
      ?'Reguła 11 ml jest rozpoznana, ale wskazane ograniczenia uniemożliwiają jej zastosowanie. Zapis pozostaje zablokowany.'
      :'Dla tych danych nie ma automatycznej reguły. Ilość pozostaje wyliczona z wpisanej dawki. Własną precyzję można wybrać w trybie „Własne”.';
    return;
  }
  if(mode.value==='off'){preview.textContent='';return;}
  if(!Number.isFinite(r.singleUnits)||r.singleUnits<=0){
    preview.textContent='Zwiększ precyzję';
    details.hidden=false;
    content.textContent='Wybrane zaokrąglenie nie daje dodatniej ilości do podania. Zwiększ liczbę miejsc po przecinku.';
    return;
  }
  const change=r.roundingDifferencePercent;
  preview.textContent=`${n(r.singleUnits,3)} ${unit}`;
  details.hidden=false;
  content.textContent=`${n(r.theoreticalUnits,10)} → ${n(r.singleUnits,3)} ${unit}`
    +(Number.isFinite(change)&&Math.abs(change)>1e-9?` · ${change>0?'+':''}${n(change,3)}%. Własna precyzja wymaga oceny zmiany dawki.`:' · bez zmiany ilości.');
}
function cartPatientLabel() {
  const parts=[isVeterinary()?getAnimal()?.label||'Zwierzę':state.patientType==='child'?'Dziecko':'Dorosły'];
  if(state.weight!=='')parts.push(`${n(num(state.weight),6)} kg`);
  if(state.age!=='')parts.push(`${n(num(state.age),6)} ${isVeterinary()?ageUnitLabel():({years:'lat',months:'mies.',days:'dni'})[state.humanAgeUnit]}`);
  return parts.join(' · ');
}
function updateCartControls() {
  document.querySelectorAll('[data-cart-count]').forEach(el=>{el.textContent=String(prescriptionCart.items.length);});
  document.querySelectorAll('[data-action="cart-open"]').forEach(el=>{
    el.setAttribute('aria-label',`Koszyk recepty · ${prescriptionCart.items.length} pozycji`);
  });
  const add=$('#cart-add');
  if(add){
    add.disabled=!productReady()||!latest?.valid||!state.confirmed||state.demo||!latestTexts.full||!latestTexts.ds;
    add.innerHTML=icon('cart')+(editingCartId?'Zapisz zmiany w koszyku':'Dodaj do koszyka');
  }
  const editing=$('#cart-editing-note');
  if(editing){
    const item=prescriptionCart.items.find(row=>row.id===editingCartId);
    editing.hidden=!item;
    editing.textContent=item?`Edytujesz pozycję koszyka: ${item.label}. Zapisz zmiany po sprawdzeniu wyniku.`:'';
  }
  const feedback=$('#cart-add-feedback');
  if(feedback)feedback.innerHTML=cartFeedback?`${esc(cartFeedback)} <button data-action="cart-next">Dodaj kolejny preparat</button> · <button data-action="cart-open">Otwórz koszyk</button>`:'';
}
function completeCartAge() {
  prescriptionCart=completePrescriptionCartAge(prescriptionCart,state,{revalidate:revalidatePrescriptionAge}).cart;
}
function cartDialog(notice='') {
  completeCartAge();
  const output=prescriptionCartText(prescriptionCart,state,{mode:cartMode});
  const assessment=assessPrescriptionCart(prescriptionCart,state);
  openDialog('Koszyk recepty',prescriptionCartMarkup({
    items:prescriptionCart.items,patientLabel:cartPatientLabel(),staleIds:assessment.staleIds,
    mode:cartMode,text:output.text,canCopy:output.ok,editingId:editingCartId,
    notice:notice||assessment.reasons.filter(message=>message!=='Koszyk jest pusty.').join(' '),demo:state.demo,
  }),{cart:true});
}
function addToPrescriptionCart() {
  if(!productReady()||!latest?.valid||!state.confirmed||state.demo||!latestTexts.full||!latestTexts.ds)return;
  completeCartAge();
  const f=getForm(),pack=currentPackage(f),source=getSourceRegimen(),asNeeded=source?.asNeeded===true;
  const singleDose=isSingleDose(f);
  const summary=singleDose?[
    `${formatSingleDoseNumber(latest.doseMicrograms)} µg (${formatSingleDoseNumber(latest.volumeMl)} ml) jednorazowo`,
    source?.phaseLabel,
    `${formatSingleDoseNumber(latest.containersNeeded)} amp. × ${formatSingleDoseNumber(latest.containerMl)} ml`,
  ].filter(Boolean).join(' · '):[isInstruction(f)?'Instrukcja stosowania':`${n(latest.singleUnits,10)} ${f.unitLabel} na podanie`,
    state.frequency!==''?`${asNeeded?'Doraźnie, do ':''}${n(num(state.frequency))} × na dobę`:'',
    dosingDuration({source:getSourceRegimen(),days:num(state.days)}).summary,
    isInstruction(f)?(state.instructionPacks!==''?`${state.instructionPacks} op. × ${pack.label}`:pack.label):`${asNeeded?'Do ':''}${n(latest.packages)} op. × ${pack.label}`,
  ].filter(Boolean).join(' · ');
  const calculation=singleDose?{
    calculationMode:'single-dose',doseMicrograms:latest.doseMicrograms,
    activeDrugMicrograms:latest.activeDrugMicrograms,volumeMl:latest.volumeMl,
    containersNeeded:latest.containersNeeded,containerMl:latest.containerMl,
    volumeWasteMl:latest.volumeWasteMl,concentrationMicrogramsPerMl:latest.concentrationMicrogramsPerMl,
    sourceId:latest.sourceId,packId:latest.packId,contextKey:latest.contextKey,
    containersPerPack:pack.containersPerPack,packageVolumeMl:pack.quantity,
  }:{singleUnits:latest.singleUnits,singleMg:latest.singleMg,dailyMg:latest.dailyMg,
    totalUnits:latest.totalUnits,packages:latest.packages,packageSize:pack.quantity};
  const saved=savePrescriptionItem(prescriptionCart,{
    snapshot:{...state,roundingPolicy:latest.rounding?.state==='rule'?latest.rounding.policy:null,calculation,
      validationModel:{form:f,source:source||null}},
    label:f.label,summary,texts:{...latestTexts},
    valid:latest.valid,confirmed:state.confirmed,demo:state.demo,
  },{replaceId:editingCartId});
  if(!saved.ok){cartDialog(saved.message);return;}
  prescriptionCart=saved.cart;
  editingCartId=null;
  cartFeedback=saved.updated?'Zmiany zapisane w koszyku.':'Dodano do koszyka.';
  updateCartControls();
  playCartFeedback({source:$('#cart-add'),updated:saved.updated});
}
function nextCartProduct() {
  $('#dialog').close();
  editingCartId=null;cartFeedback='';
  resetRegimen();resetProductView();
  state.search='';state.category='all';state.routeFilter='all';
  render();viewportLayout.showStart();
  $('#search')?.focus({preventScroll:true});
}
function editCartItem(id) {
  const item=prescriptionCart.items.find(row=>row.id===id);
  if(!item)return;
  const edit=preparePrescriptionEdit(item,state);
  if(!edit.ok){cartDialog(edit.message);return;}
  const {roundingPolicy,calculation,validationModel,...medicationState}=edit.state;
  Object.assign(state,medicationState,{search:'',category:'all',routeFilter:'all',
    roundingMode:normalizeRoundingMode(medicationState.roundingMode,medicationState.roundDoses?'custom':'off')});
  editingCartId=id;cartFeedback='';roundingReview=null;
  Object.assign(ui,{productChosen:true,formChosen:true,productExpanded:false,filtersOpen:false,
    showAll:false,manualRegimen:!state.regimenId,regimenExpanded:false,sourceDetailsOpen:false,
    advancedOpen:false,liquidDoseView:null});
  $('#dialog').close();render();
  $('#regimen-title')?.scrollIntoView({block:'start',behavior:'smooth'});
}
const copyRequests = new WeakMap();
async function copyPreparedText({text,button,feedback,container,label,successMessage,isCurrent=()=>true,onManualCopy,onStale,preferSelection=false}) {
  if (!button || copyRequests.get(button)?.isCurrent()) return;
  const request={isCurrent:()=>button.isConnected&&isCurrent()};
  copyRequests.set(button,request);
  const current=()=>copyRequests.get(button)===request&&request.isCurrent();
  button.disabled=true;
  button.setAttribute('aria-busy','true');
  button.textContent='Kopiowanie…';
  if(feedback){feedback.textContent='';delete feedback.dataset.state;}
  try {
    const copied=await copyText(text,{container,preferSelection,isCurrent:current});
    if(!current())return;
    button.disabled=false;
    button.textContent=copied?'Skopiowano':label;
    if(copied){
      if(feedback){feedback.dataset.state='success';feedback.textContent=successMessage;}
      else toast(successMessage);
    } else if(onManualCopy) onManualCopy();
    else if(feedback){feedback.dataset.state='manual';feedback.textContent='Nie skopiowano automatycznie. Przytrzymaj tekst i wybierz „Kopiuj” lub użyj Ctrl+C / ⌘C.';}
  } finally {
    if(copyRequests.get(button)===request){
      copyRequests.delete(button);button.removeAttribute('aria-busy');
      if(!request.isCurrent()&&button.isConnected){button.disabled=false;button.textContent=label;onStale?.();}
    }
  }
}
function manualCopyDialog(text,{cart=false}={}) {
  openDialog(cart?'Skopiuj cały koszyk':'Skopiuj zapis',`<p id="manual-copy-help">Nie udało się skopiować automatycznie. Możesz spróbować ponownie albo przytrzymać zaznaczony tekst i wybrać „Kopiuj”. Na komputerze użyj Ctrl+C / ⌘C.</p><label class="manual-copy-label" for="manual-copy">Cały zapis</label><textarea id="manual-copy" class="cart-manual-copy" aria-describedby="manual-copy-help" readonly>${esc(text)}</textarea><div class="cart-dialog-actions"><button type="button" class="cart-button cart-button-secondary" data-action="manual-select">Zaznacz cały tekst</button><button type="button" class="cart-button cart-button-primary" data-action="manual-copy">Spróbuj ponownie</button></div><p class="copy-feedback" id="manual-copy-status" role="status" aria-live="polite" aria-atomic="true"></p>${cart?'<button type="button" class="text-button" data-action="cart-open">Wróć do koszyka</button>':''}`,{cart});
  selectCopyText($('#manual-copy'));
}
function retryManualCopy(button) {
  const field=$('#manual-copy'),dialog=$('#dialog');
  if(!field||!dialog.open)return;
  copyPreparedText({text:field.value,button,feedback:$('#manual-copy-status'),container:dialog,
    label:'Spróbuj ponownie',successMessage:'Cały zapis skopiowany. Możesz go wkleić.',preferSelection:true,
    isCurrent:()=>dialog.open&&field.isConnected});
}
function copyCart(button) {
  completeCartAge();
  const output=prescriptionCartText(prescriptionCart,state,{mode:cartMode});
  if(!output.ok){cartDialog(output.message);return;}
  const scope=button?.closest('.prescription-cart'),dialog=$('#dialog');
  copyPreparedText({text:output.text,button,feedback:$('#cart-copy-status'),container:dialog,
    label:'Kopiuj całość',successMessage:'Cały koszyk skopiowany. Możesz go wkleić.',
    isCurrent:()=>dialog.open&&scope?.isConnected,
    onManualCopy:()=>manualCopyDialog(output.text,{cart:true})});
}
function toast(message) { clearTimeout(toastTimer); const el=$('#toast');el.textContent=message;el.classList.add('show');toastTimer=setTimeout(()=>el.classList.remove('show'),3500); }
function openDialog(title,content,{cart=false}={}) {
  cancelCartFeedback();
  patientPickers.close(false);
  selectMenus.close();
  const dialog=$('#dialog');dialog.classList.toggle('cart-dialog',cart);dialog.innerHTML=`<div class="dialog-inner"><div class="dialog-header"><h2 id="dialog-title">${title}</h2><button class="icon-button" data-action="close-dialog" aria-label="Zamknij">${icon('close')}</button></div><div class="dialog-content">${content}</div></div>`;
  selectMenus.enhance(dialog);
  if(!dialog.open)dialog.showModal();
}
function aboutDialog() {
  openDialog('RxCalc. Prosto do wyniku.',`<p>Podręczny kalkulator dla lekarzy, lekarzy dentystów i lekarzy weterynarii. Przelicza <strong>wybrany lub wprowadzony schemat</strong> na ilość preparatu, opakowania i tekst dawkowania. Dla niemierzalnych porcji miejscowych zachowuje instrukcję źródłową bez szacowania gramów.</p><p><strong>Wersja 1.0 beta — do weryfikacji.</strong> Ta wersja nie przeszła pełnej walidacji klinicznej. Nie wybiera leczenia, nie wystawia e-recept w P1 i nie zastępuje oceny lekarza.</p><ul><li>Weterynaria: pies, kot, koń, chomik i szczur. Katalog wybranych preparatów filtruje postaci według gatunku, a lekarz wybiera wskazanie i etap z udokumentowanych schematów lub wprowadza własny schemat. Dane źródłowe nie obejmują wszystkich wskazań i gatunków. Koncentraty wymagające przygotowania są oznaczone jako karty informacyjne, bez obliczeń i kopiowania dawki. Wersja nie ma pełnej bazy schematów, przeciwwskazań ani kompletnego formularza recepty weterynaryjnej.</li><li>Katalog leków dla ludzi: ${DRUGS.filter(d=>!d.specialties.includes('veterinary')).length} preparatów, ${DRUGS.filter(d=>!d.specialties.includes('veterinary')).reduce((a,d)=>a+d.forms.length,0)} warianty. Źródła i daty ich sprawdzenia znajdują się przy konkretnych postaciach.</li><li>Kontrola obejmuje tylko dostępne lub wprowadzone limity i dane o podzielności. Nie obejmuje pełnych przeciwwskazań, interakcji, niewydolności narządów ani sumy leków z tą samą substancją.</li><li>Weterynaryjne dane katalogowe: ${DRUGS.filter(d=>d.specialties.includes('veterinary')).length} marek, ${DRUGS.filter(d=>d.specialties.includes('veterinary')).reduce((a,d)=>a+d.forms.length,0)} postaci/mocy, w tym karty informacyjne. Źródła: polski RPL, unijna baza UPD oraz urzędowa dokumentacja VMD/HPRA w języku angielskim; odnośniki przy produkcie.</li><li>Wielkości opakowań są rejestracyjne. Dostępność handlowa i refundacja nie są sprawdzane.</li><li>Dane pacjenta, dawkowanie i koszyk pozostają w pamięci tej karty; nie są wysyłane ani zapisywane przez RxCalc. Przycisk „Nowy pacjent” je usuwa. Po skopiowaniu tekst trafia do schowka urządzenia.</li><li>Zapamiętujemy wyłącznie motyw, specjalizację i listę ulubionych. Pliki aplikacji są przechowywane lokalnie do pracy offline. Hosting może prowadzić własne logi techniczne.</li></ul><p>Decyzję kliniczną, aktualność źródła i końcowy zapis na recepcie potwierdza osoba wystawiająca receptę.</p>`);
}
function sourceDialog() {
  const f=getForm();
  openDialog('Źródło i uwagi',`<p><strong>${esc(f.label)}</strong></p>${f.sourceUrl?`<p><a href="${esc(f.sourceUrl)}" target="_blank" rel="noopener noreferrer">${state.custom && isVeterinary()?'Wyszukaj produkt w bazie weterynaryjnej':esc(f.sourceLabel || 'Dokumentacja produktu')} ↗</a></p>`:''}${f.registrationUrl?`<p><a href="${esc(f.registrationUrl)}" target="_blank" rel="noopener noreferrer">Wpis produktu w unijnej bazie UPD ↗</a></p>`:''}<ul>${(f.notes||[]).map(t=>`<li>${esc(t)}</li>`).join('')}</ul><p>${isVeterinary()?'Katalog przypisuje postać do gatunku. Wybrany schemat ze źródła sprawdza zapisane warunki wieku, masy i czasu. Wskazanie, przeciwwskazania, interakcje i pozostałe warunki ocenia lekarz weterynarii.':esc(CATALOGUE_META.scope)}</p>`);
}
function favoritesDialog() {
  if(isVeterinary()&&!state.species){openDialog('Ulubione w weterynarii','<p>Najpierw wybierz gatunek zwierzęcia. Pokażemy ulubione preparaty przypisane do tego gatunku.</p>');return;}
  const list=visibleFavorites();
  openDialog('Twoje ulubione',list.length?`<p>${isVeterinary()?`Preparaty przypisane do gatunku: <strong>${esc(getAnimal()?.label)}</strong>. `:''}Parametry pacjentów i schematy nie są zapamiętywane.</p><div class="dialog-drug-list">${list.map(d=>`<button data-action="favorite-select" data-value="${d.id}">${esc(d.name)}<small>${esc(d.forms[0].label)}</small></button>`).join('')}</div>`:`<p>${isVeterinary()?'Brak ulubionych preparatów dla tego gatunku. ':''}Dodaj preparat przyciskiem <strong>☆ Zapisz</strong> przy wybranym preparacie. Będzie dostępny na głównym ekranie dla tej specjalizacji i gatunku.</p>`);
}
async function installApp() {
  if(window.matchMedia('(display-mode: standalone)').matches){toast('RxCalc jest już uruchomiony jako aplikacja.');return;}
  if(deferredInstall){await deferredInstall.prompt();const choice=await deferredInstall.userChoice;deferredInstall=null;if(choice.outcome==='accepted'){toast('Dodawanie RxCalc do urządzenia.');return;}}
  openDialog('RxCalc na Twoim telefonie',`<p>Na Androidzie otwórz stronę w <strong>Chrome</strong>.</p><ol><li>Dotknij menu <strong>⋮</strong> w prawym górnym rogu.</li><li>Wybierz <strong>„Dodaj do ekranu głównego”</strong> lub <strong>„Zainstaluj aplikację”</strong>.</li><li>Potwierdź przyciskiem <strong>„Zainstaluj”</strong> albo „Dodaj”.</li></ol><p>Ikona RxCalc pojawi się na ekranie głównym. Po zainstalowaniu aplikacja może otwierać się we własnym oknie.</p><p><strong>${offlineReady?'Pliki zapisane — tryb offline jest gotowy.':'Pozostań chwilę online, aby pobrać komplet plików do pracy offline.'}</strong> Przeglądarka może usunąć dane witryny przy czyszczeniu pamięci; wtedy otwórz ją ponownie z internetem.</p><p>Na iPhonie: Safari → Udostępnij → Do ekranu głównego.</p>`);
}
function copyPrescription(button) {
  if(!productReady()||!latest?.valid||!state.confirmed||state.demo||!latestText)return;
  const text=latestText,dialog=$('#dialog'),dialogContent=dialog.firstElementChild;
  const currentLabel=()=>state.rxMode==='ds'?'Kopiuj zalecenia':'Kopiuj zapis';
  const label=currentLabel();
  copyPreparedText({text,button,label,
    successMessage:'Dawkowanie skopiowane. Możesz wkleić je do dokumentacji.',
    isCurrent:()=>!dialog.open&&dialog.firstElementChild===dialogContent&&latestText===text&&latest?.valid&&state.confirmed&&!state.demo,
    onStale:()=>{
      button.disabled=!productReady()||!latest?.valid||!state.confirmed||state.demo||!latestText;
      button.innerHTML=`${icon('copy')}${currentLabel()}`;
    },
    onManualCopy:()=>manualCopyDialog(text)});
}
function resetPatient() {
  $('#dialog').close(); $('#dialog').replaceChildren();
  clearPatientContext();
  prescriptionCart=createPrescriptionCart();editingCartId=null;cartFeedback='';
  clearCustomProduct();state.search='';state.category='all';state.routeFilter='all';
  if(isVeterinary())startVeterinary();else{state.custom=false;chooseDrug(getSpeciesCatalogue()[0].id);resetProductView();}
  render();viewportLayout.showStart();toast('Nowy pacjent — dane, schemat i koszyk wyczyszczone.');
}
function example() {
  if(isVeterinary())return;
  state.specialty='dental';state.category='all';state.search='';chooseDrug('amoxicillin-clavulanate');
  selectForm('augmentin-400-57');
  Object.assign(ui,{productChosen:true,formChosen:true,productExpanded:false,manualRegimen:true});
  Object.assign(state,{patientType:'child',age:'8',weight:'24',doseMode:'perKgDay',dose:'45',frequency:'2',days:'7',roundingStep:'',roundingMode:'custom',roundDoses:true,roundingPlaces:'1',demo:true});render();toast('Przykład działania. Rozpocznij własne obliczenie przyciskiem „Nowy pacjent”.');
}

 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');if(!b)return;
  const {action,value}=b.dataset;
  switch(action){
    case 'patient-type':{
      if(!['adult','child'].includes(value)||state.patientType===value)break;
      // Keep the thumb's current visual position when a fast tap reverses a slide.
      const thumb=$('.patient-type-thumb');
      const from=thumb?.getBoundingClientRect(), fromTrack=thumb?.parentElement.getBoundingClientRect();
      state.patientType=value;state.age='';state.weight='';state.humanAgeUnit='years';state.renalStatus='unknown';state.humanCrCl='';state.humanSerumCreatinine='';Object.assign(state,RENAL_STATE_DEFAULTS);resetRegimen();render();
      const next=$('.patient-type-thumb');
      if(from&&fromTrack?.width&&next?.animate&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
        const to=next.getBoundingClientRect(), toTrack=next.parentElement.getBoundingClientRect();
        const offset=(from.left-fromTrack.left)/fromTrack.width*toTrack.width-(to.left-toTrack.left);
        if(Math.abs(offset)>0.5) next.animate([{transform:`translateX(${offset}px)`},{transform:'translateX(0)'}],{duration:220,easing:'cubic-bezier(.22,1,.36,1)'});
      }
      break;
    }
    case 'drug':if(chooseDrug(value))renderProductSelection();break;
    case 'product':if(chooseProduct(value))renderProductSelection();break;
    case 'form':if(selectForm(value)){ui.productExpanded=false;renderProductSelection();}break;
    case 'edit-product':ui.productExpanded=!ui.productExpanded;render();break;
    case 'filters':ui.filtersOpen=!ui.filtersOpen;render();break;
    case 'browse-catalogue':ui.showAll=!ui.showAll;catalogueMotion.change(renderDrugs,b);break;
    case 'route':{
      const routes=new Set(getSpeciesCatalogue().flatMap(d=>d.forms.map(f=>f.routeCode)));
      if(value!=='all'&&!routes.has(value))break;
      state.routeFilter=value;state.category='all';state.search='';ui.showAll=false;
      render();break;
    }
    case 'category':state.category=value;ui.showAll=false;render();break;
    case 'accept-rounding-review':{
      const proof=createRoundingReview(currentRoundingOptions(),{
        reason:$('#rounding-review-reason')?.value||'',
        scopeConfirmed:$('#rounding-review-scope')?.checked===true,
        measurementConfirmed:$('#rounding-review-measurement')?.checked===true});
      if(!proof){if($('#rounding-review-feedback'))$('#rounding-review-feedback').textContent='Uzupełnij uzasadnienie, oba potwierdzenia i wymagane dane. Ograniczeń nie można ominąć.';break;}
      dirty();roundingReview=proof;updateResult();
      $('#rounding-review-title')?.scrollIntoView({block:'nearest'});
      toast('Zapisano indywidualną ocenę w tej karcie. Potwierdź całe dawkowanie przed kopiowaniem.');break;
    }
    case 'revoke-rounding-review':dirty();updateResult();break;
    case 'restore-source-values':{
      if(!canEditSourceValues())break;
      Object.assign(state,sourceInitialValues(getSourceRegimen()));
      state.roundingMode='auto';state.roundDoses=false;
      dirty();syncSourceRegimen();prefillSourceTabletDose();
      if($('#dose'))$('#dose').value=state.dose;
      if($('#frequency'))$('#frequency').value=state.frequency;
      updateResult();$('#dose-wheel-trigger')?.focus({preventScroll:true});toast('Przywrócono dawkę i częstotliwość ze źródła.');break;
    }
    case 'edit-regimen':
      ui.regimenExpanded=!ui.regimenExpanded;render();
      if(ui.regimenExpanded)selectMenus.focus('regimenId');
      break;
    case 'daily-dose-source':ui.manualRegimen=false;ui.regimenExpanded=true;dirty();render();selectMenus.focus('regimenId');break;
    case 'renal-mode':{
      if(isCrClIgnored(state)||!['manual','calculate'].includes(value)||value===state.renalInputMode)break;
      state.renalInputMode=value;state.renalCalculationReviewed=false;
      clearSourceConfirmations('renalInputMode');dirty();render();
      $(`#${value==='calculate'?'humanSerumCreatinine':'humanCrCl'}`)?.focus({preventScroll:true});
      break;
    }
    case 'complete-patient-data':{
      b.closest('#result-sheet')?.close();
      let target=b.dataset.focusField;
      if(target==='regimenId') {
        const trigger=$('#regimenId-trigger');
        trigger?.scrollIntoView({block:'center',behavior:'instant'});
        trigger?.click();
        break;
      }
      if(target==='source') {ui.regimenExpanded=true;render();selectMenus.focus('regimenId');break;}
      if(target==='crcl'&&state.renalInputMode==='calculate')target=renalAssessmentForState(state).issues[0]?.field||'serumCreatinine';
      const ids={crcl:'humanCrCl',serumCreatinine:'humanSerumCreatinine',creatinineUnit:'renalCreatinineUnit',sex:'renalSex',calculationWeight:'renalCalculationWeight',renalStable:'renalCalculationReviewed',weightReviewed:'renalCalculationReviewed',mode:'renal-panel',age:'age',ageUnit:'humanAgeUnit',weight:'weight',renalStatus:'renalImpairment',days:'days',dose:'dose',doseMicrograms:'doseMicrograms',frequency:'frequency'};
      let input=target==='sourceConfirmations'?$('.source-conditions input:not(:checked)'):document.getElementById(ids[target]||'renal-panel');
      if(!input)input=$('#renal-panel')||$('#patient-title');
      const picker=input?.hasAttribute('data-patient-picker')?document.getElementById(`${input.id}-wheel-trigger`):null;
      if(picker)input=picker;
      else if(input?.tagName==='SELECT')input=document.getElementById(`${input.id}-trigger`)||input;
      if(input){
        let details=input.closest('details');while(details){details.open=true;details=details.parentElement?.closest('details');}
        input.scrollIntoView({block:'center',behavior:picker||target==='frequency'||window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
        if(picker||target==='frequency')input.click();else if(input.tagName==='SELECT')selectMenus.focus(input.id);else input.focus({preventScroll:true});
      }
      break;
    }
    case 'manual-regimen':if(isSingleDose(getForm())||isInstruction(getForm()))break;clearSourceConfirmations();state.regimenId='';ui.manualRegimen=true;ui.regimenExpanded=false;ui.sourceDetailsOpen=false;dirty();render();toast('Tryb ręczny — wartości wymagają własnej weryfikacji.');break;
    case 'days':if(isSingleDose(getForm())||getSourceRegimen()?.fixedDays)break;state.days=value;dirty();if($('#days'))$('#days').value=value;document.querySelectorAll('[data-action=days]').forEach(x=>{x.classList.toggle('active',x.dataset.value===value);x.setAttribute('aria-pressed',String(x.dataset.value===value));});updateResult();break;
    case 'frequency':{
      const select = $('#frequency');
      if (!select || select.matches(':disabled') || select.value === value) break;
      if (![...select.options].some(option => option.value === value && !option.matches(':disabled'))) break;
      select.value = value;
      select.dispatchEvent(new Event('change', {bubbles:true}));
      break;
    }
    case 'custom':{
      editingCartId=null;cartFeedback='';
      if(state.custom && ui.productChosen){clearCustomProduct();state.custom=false;const d=getSpeciesCatalogue()[0];state.routeFilter='all';state.category='all';state.search='';if(d)chooseDrug(d.id);resetProductView();}
      else{const preparedSolution=ui.productChosen&&getForm()?.calculationBlocked;clearCustomProduct();if(preparedSolution){state.customForm='solution';state.customVolume='';}state.custom=true;state.doseMode=isVeterinary()?'perKgDose':'units';state.roundingStep='';state.packageId='custom';resetRegimen();Object.assign(ui,{productChosen:true,formChosen:true,productExpanded:false,manualRegimen:true});}
      renderProductSelection();break;
    }
    case 'favorite':if(!getDrug())break;favoriteIds=favoriteIds.includes(state.drugId)?favoriteIds.filter(x=>x!==state.drugId):[...favoriteIds,state.drugId];savePreference('favorites',favoriteIds);render();break;
    case 'favorites':favoritesDialog();break;
    case 'favorite-select':{
      const d=visibleFavorites().find(x=>x.id===value);if(!d)break;
      state.category='all';state.search='';state.routeFilter='all';chooseDrug(value);$('#dialog').close();renderProductSelection();break;
    }
    case 'rx-mode':if(!['full','ds'].includes(value))break;state.rxMode=value;document.querySelectorAll('[data-action=rx-mode]').forEach(x=>{x.classList.toggle('active',x.dataset.value===value);x.setAttribute('aria-pressed',String(x.dataset.value===value));});updateResult();break;
    case 'best-package':state.packageId=value;dirty();if($('#packageId'))$('#packageId').value=value;updateResult();break;
    case 'liquid-dose-view':{
      if(!['dose','volume'].includes(value)||!supportsLiquidDoseView(getForm(),{doseMode:state.doseMode,veterinary:isVeterinary()}))break;
      // Presentation only: preserve the entered amount, rounding review and
      // confirmation. Editing a dose remains a separate, explicit action.
      ui.liquidDoseView=value;updateLiquidDoseButtons();break;
    }
    case 'liquid-dose':{
      const choice=currentLiquidDoseChoices().find(item=>item.ml===num(value));
      if(!choice?.allowed||!$('#dose'))break;
      state.dose=String(choice.value);$('#dose').value=state.dose;dirty();updateResult();break;
    }
    case 'liquid-source':{
      if(!supportsLiquidChoices(getForm(),isVeterinary())||state.custom)break;
      const source=getAvailableRegimens().find(item=>item.id===value);if(!source)break;
      const retained={days:state.days,manualMax:state.manualMax,extraInstructions:state.extraInstructions};
      chooseSourceRegimen(value);
      if(!source.fixedDays)state.days=retained.days;
      state.manualMax=retained.manualMax;state.extraInstructions=retained.extraInstructions;
      dirty();render();break;
    }
    case 'tablet-dose':{
      const choice=currentTabletDoseChoices().find(item=>item.tablets===num(value));
      if(!choice?.allowed||!$('#dose'))break;
      state.dose=String(choice.value);$('#dose').value=state.dose;dirty();updateResult();break;
    }
    case 'copy':copyPrescription(b);break;
    case 'manual-copy':retryManualCopy(b);break;
    case 'manual-select':selectCopyText($('#manual-copy'));break;
    case 'cart-open':cartDialog();break;
    case 'cart-add':addToPrescriptionCart();break;
    case 'cart-next':nextCartProduct();break;
    case 'cart-edit':editCartItem(value);break;
    case 'cart-remove':{
      const index=prescriptionCart.items.findIndex(item=>item.id===value);
      prescriptionCart=removePrescriptionItem(prescriptionCart,value);
      if(editingCartId===value)editingCartId=null;
      updateCartControls();cartDialog();
      const remaining=$('#dialog').querySelectorAll('[data-action="cart-remove"]');
      (remaining[Math.min(Math.max(index,0),remaining.length-1)]||$('#dialog [data-action="cart-next"]'))?.focus({preventScroll:true});
      break;
    }
    case 'cart-mode':if(['full','ds'].includes(value)){cartMode=value;cartDialog();$('#dialog [data-action="cart-mode"][aria-pressed="true"]')?.focus({preventScroll:true});}break;
    case 'cart-copy':copyCart(b);break;
    case 'reset':resetPatient();break;
    case 'theme':theme=theme==='dark'?'light':'dark';document.documentElement.dataset.theme=theme;window.RxCalcTheme?.apply(theme);savePreference('theme',theme);b.innerHTML=icon(theme==='dark'?'sun':'moon');break;
    case 'install':installApp();break;
    case 'about':aboutDialog();break;
    case 'source':if(productReady())sourceDialog();break;
    case 'close-dialog':$('#dialog').close();break;
    case 'calculator':viewportLayout.showStart();break;
    case 'result':openResultSheet();break;
    case 'close-result':$('#result-sheet').close();break;
    case 'example':example();break;
    case 'update':if(swRegistration?.waiting){requestedUpdate=true;swRegistration.waiting.postMessage({type:'SKIP_WAITING'});}break;
  }
});
$('#app').addEventListener('input',e=>{
  if(e.target.id==='search'){state.search=e.target.value;ui.showAll=false;renderDrugs();return;}
  const key=e.target.dataset.field;if(!key || e.target.tagName==='SELECT')return;
  if(state.regimenId&&((key==='dose'&&!canEditSourceValues()&&(isVeterinary()||!getSourceRegimen()?.doseRange))||(key==='days'&&getSourceRegimen()?.fixedDays))){e.target.value=state[key];return;}
  if(Object.hasOwn(state,key)){
    const changed=state[key]!==e.target.value;state[key]=e.target.value;
    if(changed&&key==='humanSerumCreatinine')state.renalCreatinineSource=null;
    if(changed&&['age','weight','humanCrCl','humanSerumCreatinine','renalCalculationWeight'].includes(key)){
      state.renalCalculationReviewed=false;clearSourceConfirmations(key);
    }
    dirty();updateResult();
  }
});
$('#app').addEventListener('change',e=>{
  if(e.target.id==='confirmed'){state.confirmed=e.target.checked&&!!latest?.valid&&productReady()&&!state.demo;updateResult();return;}
  if(e.target.id==='ignoreCrCl'){
    state.ignoreCrCl=e.target.checked;clearSourceConfirmations('ignoreCrCl');dirty();render();
    $('#ignoreCrCl')?.focus({preventScroll:true});return;
  }
  if(e.target.id==='renalImpairment'){state.renalStatus=e.target.checked?'impaired':'unknown';state.renalCalculationReviewed=false;clearSourceConfirmations('renalStatus');dirty();updateResult();return;}
  if(e.target.id==='renalCalculationReviewed'){state.renalCalculationReviewed=e.target.checked;clearSourceConfirmations('renalCalculationReviewed');dirty();updateResult();return;}
  if(e.target.dataset.sourceRequirement){
    const id=e.target.dataset.sourceRequirement;
    if(!getSourceRegimen()?.selectionRequirements?.some(item=>item.id===id))return;
    const confirmed=new Set(state.sourceConfirmations);
    if(e.target.checked)confirmed.add(id);else confirmed.delete(id);
    state.sourceConfirmations=[...confirmed];dirty();updateResult();return;
  }
  const key=e.target.dataset.field;if(!key||e.target.tagName!=='SELECT')return;
  if(key==='productVariant'){if(e.target.value){if(chooseProduct(e.target.value))renderProductSelection();}else{resetRegimen();ui.formChosen=false;render();}return;}
  if(!Object.hasOwn(state,key))return;
  if(key==='specialty'){switchSpecialty(e.target.value);render();viewportLayout.showStart();return;}
  if(key==='formId'){if(e.target.value){if(selectForm(e.target.value)){ui.productExpanded=false;renderProductSelection();}}else{resetRegimen();ui.formChosen=false;render();}return;}
  if(key==='regimenId'){chooseSourceRegimen(e.target.value);render();return;}
  if(key==='roundingMode'){state.roundingMode=normalizeRoundingMode(e.target.value);state.roundDoses=state.roundingMode==='custom';dirty();updateResult();return;}
  if(key==='roundingPlaces'){state.roundingPlaces=String(normalizeDecimalPlaces(e.target.value,1));dirty();updateResult();return;}
  if(key==='renalCreatinineUnit'){
    const unit=e.target.value;if(!['mg/dl','umol/l'].includes(unit)||unit===state.renalCreatinineUnit)return;
    Object.assign(state,renalCreatinineUnitChange(state,unit));
    if($('#humanSerumCreatinine'))$('#humanSerumCreatinine').value=state.humanSerumCreatinine;
    dirty();updateResult();return;
  }
  if(key==='renalSex'){state.renalSex=e.target.value;state.renalCalculationReviewed=false;clearSourceConfirmations(key);dirty();updateResult();return;}
  if(state.regimenId&&(['doseMode','roundingStep'].includes(key)||(key==='frequency'&&!canEditSourceValues()&&(isVeterinary()||!getSourceRegimen()?.frequencyOptions)))){e.target.value=state[key];return;}
  state[key]=e.target.value;if(['humanAgeUnit','vetAgeUnit','foodChainStatus'].includes(key)){state.renalCalculationReviewed=false;clearSourceConfirmations(key);}dirty();
  if(key==='species'){state.age='';state.weight='';state.foodChainStatus='unknown';state.vetAgeUnit=['hamster','rat'].includes(state.species)?'months':'years';startVeterinary();render();}
  else if(key==='vetAgeUnit'){state.age='';render();}
  else if(key==='humanAgeUnit'){state.age='';render();}
  else if(key==='doseMode'){state.dose='';render();}
  else if(key==='customForm'){state.customStrength='';state.customConcentration='';state.customPack='';state.customDrops='';state.customFractions='1';state.customContainers='1';state.vetRoute='';state.roundingStep='';state.doseMode=isVeterinary()&&!['spray','gel'].includes(state.customForm)?'perKgDose':'units';resetRegimen();render();}
  else updateResult();
});
const mobileKeyboardLayout=window.matchMedia('(max-width:780px) and (any-pointer:coarse)');
let keyboardViewportWidth=window.innerWidth;
let keyboardViewportHeight=window.innerHeight;
function updateKeyboardState(){
  const el=document.activeElement,viewport=window.visualViewport;
  const editing=!!el&&!el.readOnly&&!el.disabled&&el.inputMode!=='none'&&(
    el.tagName==='TEXTAREA'||el.isContentEditable||
    el.tagName==='INPUT'&&/^(text|search|email|url|tel|password|number)$/.test(el.type)
  );
  const root=document.documentElement;
  const wasOpen=root.classList.contains('keyboard-open');
  const zoomed=!!viewport&&Math.abs(viewport.scale-1)>0.05;
  const widthChanged=Math.abs(window.innerWidth-keyboardViewportWidth)>1;
  if(widthChanged||!mobileKeyboardLayout.matches){
    keyboardViewportWidth=window.innerWidth;
    keyboardViewportHeight=window.innerHeight;
  }
  // The saved height also covers WebViews that resize both viewports for the keyboard.
  const lostHeight=Math.max(keyboardViewportHeight,window.innerHeight)-(viewport?.height??window.innerHeight);
  const open=mobileKeyboardLayout.matches&&!zoomed&&(editing||wasOpen)&&lostHeight>150;
  if(!open&&!zoomed&&!editing)keyboardViewportHeight=window.innerHeight;
  root.classList.toggle('keyboard-open',open);
  if(wasOpen!==open)viewportLayout.keyboardChanged(open);
  const header=$('.topbar');
  if(header){
    header.inert=open;
    if(open)header.setAttribute('aria-hidden','true');
    else header.removeAttribute('aria-hidden');
  }
}
document.addEventListener('focusin',updateKeyboardState);
document.addEventListener('focusout',()=>requestAnimationFrame(updateKeyboardState));
window.visualViewport?.addEventListener('resize',updateKeyboardState);
window.visualViewport?.addEventListener('scroll',updateKeyboardState);
window.addEventListener('resize',updateKeyboardState);
window.addEventListener('pageshow',updateKeyboardState);
mobileKeyboardLayout.addEventListener('change',updateKeyboardState);
$('#dialog').addEventListener('click',e=>{if(e.target===$('#dialog'))$('#dialog').close();});
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();ui.productExpanded=true;render();if($('#search'))$('#search').focus();else selectMenus.focus('species');}if(e.key==='Escape' && $('#search')===document.activeElement){state.search='';$('#search').value='';renderDrugs();}});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e;});
window.addEventListener('appinstalled',()=>{deferredInstall=null;toast('RxCalc dodany do aplikacji.');});
function updateConnection(){const el=$('#connection-text');if(el)el.textContent=!navigator.onLine?(offlineReady?'Tryb offline':'Brak połączenia'):(offlineReady?'Gotowy do pracy offline':'Obliczenia na urządzeniu');}
window.addEventListener('online',updateConnection);window.addEventListener('offline',updateConnection);
function showUpdate(){if($('#update-slot'))$('#update-slot').innerHTML=swRegistration?.waiting?'<div class="update-banner"><span>Dostępna nowa wersja. Aktualizacja wyczyści bieżące obliczenie i koszyk.</span><button data-action="update">Zaktualizuj</button></div>':'';}
render();
// A fresh load starts a new calculation; it must not inherit an old form's scroll.
viewportLayout.showStart();
if('serviceWorker' in navigator && window.isSecureContext){
  navigator.serviceWorker.register(new URL('./sw.js',import.meta.url),{scope:'./',updateViaCache:'none'}).then(reg=>{
    swRegistration=reg;showUpdate();
    reg.addEventListener('updatefound',()=>{const worker=reg.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed'){if(navigator.serviceWorker.controller)showUpdate();else{offlineReady=true;updateConnection();}}});});
    navigator.serviceWorker.ready.then(()=>{offlineReady=true;updateConnection();});
  }).catch(()=>{offlineReady=false;updateConnection();});
  let reloading=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{offlineReady=true;updateConnection();if(requestedUpdate&&!reloading){reloading=true;window.location.reload();}});
}
