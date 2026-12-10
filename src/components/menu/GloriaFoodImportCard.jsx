import React from 'react';
import { Store, ArrowRight } from 'lucide-react';
import GloriaFoodImportDialog from './GloriaFoodImportDialog';

export default function GloriaFoodImportCard({ vendorId, categories, onImportComplete }) {
  return (
    <GloriaFoodImportDialog vendorId={vendorId} categories={categories} onImportComplete={onImportComplete}>
      <div className="w-full rounded-2xl p-6 flex items-center justify-between text-left shadow-sm cursor-pointer hover:shadow-md transition group" style={{ background: 'linear-gradient(135deg, #F97316, #EA580C)' }}>
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center shrink-0">
            <Store className="w-7 h-7 text-white" />
          </div>
          <div>
            <p className="font-bold text-white text-lg">Migrating from GloriaFood?</p>
            <p className="text-white/80 text-sm">Import your full menu in 2 minutes — items, categories & store details.</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-white font-medium text-sm bg-white/20 px-4 py-2 rounded-xl shrink-0 group-hover:bg-white/30 transition">
          Import Now <ArrowRight className="w-4 h-4" />
        </div>
      </div>
    </GloriaFoodImportDialog>
  );
}