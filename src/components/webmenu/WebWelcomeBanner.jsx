import React from 'react';
import CustomerWelcomeLine from '@/components/menu/CustomerWelcomeLine';

// Web counterpart of the mobile welcome-message section (CustomerMenu ~L1727).
// Opt-in on web (show_welcome_message === true, gated at the call site) so an
// existing vendor's live website is unchanged until they — or an applied preset
// that sets the flag — turns it on. Styling mirrors mobile, widened to the
// content column (the parent already constrains width).
export default function WebWelcomeBanner({ designConfig, user, vendorId }) {
  const d = designConfig || {};
  if (!d.welcome_message) return null;
  return (
    <div
      className="py-6 px-4 mb-6 rounded-xl"
      style={{ backgroundColor: d.welcome_bg_color || d.primary_color || '#3B82F6' }}
    >
      <div className="text-center">
        <h2
          className="leading-tight"
          style={{
            color: d.welcome_text_color || '#FFFFFF',
            fontSize: `${d.welcome_message_size || 20}px`,
            fontWeight: d.welcome_message_weight || 600,
            fontFamily: d.welcome_message_font || d.font_family,
          }}
        >
          {d.welcome_message}
        </h2>
        {/* The signed-in customer's own greeting + points — personal, so it
            shows regardless of the vendor's welcome-message toggle. */}
        <CustomerWelcomeLine
          user={user}
          vendorId={vendorId}
          className="mt-2"
          style={{ color: d.welcome_text_color || '#FFFFFF', opacity: 0.92 }}
        />
      </div>
    </div>
  );
}