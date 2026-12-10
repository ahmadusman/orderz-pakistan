import React from 'react';
import {
  welcomeStripContent, welcomeStripTextStyle, WELCOME_IMAGE_HEIGHT,
} from '@/lib/welcomeStrip';

// Classic Design 1 — vendor welcome strip.
//
// Renders inside the brand header, between the customer address row and the
// search bar, so it sits on the brand gradient (theme-aware) and inside the
// header's own side gutter. The PNG leads on the left (48px tall, width follows
// the artwork, transparency preserved) with the message beside it; whichever of
// image/text the vendor actually set is what shows, and the whole strip hides
// when it's off or empty.

// `ink` is the fallback colour used ONLY when the vendor left the colour on
// "auto": Design 1 leaves it as --on-brand (the header's derived on-brand
// colour), while Classic Design 2 renders the same strip on its white area and
// passes a dark ink so an auto-coloured message stays readable there.
export default function ClassicDesign1WelcomeStrip({ design = {}, ink }) {
  const { text, image, visible } = welcomeStripContent(design);
  if (!visible) return null;
  const explicitColor = String(design?.welcome_strip_color || '').trim();
  const textStyle = {
    ...welcomeStripTextStyle(design),
    color: explicitColor || ink || 'var(--on-brand)',
  };

  // Row direction is set inline (never via a utility or an inherited rule) so the
  // image is ALWAYS the leading element and the message always sits to its right:
  // row / flex-start / centre-aligned / 12px gap, image first in the markup too.
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-start',
        gap: 12,
        marginTop: 12,
      }}
    >
      {image && (
        <img
          src={image}
          alt={text || ''}
          style={{
            order: 0,
            height: WELCOME_IMAGE_HEIGHT,
            width: 'auto',
            maxWidth: '40%',
            objectFit: 'contain',
            flexShrink: 0,
          }}
        />
      )}
      {text && (
        <p
          style={{
            ...textStyle,
            order: 1,
            flex: 1,
            minWidth: 0,
            margin: 0,
            fontWeight: 600,
            lineHeight: 1.35,
            overflowWrap: 'anywhere',
          }}
        >
          {text}
        </p>
      )}
    </div>
  );
}