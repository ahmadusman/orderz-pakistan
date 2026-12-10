// App-wide store for toast, confirm, and prompt dialogs.
// Imperative API so any module (including non-component code) can call it.

let listeners = new Set();
let toasts = [];
let confirmState = null; // { opts, resolve }
let promptState = null; // { opts, value, resolve }
let idSeq = 1;

let snapshot = { toasts, confirmState, promptState };

function commit() {
  snapshot = { toasts, confirmState, promptState };
  listeners.forEach((l) => l());
}

function dismissToast(id) {
  toasts = toasts.filter((t) => t.id !== id);
  commit();
}

function notify(level, message, duration) {
  // Never render an empty toast. An empty/undefined/whitespace message renders
  // as a bare icon (e.g. a red XCircle with an empty span) — which is exactly
  // what made the customer-ordering bug cryptic instead of obvious. Fail loudly
  // in dev so the bad call site is findable; no-op in production.
  if (message == null || (typeof message === 'string' && message.trim() === '')) {
    console.warn(`[toast.${level}] called with an empty message`, new Error().stack);
    return null;
  }
  const id = idSeq++;
  toasts = [...toasts, { id, level, message }];
  if (toasts.length > 3) toasts = toasts.slice(toasts.length - 3);
  commit();
  if (duration > 0) setTimeout(() => dismissToast(id), duration);
  return id;
}

export const toast = {
  success: (m) => notify('success', m, 3500),
  error: (m) => notify('error', m, 6000),
  info: (m) => notify('info', m, 3500),
  dismiss: dismissToast,
};

export function confirmDialog(opts = {}) {
  return new Promise((resolve) => {
    confirmState = {
      opts: {
        title: 'Please confirm',
        body: '',
        confirmLabel: 'Confirm',
        cancelLabel: 'Cancel',
        tone: 'default',
        ...opts,
      },
      resolve,
    };
    commit();
  });
}

export function resolveConfirm(value) {
  const s = confirmState;
  confirmState = null;
  commit();
  if (s) s.resolve(value);
}

export function promptDialog(opts = {}) {
  return new Promise((resolve) => {
    promptState = {
      opts: {
        title: 'Enter a value',
        body: '',
        placeholder: '',
        confirmLabel: 'Save',
        cancelLabel: 'Cancel',
        defaultValue: '',
        multiline: false,
        ...opts,
      },
      value: opts.defaultValue || '',
      resolve,
    };
    commit();
  });
}

export function resolvePrompt(value) {
  const s = promptState;
  promptState = null;
  commit();
  if (s) s.resolve(value);
}

export function setPromptValue(v) {
  if (promptState) {
    promptState = { ...promptState, value: v };
    commit();
  }
}

export function getSnapshot() {
  return snapshot;
}

export function subscribe(l) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function dismissToastById(id) {
  dismissToast(id);
}