// In-flow alert cluster for full-screen operator surfaces (POS till, waiter
// tablet). The app-level OrderAlertProvider renders NO floating overlays on
// operator routes — instead ALL THREE alert elements relocate here, in-flow
// inside the surface's own chrome (mounted in the StandardPOSInterface header):
//   • the sound pill (toggle + test),
//   • the enable-sound prompt (while browser audio is still locked),
//   • the new-order banner (count + acknowledge).
// In-flow means these occupy layout space in the chrome row — they can never
// overlay, visually cover, or swallow taps on the search bar, table selector
// or any other operator control, at any viewport width.
import React from 'react';
import { Volume2, VolumeX, BellRing, Check } from 'lucide-react';
import { useOrderAlertContext } from './OrderAlertProvider';

export default function POSSoundChip() {
  const ctx = useOrderAlertContext();
  if (!ctx) return null;
  const {
    soundEnabled, toggleSound, testSound,
    newCount, acknowledge,
    audioUnlocked, unlockAudio,
  } = ctx;
  return (
    <div className="flex items-center gap-1.5 shrink-0">
      {!audioUnlocked && (
        <button
          type="button"
          onClick={unlockAudio}
          data-testid="audio-unlock-banner"
          title="Your browser blocks sounds until you allow them — tap to enable new-order alerts."
          className="flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-400"
        >
          <VolumeX className="w-3.5 h-3.5" />
          Enable sounds
        </button>
      )}
      {newCount > 0 && (
        <button
          type="button"
          onClick={acknowledge}
          data-testid="new-order-alert"
          title="Tap to acknowledge and stop the alert sound."
          className="flex items-center gap-1 rounded-full bg-amber-500 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-400"
        >
          <BellRing className="w-3.5 h-3.5 animate-pulse" />
          <span>{newCount === 1 ? '1 new order' : `${newCount} new orders`}</span>
          <Check className="w-3.5 h-3.5" />
          Acknowledge
        </button>
      )}
      <div className="flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-1.5 py-1">
        <button
          type="button"
          onClick={toggleSound}
          data-testid="sound-toggle"
          title={soundEnabled ? 'Order sounds on — click to mute' : 'Order sounds muted — click to enable'}
          className={`flex h-7 w-7 items-center justify-center rounded-full ${soundEnabled ? 'text-emerald-400' : 'text-gray-500'}`}
        >
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={testSound}
          data-testid="test-sound"
          className="rounded-full px-2 py-1 text-xs font-medium text-gray-300 hover:bg-white/10"
        >
          Test
        </button>
      </div>
    </div>
  );
}