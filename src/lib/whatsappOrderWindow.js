// WhatsApp order hand-off that survives iOS.
//
// iOS Safari only allows a new tab to be opened from INSIDE the tap that caused
// it — never after an `await`. So the tap claims a blank tab up front
// (claimWhatsAppTab), the order save runs, and the result aims that tab at wa.me
// (goToWhatsApp). When the claim was blocked (desktop popup blocker, iOS
// standalone PWA), goToWhatsApp clicks a real anchor instead, which iOS still
// follows out of the app.

export function claimWhatsAppTab() {
  try {
    return window.open('', '_blank');
  } catch {
    return null;
  }
}

export function discardWhatsAppTab(win) {
  try {
    if (win && !win.closed) win.close();
  } catch {
    // Already gone, or never a real window — nothing to release.
  }
}

export function goToWhatsApp(win, url) {
  try {
    if (win && !win.closed) {
      win.location.href = url;
      return;
    }
  } catch {
    // Blocked or cross-origin — fall through to the anchor.
  }
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// wa.me wants international digits only: no +, spaces or dashes.
export function waPhone(raw) {
  return String(raw || '').replace(/\D/g, '');
}

// https://wa.me works whether or not WhatsApp is installed (it falls back to
// WhatsApp Web), unlike whatsapp://send. encodeURIComponent keeps newlines and
// emoji intact.
export function buildWaUrl(rawPhone, message) {
  return `https://wa.me/${waPhone(rawPhone)}?text=${encodeURIComponent(message)}`;
}