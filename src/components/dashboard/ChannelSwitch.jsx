import React from 'react';

// 40×24 channel toggle for the ordering-channels rows: 2px padding, 20px
// white knob with a 1px shadow. On = accent track, knob right; off = the
// neutral track token, knob left. Presentation only — the checked/onChange
// contract matches the Switch it replaces.
export default function ChannelSwitch({ checked, onChange, disabled }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-10 shrink-0 rounded-vd-pill p-0.5 transition disabled:opacity-60 ${checked ? 'bg-vd-accent' : 'bg-vd-border'}`}
    >
      <span className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${checked ? 'translate-x-4' : 'translate-x-0'}`} />
    </button>
  );
}