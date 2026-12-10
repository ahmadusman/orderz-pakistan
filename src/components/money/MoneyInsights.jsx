import React from 'react';
import { useSearchParams } from 'react-router-dom';
import ModuleGate from '@/components/guards/ModuleGate';
import ReportsDashboard from '@/pages/ReportsDashboard';
import OrderSources from '@/pages/OrderSources';
import Analytics from '@/pages/Analytics';
import { FileText, ArrowRightLeft, BarChart3 } from 'lucide-react';

const VIEWS = [
  { id: 'reports', label: 'Reports', icon: FileText, moduleId: 'reports' },
  { id: 'order_sources', label: 'Order Sources', icon: ArrowRightLeft, moduleId: 'order_sources' },
  { id: 'analytics', label: 'Analytics', icon: BarChart3, moduleId: 'analytics' },
];

// Insights — Reports, Order Sources and Analytics revenue views under one tab.
// Each view keeps its own plan tier (ModuleGate uses the shared registry), and
// the active view is a ?view= deep link so old /ReportsDashboard, /OrderSources
// and /Analytics bookmarks land exactly where they used to.
export default function MoneyInsights() {
  const [params, setParams] = useSearchParams();
  const viewParam = params.get('view');
  const view = VIEWS.some((v) => v.id === viewParam) ? viewParam : 'reports';

  const setView = (v) => {
    const next = new URLSearchParams(params);
    next.set('view', v);
    setParams(next, { replace: true });
  };

  return (
    <div>
      <div className="px-4 md:px-6 pt-4">
        <div className="inline-flex rounded-lg border border-gray-200 bg-white overflow-hidden text-sm">
          {VIEWS.map((v) => (
            <button
              key={v.id}
              onClick={() => setView(v.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 ${view === v.id ? 'bg-gray-900 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
            >
              <v.icon className="w-4 h-4" /> {v.label}
            </button>
          ))}
        </div>
      </div>
      {view === 'reports' && <ModuleGate moduleId="reports" backPath="Money"><ReportsDashboard /></ModuleGate>}
      {view === 'order_sources' && <ModuleGate moduleId="order_sources" backPath="Money"><OrderSources /></ModuleGate>}
      {view === 'analytics' && <ModuleGate moduleId="analytics" backPath="Money"><Analytics /></ModuleGate>}
    </div>
  );
}