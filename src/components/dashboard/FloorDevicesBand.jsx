import React from 'react';
import TablesCard from './TablesCard';
import FeatureModulesCard from './FeatureModulesCard';
import POSTerminalManager from '@/components/pos/POSTerminalManager';

// Floor & devices band — the tables floor grid, the feature-module switches
// and the POS terminal manager, composed at the bottom of the dashboard. Every
// card keeps the exact plan gate the previous inline sections had:
//   tables     — isAllInOne + table management module on (was: also required
//                tables to exist; the card now carries its own empty state)
//   modules    — isAllInOne
//   terminals  — isAllInOne + POS module on
export default function FloorDevicesBand({
  showTables, showTerminals, tables, onTableStatus, onViewAll, modules, user, onUserUpdate,
}) {
  return (
    <section className="mt-3" aria-label="Floor and devices">
      {/* Band header — same treatment as Performance */}
      <div className="flex flex-col">
        <h2 className="vd-h2">Floor &amp; devices</h2>
        <p className="text-[13px] text-vd-meta">Tables, modules, terminals</p>
      </div>

      <div className="mt-4 flex flex-col gap-5">
        {showTables && (
          <TablesCard tables={tables} onStatusChange={onTableStatus} onViewAll={onViewAll} />
        )}
        <div className="grid items-start gap-5 min-[1100px]:grid-cols-2">
          <FeatureModulesCard modules={modules} />
          {showTerminals && <POSTerminalManager user={user} onUserUpdate={onUserUpdate} />}
        </div>
      </div>
    </section>
  );
}