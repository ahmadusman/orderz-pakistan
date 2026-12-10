import React from 'react';
import { useSearchParams } from 'react-router-dom';
import ModuleGate from '@/components/guards/ModuleGate';
import RefundsCancellationsLog from './RefundsCancellationsLog';
import POSOverrideReport from '@/pages/POSOverrideReport';
import { Undo2, ShieldAlert } from 'lucide-react';

const SUBS = ['refunds', 'overrides'];

// Audits — POS price overrides plus the refunds & cancellations log.
export default function MoneyAudits() {
  const [params, setParams] = useSearchParams();
  const subParam = params.get('sub');
  const sub = SUBS.includes(subParam) ? subParam : 'refunds';

  const setSub = (s) => {
    const next = new URLSearchParams(params);
    next.set('sub', s);
    setParams(next, { replace: true });
  };

  return (
    <div>
      <div className="px-4 md:px-6 pt-4">
        <div className="inline-flex rounded-lg border border-gray-200 bg-white overflow-hidden text-sm">
          <button
            onClick={() => setSub('refunds')}
            className={`flex items-center gap-1.5 px-3 py-1.5 ${sub === 'refunds' ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            <Undo2 className="w-4 h-4" /> Refunds &amp; Cancellations
          </button>
          <button
            onClick={() => setSub('overrides')}
            className={`flex items-center gap-1.5 px-3 py-1.5 ${sub === 'overrides' ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            <ShieldAlert className="w-4 h-4" /> POS Overrides
          </button>
        </div>
      </div>
      {sub === 'refunds' && <RefundsCancellationsLog />}
      {sub === 'overrides' && <ModuleGate moduleId="pos_overrides" backPath="Money"><POSOverrideReport /></ModuleGate>}
    </div>
  );
}