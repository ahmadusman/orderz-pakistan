// ONE order-type selection for the whole customer menu session.
//
// The Menu screen and the Cart used to hold separate copies of "pickup /
// delivery / scheduled", so a choice made in one place never reached the other
// and was lost as soon as the menu re-mounted (item detail → back → cart).
// This module is the single source of truth: the menu selectors write here,
// the cart mirrors it through orderForm, and the value is kept in
// sessionStorage so it survives navigation for the rest of the session.
//
// The selection is modelled as the two things an order actually needs:
//   mode      — 'pickup' | 'delivery'
//   scheduled — true when the customer wants an advance/scheduled slot
//   slot      — the ISO date/time that scheduled slot is for (null until one
//               inside the restaurant's open hours has been picked)
// `orderTypeValue()` folds them into the one label the UI shows
// ('pickup' | 'delivery' | 'schedule').
//
// Safeguards, all enforced HERE so no surface can bypass them:
//   • configureOrderType() teaches the store which modes this restaurant
//     offers; a stored selection that is no longer offered is clamped to the
//     restaurant's first available mode.
//   • 'schedule' is only applied when it can carry a real slot inside opening
//     hours. Without one, the previous selection is kept and the caller is
//     told (setOrderTypeValue returns false).

const STORAGE_KEY = 'of:order-type';
const ALL_MODES = ['pickup', 'delivery'];
const DEFAULT = { mode: 'pickup', scheduled: false, slot: null };

function readStored() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT;
    const parsed = JSON.parse(raw);
    return {
      mode: parsed?.mode === 'delivery' ? 'delivery' : 'pickup',
      scheduled: parsed?.scheduled === true,
      slot: typeof parsed?.slot === 'string' && parsed.slot ? parsed.slot : null,
    };
  } catch {
    return DEFAULT;
  }
}

function defaultConstraints() {
  return { allowedModes: [...ALL_MODES], scheduleEnabled: true, nextSlot: null };
}

let state = readStored();
let constraints = defaultConstraints();
const listeners = new Set();

function emit() {
  listeners.forEach((listener) => listener());
}

function persist() {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode / storage disabled — the in-memory store still works.
  }
}

// Clamp a selection into what this restaurant actually offers.
function normalize(selection) {
  const mode = ALL_MODES.includes(selection.mode) && constraints.allowedModes.includes(selection.mode)
    ? selection.mode
    : constraints.allowedModes[0];
  const scheduled = selection.scheduled === true && constraints.scheduleEnabled;
  return { mode, scheduled, slot: scheduled ? (selection.slot || null) : null };
}

/**
 * Teach the store which order types this restaurant offers. Called by the menu
 * once the vendor profile has loaded. `nextSlot` returns the first bookable
 * slot (ISO) inside opening hours, or null when nothing is bookable.
 * Calling it with no argument restores the permissive defaults.
 */
export function configureOrderType(config) {
  if (!config) {
    constraints = defaultConstraints();
    return;
  }
  const allowed = (config.allowedModes || []).filter((m) => ALL_MODES.includes(m));
  constraints = {
    allowedModes: allowed.length ? allowed : ['pickup'],
    scheduleEnabled: config.scheduleEnabled !== false,
    nextSlot: typeof config.nextSlot === 'function' ? config.nextSlot : null,
  };
  const next = normalize(state);
  if (next.mode === state.mode && next.scheduled === state.scheduled && next.slot === state.slot) return;
  state = next;
  persist();
  emit();
}

/** The modes this restaurant offers, in its own order (first = default). */
export function allowedOrderTypes() {
  return constraints.allowedModes;
}

export function isOrderTypeAllowed(mode) {
  return constraints.allowedModes.includes(mode);
}

/** Current selection — a stable reference until it actually changes. */
export function getOrderType() {
  return state;
}

/** Patch the selection ({ mode } and/or { scheduled }, { slot }). No-op when unchanged. */
export function setOrderType(patch) {
  const next = normalize({
    mode: patch?.mode ?? state.mode,
    scheduled: patch?.scheduled ?? state.scheduled,
    slot: patch?.slot !== undefined ? patch.slot : state.slot,
  });
  if (next.mode === state.mode && next.scheduled === state.scheduled && next.slot === state.slot) return;
  state = next;
  persist();
  emit();
}

/** The single label the selectors show: 'schedule' wins over pickup/delivery. */
export function orderTypeValue(selection = state) {
  return selection.scheduled ? 'schedule' : selection.mode;
}

/**
 * Set from a selector's label ('pickup' | 'delivery' | 'schedule').
 * Returns false when the store refused — a disabled mode, or 'schedule' with
 * no bookable slot — in which case the previous selection is untouched.
 */
export function setOrderTypeValue(value) {
  if (value === 'schedule') {
    if (!constraints.scheduleEnabled) return false;
    if (constraints.nextSlot) {
      const slot = constraints.nextSlot();
      if (!slot) return false; // nothing bookable → keep the previous selection
      setOrderType({ scheduled: true, slot });
      return true;
    }
    // No restaurant context configured (e.g. a standalone preview): keep the
    // choice, and the cart's picker supplies the date/time.
    setOrderType({ scheduled: true });
    return true;
  }
  if (value === 'pickup' || value === 'delivery') {
    if (!constraints.allowedModes.includes(value)) return false;
    setOrderType({ mode: value, scheduled: false });
    return true;
  }
  return false;
}

export function subscribeOrderType(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}