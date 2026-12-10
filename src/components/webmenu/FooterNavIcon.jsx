import React, { useEffect, useState } from 'react';
import { resolveFooterNavIcon } from '@/lib/footerNavIcons';

/**
 * FooterNavIcon — renders a footer-nav icon from a v2 icon object.
 *
 * Three sources:
 * - { type: 'lucide', name }       → built-in library icon, tinted with `color`
 * - { type: 'upload', url, opaque: true }  → opaque artwork (a normal logo or
 *   photo) rendered in FULL COLOUR as a plain <img> — never as a flat mask square
 * - { type: 'upload', url, opaque: false } → transparent silhouette artwork,
 *   drawn through a CSS mask (alpha channel) so it tints with the nav colours
 *   exactly like the built-in lucide icons
 * - legacy plain URL string → treated as a transparent silhouette, exactly how
 *   pre-v2 uploads always rendered (migration keeps their appearance)
 *
 * SVG safety: uploaded SVGs are only ever referenced as mask-image / <img>
 * sources — never inlined into the DOM — so scripts inside an uploaded SVG
 * cannot execute in the menu. If the asset fails to load we fall back.
 */
export default function FooterNavIcon({ icon, color, size = 24, strokeWidth, fallback: Fallback, className = '' }) {
  const [failed, setFailed] = useState(false);
  const iconObj = typeof icon === 'string' ? { type: 'upload', url: icon, opaque: false } : icon;
  const url = iconObj?.type === 'upload' ? iconObj.url : null;

  useEffect(() => {
    if (!url) return;
    setFailed(false);
    const probe = new Image();
    probe.onload = () => setFailed(false);
    probe.onerror = () => setFailed(true);
    probe.src = url;
  }, [url]);

  if (iconObj?.type === 'lucide') {
    const hit = resolveFooterNavIcon(iconObj.name);
    if (hit) {
      const I = hit.Icon;
      return (
        <I
          aria-hidden="true"
          className={`shrink-0 ${className}`}
          strokeWidth={strokeWidth}
          style={{ color, width: size, height: size }}
        />
      );
    }
  }

  if (url && !failed) {
    if (iconObj.opaque !== false) {
      return (
        <img
          src={url}
          alt=""
          aria-hidden="true"
          className={`shrink-0 ${className}`}
          style={{ width: size, height: size, objectFit: 'contain' }}
        />
      );
    }
    const mask = `url("${url}")`;
    return (
      <span
        aria-hidden="true"
        className={`inline-block shrink-0 ${className}`}
        style={{
          width: size,
          height: size,
          backgroundColor: color,
          WebkitMaskImage: mask,
          maskImage: mask,
          WebkitMaskRepeat: 'no-repeat',
          maskRepeat: 'no-repeat',
          WebkitMaskSize: 'contain',
          maskSize: 'contain',
          WebkitMaskPosition: 'center',
          maskPosition: 'center',
        }}
      />
    );
  }

  return Fallback ? <Fallback className={`shrink-0 ${className}`} strokeWidth={strokeWidth} style={{ color, width: size, height: size }} /> : null;
}