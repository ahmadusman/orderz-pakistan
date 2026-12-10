import React from 'react';
import { MonitorSmartphone } from 'lucide-react';

// Full-screen "this screen needs a tablet" card used by standalone (?app=1)
// operational screens whose layouts are built for 768px+ devices. A cramped
// version of a money-critical surface mis-rings orders — a plain refusal is
// safer than rendering something unusable.
export default function NeedsTabletScreen({ title, description }) {
  return (
    <div className="fixed inset-0 bg-[#151c27] flex items-center justify-center p-6">
      <div className="max-w-sm w-full bg-[#1e2735] rounded-2xl border border-white/10 p-8 text-center">
        <MonitorSmartphone className="w-12 h-12 text-gray-600 mx-auto mb-4" />
        <h1 className="text-xl font-bold text-white">{title}</h1>
        <p className="text-sm text-gray-400 mt-2">{description}</p>
      </div>
    </div>
  );
}