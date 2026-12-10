import React from 'react';
import ChannelSwitch from './ChannelSwitch';

// Floor & devices band — Feature modules card: the three module switches in
// exactly the ordering-channels row shape (32px muted icon chip, 14px/600
// name, 12px muted sub-line, channel switch right). An admin-disabled module
// shows a muted note saying why — never a dead switch with no explanation,
// never a hidden row. A platform admin looking at a disabled module gets a
// "Turn on" action in place of the dead switch, so the fix is one click away
// instead of a hunt through the admin panel.
export default function FeatureModulesCard({ modules = [] }) {
  return (
    <div className="vd-card flex flex-col gap-3.5 px-5 py-[18px]">
      <h3 className="vd-h3">Feature modules</h3>
      {modules.map((m) => (
        <div key={m.label} className="flex items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-vd-control bg-vd-muted">
            <m.icon className="h-4 w-4 text-vd-meta" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-vd-text">{m.label}</p>
            <p className="truncate text-xs text-vd-meta">
              {m.adminDisabled ? 'Unavailable — disabled by the platform admin' : m.description}
            </p>
          </div>
          {m.adminDisabled && m.onAdminEnable ? (
            <button
              type="button"
              onClick={m.onAdminEnable}
              className="inline-flex h-8 shrink-0 items-center rounded-vd-control border border-vd-border bg-vd-card px-3 text-xs font-semibold text-vd-body transition hover:border-vd-accent"
            >
              Turn on
            </button>
          ) : (
            <ChannelSwitch checked={m.enabled} onChange={m.onToggle} disabled={m.adminDisabled} />
          )}
        </div>
      ))}
    </div>
  );
}