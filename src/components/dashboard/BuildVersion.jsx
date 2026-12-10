import React from 'react';
import { BUILD_VERSION, BUILD_ID } from '@/lib/buildVersion';

// Read-only build identifier so the deployed bundle can be verified against
// the source tree. `variant="fixed"` floats bottom-right (admin shell, always
// visible); `variant="inline"` renders an in-flow muted line in vendor
// Settings, readable aloud over the phone during a support call.
export default function BuildVersion({ variant = 'fixed' }) {
  const label = `OrderFlow build ${BUILD_ID} · ${BUILD_VERSION}`;
  if (variant === 'inline') {
    return (
      <p className="text-xs text-vd-meta mt-4 pt-3 border-t border-vd-divider select-all">
        {label}
      </p>
    );
  }
  return (
    <div className="fixed bottom-2 right-3 text-[10px] text-vd-meta select-all pointer-events-none z-50">
      {label}
    </div>
  );
}