import React from 'react';

// Exit animations keyed by the splash_animation setting (fade / slide-up /
// zoom). The keyframes are declared in the <style> block below; 'none' skips
// straight to unmount.
const EXIT_ANIMATIONS = {
  fade: 'fade-out 0.6s ease-in forwards',
  'slide-up': 'slide-up-out 0.45s ease-in forwards',
  zoom: 'zoom-out 0.45s ease-in forwards',
};

// Splash screen shown over the customer menu when splash_enabled is on and the
// splash duration hasn't elapsed. Extracted verbatim from CustomerMenu.jsx —
// pure presentation, driven entirely by the resolved design_config + profile.
// When `exiting` turns true the chosen splash_animation plays; once it finishes
// (or immediately for 'none') onExitDone unmounts the splash.
export default function CustomerMenuSplash({ design, profile, exiting = false, onExitDone }) {
  const exitAnimation = exiting ? (EXIT_ANIMATIONS[design.splash_animation || 'fade'] || 'none') : 'none';

  React.useEffect(() => {
    if (!exiting) return;
    if (exitAnimation === 'none') { onExitDone?.(); return; }
    const t = setTimeout(() => onExitDone?.(), 650);
    return () => clearTimeout(t);
  }, [exiting]);

  return (
    <div
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center"
      style={{
        animation: exitAnimation === 'none' ? undefined : exitAnimation,
        backgroundColor: design.splash_bg_color || '#3B82F6',
        backgroundImage: design.splash_bg_image ? `url(${design.splash_bg_image})` : 'none',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100vw',
        height: '100vh',
        minHeight: '-webkit-fill-available'
      }}
    >
      {design.splash_bg_image && (
        <div 
          className="absolute inset-0"
          style={{
            backgroundColor: design.splash_bg_color || '#3B82F6',
            opacity: 0.7
          }}
        />
      )}
      <style>{`
        @keyframes fade-out {
          0% { opacity: 1; }
          100% { opacity: 0; }
        }
        @keyframes slide-up-out {
          0% { transform: translateY(0); opacity: 1; }
          100% { transform: translateY(-100%); opacity: 0; }
        }
        @keyframes zoom-out {
          0% { transform: scale(1); opacity: 1; }
          100% { transform: scale(1.5); opacity: 0; }
        }
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes pulse-scale {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.05); }
        }
      `}</style>

      <div className="relative z-10">
        {/* Logo */}
        {profile.vendor_logo_url ? (
          <img
            src={profile.vendor_logo_url}
            alt={profile.vendor_store_name}
            className="animate-pulse"
            style={{
              width: `${design.splash_logo_size || 120}px`,
              height: `${design.splash_logo_size || 120}px`,
              objectFit: 'contain',
              borderRadius: design.logo_shape === 'circle' ? '50%' : 
                           design.logo_shape === 'rounded' ? '16px' : '8px',
              animation: 'pulse-scale 2s ease-in-out infinite'
            }}
          />
        ) : (
          <div
            className="flex items-center justify-center rounded-full"
            style={{
              width: `${design.splash_logo_size || 120}px`,
              height: `${design.splash_logo_size || 120}px`,
              backgroundColor: `${design.splash_text_color || '#FFFFFF'}20`
            }}
          >
            <span
              className="text-4xl font-bold"
              style={{ color: design.splash_text_color || '#FFFFFF' }}
            >
              {profile.vendor_store_name?.charAt(0) || '🍽️'}
            </span>
          </div>
        )}

        {/* Store Name */}
        {design.splash_show_store_name !== false && (
          <h1
            className="mt-6 font-bold text-center px-4"
            style={{
              color: design.splash_text_color || '#FFFFFF',
              fontSize: '24px'
            }}
          >
            {profile.vendor_store_name || 'Restaurant'}
          </h1>
        )}

        {/* Tagline */}
        {design.splash_tagline && (
          <p
            className="mt-3 text-center px-6 opacity-90"
            style={{
              color: design.splash_text_color || '#FFFFFF',
              fontSize: `${design.splash_tagline_size || 16}px`
            }}
          >
            {design.splash_tagline}
          </p>
        )}

        {/* Loading Spinner */}
        <div className="mt-8 flex justify-center">
          <div
            className="w-10 h-10 border-4 border-t-transparent rounded-full"
            style={{
              borderColor: `${design.splash_text_color || '#FFFFFF'}30`,
              borderTopColor: design.splash_text_color || '#FFFFFF',
              animation: 'spin 1s linear infinite'
            }}
          />
        </div>
      </div>
    </div>
  );
}