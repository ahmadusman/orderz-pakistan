import React from 'react';
import { Bell, BellOff, X, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Flashing alert banner shown at the top of the Kitchen Display when
 * new orders arrive. Includes a sound toggle and an acknowledge button.
 */
export default function KitchenAlertBanner({ alertActive, newCount, soundEnabled, onToggleSound, onAcknowledge }) {
  if (!alertActive && soundEnabled) {
    // When not alerting, still show the sound toggle as a small icon button
    return (
      <button
        onClick={onToggleSound}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 text-white border border-gray-700 text-xs font-medium hover:bg-gray-700 transition"
      >
        <Bell className="w-4 h-4 text-green-400" />
        Sound On
      </button>
    );
  }

  if (!alertActive && !soundEnabled) {
    return (
      <button
        onClick={onToggleSound}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-800 text-white border border-gray-700 text-xs font-medium hover:bg-gray-700 transition"
      >
        <BellOff className="w-4 h-4 text-gray-500" />
        Sound Off
      </button>
    );
  }

  // Active alert — flashing red banner
  return (
    <div className="flex items-center gap-3 animate-pulse">
      <div className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 text-white font-bold text-sm">
        <AlertCircle className="w-5 h-5 animate-bounce" />
        {newCount > 1 ? `${newCount} New Orders!` : 'New Order!'}
      </div>
      <Button
        onClick={onToggleSound}
        size="sm"
        className="bg-gray-800 text-white border border-gray-700 hover:bg-gray-700"
      >
        {soundEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
      </Button>
      <Button
        onClick={onAcknowledge}
        size="sm"
        className="bg-green-600 hover:bg-green-700 text-white"
      >
        <X className="w-4 h-4 mr-1" />
        Acknowledge
      </Button>
    </div>
  );
}