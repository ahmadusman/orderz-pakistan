import React from 'react';
import { resolveFooterNavIcon } from '@/lib/footerNavIcons';
import FooterNavIcon from './FooterNavIcon';

/**
 * BarNavIcon — the icon renderer every brand bar style uses.
 *
 * This is the architectural seam that makes brand bars appearance-only: a bar
 * describes its SHAPE, colours and animations and draws whatever icon the
 * item carries — a built-in library icon, an uploaded full-colour logo, or
 * the bar's own legacy built-in component when no vendor icon is set.
 *
 * item: { key, label, icon?, Icon? } — icon is a v2 icon object, Icon is the
 * bar's own fallback lucide component.
 */
export default function BarNavIcon({ item, color, size = 24, strokeWidth, className = '', style = {} }) {
  const icon = item?.icon;
  if (icon && icon.type === 'upload') {
    return <FooterNavIcon icon={icon} color={color} size={size} fallback={item.Icon} className={className} />;
  }
  const I = icon?.type === 'lucide' ? resolveFooterNavIcon(icon.name)?.Icon : item?.Icon;
  if (!I) return <FooterNavIcon icon={icon} color={color} size={size} fallback={item.Icon} className={className} />;
  return <I aria-hidden="true" className={className} strokeWidth={strokeWidth} style={{ color, width: size, height: size, ...style }} />;
}