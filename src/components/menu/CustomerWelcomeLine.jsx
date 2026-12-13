import React from 'react';
import { useCustomerWelcome } from '@/hooks/useCustomerWelcome';

/**
 * CustomerWelcomeLine — "Hi Sara · 120 points available" under the vendor's
 * welcome message (or under the store name where a layout has no welcome area).
 *
 * Renders NOTHING for a guest, so a logged-out visitor sees the menu exactly
 * as before. The points segment appears only when the vendor actually runs an
 * active loyalty program (getCustomerLoyaltyView returns a program).
 *
 * Colour is inherited from its container by default, so it reads correctly on
 * the brand gradient (--on-brand), on a dark hero, and on white cards alike.
 *
 * `showPoints={false}` renders the greeting alone (Drill-In, where the rewards
 * block below already shows the balance).
 */
export default function CustomerWelcomeLine({
  user,
  vendorId,
  showPoints = true,
  className,
  style,
  // 'span' renders inline-safe inside a parent <p> (the Classic welcome strip).
  as: Tag = 'p',
}) {
  const { name, points, program } = useCustomerWelcome(vendorId, user);
  if (!user) return null;

  const greeting = name.trim() ? `Hi ${name.trim()}` : '';
  const pointsText = showPoints && program
    ? `${Number(points || 0).toLocaleString()} points available`
    : '';
  const text = [greeting, pointsText].filter(Boolean).join(' · ');
  if (!text) return null;

  return (
    <Tag
      className={className}
      style={{
        display: 'block',
        margin: 0,
        fontSize: 13,
        fontWeight: 600,
        lineHeight: 1.35,
        color: 'inherit',
        ...style,
      }}
    >
      {text}
    </Tag>
  );
}