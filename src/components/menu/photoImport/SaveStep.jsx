import React from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Check, Sparkles } from 'lucide-react';

// Post-import summary: what landed, the inactive-until-published reminder, and
// the optional AI polish step (offered, never automatic).
export default function SaveStep({ importedCount, categoryCount, failedImages, onClose }) {
  return (
    <div className="flex flex-col items-center text-center py-8 space-y-4">
      <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center">
        <Check className="w-8 h-8 text-green-600" />
      </div>
      <div>
        <p className="text-xl font-bold text-gray-800">
          {importedCount} item{importedCount === 1 ? '' : 's'} imported across {categoryCount} categor{categoryCount === 1 ? 'y' : 'ies'}
        </p>
        {failedImages.length > 0 && (
          <Badge variant="outline" className="mt-2 bg-amber-50 border-amber-300 text-amber-800">
            {failedImages.length} photo{failedImages.length === 1 ? '' : 's'} couldn't be read — not imported
          </Badge>
        )}
      </div>
      <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 max-w-md">
        <p className="text-sm text-gray-700">
          Everything is saved as <strong>inactive</strong> — nothing appears on your live menu until you switch items on.
        </p>
      </div>
      <Button onClick={onClose} className="bg-green-600 hover:bg-green-700">
        Done — open my menu editor
      </Button>
      <p className="text-xs text-gray-400 max-w-sm">
        Optional next step: edit any item to add an AI-generated description, or use{' '}
        <span className="inline-flex items-center gap-1 font-medium text-gray-500">
          <Sparkles className="w-3 h-3" />Generate All AI Images
        </span>{' '}
        in the menu editor once the items are switched on.
      </p>
    </div>
  );
}