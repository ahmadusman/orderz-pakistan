import React from 'react';
import { createPageUrl } from '@/utils';
import { Check } from 'lucide-react';
// Completion logic lives in the shared module so the admin Trial Health console
// and this vendor checklist read from the same source of truth — never two copies.
import { isStepDone } from '@/lib/trialHealth';

// The 5 onboarding steps. Completion is derived from real account state,
// never a manually ticked box. The `share` step's completion is signalled by
// the parent (linkShared prop) so it stays reactive to the copy/QR buttons.
const STEPS = [
  { id: 'menu', title: 'Add your menu items', help: 'Upload your items with photos and prices.', page: 'MenuManagement', cta: 'Add items' },
  { id: 'delivery', title: 'Set your delivery zones', help: 'Tell customers where you deliver and what it costs.', page: 'DeliveryZoneManagement', cta: 'Set zones' },
  { id: 'payments', title: 'Connect your payments', help: 'Set up Square, cash, card or bank-transfer payments so money goes straight to you.', page: 'StoreSettings', cta: 'Connect' },
  { id: 'design', title: 'Customise your look', help: 'Pick a template and match your branding.', page: 'DesignStudio', cta: 'Customise' },
  { id: 'share', title: 'Share your menu link', help: 'Put it on WhatsApp, Instagram and your table QR codes.', page: null, cta: 'Copy link' },
];

// Onboarding checklist card (dashboard section 3). One card, header row with
// the done count and a pushed-right "Resume setup" link, and the five steps
// as a responsive grid: 5 columns → 3 below 1280px → 2 below 1100px → 1
// below 700px (the 1100 step is shared with the KPI strip / tables grid).
// Hidden entirely once every step is resolved. Completion data
// and the skip/unskip/copy handlers are unchanged.
export default function SetupChecklist({ vendorId, vendorProfile, menuItemCount, linkShared, onCopyLink, navigate }) {
  // localStorage writes don't trigger re-render; bump a dummy state so the
  // completion checks (which read localStorage) re-evaluate immediately.
  const [, setTick] = React.useState(0);
  const forceRender = () => setTick(t => t + 1);

  const ctx = { vendorId, vendorProfile, menuItemCount: menuItemCount || 0, linkShared };

  const steps = STEPS.map(s => {
    const done = isStepDone(s.id, ctx);
    const skipped = localStorage.getItem(`setup_skipped_${vendorId}_${s.id}`) === '1';
    return { ...s, done, skipped, resolved: done || skipped };
  });
  const completed = steps.filter(s => s.done).length;
  const total = steps.length;
  const allResolved = steps.every(s => s.resolved);

  // Hide the entire card once all five steps are done (or skipped).
  if (allResolved) return null;

  const skip = (id) => { localStorage.setItem(`setup_skipped_${vendorId}_${id}`, '1'); forceRender(); };
  const unskip = (id) => { localStorage.removeItem(`setup_skipped_${vendorId}_${id}`); forceRender(); };

  const handleShare = () => {
    if (onCopyLink) onCopyLink();
    forceRender();
  };

  return (
    <div className="vd-card flex flex-col gap-3.5 px-5 py-[18px]">
      {/* Header: h2 with the done count appended, sub-line, Resume setup right */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="vd-h2">
            Get your restaurant online
            <span className="text-vd-meta"> · {completed} of {total} done</span>
          </h2>
          <p className="mt-0.5 text-[13px] text-vd-meta">A few steps and you can take your first order today.</p>
        </div>
        <button
          onClick={() => navigate(createPageUrl('StoreSettings'))}
          className="shrink-0 text-[13px] font-semibold text-vd-accent hover:underline"
        >
          Resume setup →
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 min-[700px]:grid-cols-2 min-[1100px]:grid-cols-3 min-[1280px]:grid-cols-5">
        {steps.map(step => (
          <div
            key={step.id}
            className={`flex flex-col gap-1.5 rounded-vd-banner border p-3 ${
              step.done ? 'border-vd-divider bg-vd-muted' : 'border-vd-border bg-vd-card'
            }`}
          >
            {step.done ? (
              <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-vd-accent">
                <Check className="h-3 w-3 text-white" />
              </span>
            ) : (
              <span className="h-[18px] w-[18px] shrink-0 rounded-full border-[1.5px] border-vd-meta" />
            )}
            <p className="text-[13px] font-semibold text-vd-body">{step.title}</p>
            <p className="text-xs text-vd-meta">{step.help}</p>
            <div className="mt-auto flex items-center gap-2 pt-1">
              {step.done ? (
                <span className="text-xs font-semibold text-vd-meta">Done</span>
              ) : step.skipped ? (
                <button onClick={() => unskip(step.id)} className="text-xs font-semibold text-vd-meta underline hover:text-vd-body">
                  Unskip
                </button>
              ) : (
                <>
                  <button
                    onClick={step.id === 'share' ? handleShare : () => navigate(createPageUrl(step.page))}
                    className="text-xs font-semibold text-vd-accent hover:underline"
                  >
                    {step.cta} →
                  </button>
                  <button onClick={() => skip(step.id)} className="text-xs text-vd-meta hover:text-vd-body">
                    Skip
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}