import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { AlertTriangle, Trash2, FileImage, ChevronDown, ChevronRight, Plus } from 'lucide-react';
import { LOW_CONFIDENCE, isRowFlagged, rowNeedsDecision, newOptionGroup } from './extractMenu';
import OptionGroupsEditor from './OptionGroupsEditor';

// The review step IS the feature: everything is editable inline, items with a
// missing or low-confidence price are flagged and sorted to the top, and the
// source photo sits alongside for comparison without leaving the screen.

function RowEditor({ row, currency, onPatch, onDelete }) {
  const [expanded, setExpanded] = useState(false);
  const groups = row.option_groups || [];
  const flagged = isRowFlagged(row);
  const needsPrice = row.price === null || row.price === '';
  return (
    <>
    <tr className={flagged ? 'bg-amber-50/70' : ''}>
      <td className="px-2 py-1.5 align-top">
        {needsPrice ? (
          <Badge variant="outline" className="bg-amber-100 border-amber-300 text-amber-800 text-[10px]">
            <AlertTriangle className="w-2.5 h-2.5 mr-0.5" />Needs a price
          </Badge>
        ) : row.confidence < LOW_CONFIDENCE ? (
          <Badge variant="outline" className="bg-amber-100 border-amber-300 text-amber-800 text-[10px]">
            <AlertTriangle className="w-2.5 h-2.5 mr-0.5" />Low confidence — check
          </Badge>
        ) : null}
        {rowNeedsDecision(row) && (
          <Badge variant="outline" className="bg-amber-100 border-amber-300 text-amber-800 text-[10px]">
            <AlertTriangle className="w-2.5 h-2.5 mr-0.5" />Option prices — confirm
          </Badge>
        )}
        {groups.length > 0 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label={expanded ? `Hide option groups for ${row.name || 'item'}` : `Show option groups for ${row.name || 'item'}`}
            className="flex items-center gap-1 text-xs text-blue-700 hover:text-blue-900 mt-0.5"
          >
            {expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            {groups.length} option group{groups.length === 1 ? '' : 's'}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            onPatch(row.uid, { option_groups: [...groups, newOptionGroup()] });
            setExpanded(true);
          }}
          className="flex items-center gap-0.5 text-xs text-gray-500 hover:text-blue-700 mt-0.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Add option group
        </button>
      </td>
      <td className="px-2 py-1.5">
        <Input
          aria-label="Item name"
          value={row.name}
          onChange={(e) => onPatch(row.uid, { name: e.target.value })}
          className="h-8 text-sm"
        />
      </td>
      <td className="px-2 py-1.5">
        <Input
          aria-label="Description"
          value={row.description}
          onChange={(e) => onPatch(row.uid, { description: e.target.value })}
          className="h-8 text-sm"
          placeholder="—"
        />
      </td>
      <td className="px-2 py-1.5">
        <Input
          aria-label={`Price for ${row.name || 'item'}`}
          type="number"
          min="0"
          step="0.01"
          value={row.price === null ? '' : row.price}
          onChange={(e) =>
            onPatch(row.uid, { price: e.target.value === '' ? null : Number(e.target.value) })
          }
          className={`h-8 text-sm tabular-nums ${needsPrice ? 'border-amber-400 bg-amber-50' : ''}`}
          placeholder={`${currency} ?`}
        />
      </td>
      <td className="px-2 py-1.5">
        <Input
          aria-label="Category"
          value={row.categoryName}
          onChange={(e) => onPatch(row.uid, { categoryName: e.target.value })}
          className="h-8 text-sm"
        />
      </td>
      <td className="px-2 py-1.5 text-right">
        <button
          type="button"
          onClick={() => onDelete(row.uid)}
          aria-label={`Delete ${row.name || 'item'}`}
          className="text-gray-400 hover:text-red-600 p-1"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </td>
    </tr>
    {expanded && groups.length > 0 && (
      <tr className="bg-gray-50/70">
        <td colSpan={6} className="px-4 py-3">
          <OptionGroupsEditor row={row} currency={currency} onPatch={onPatch} />
        </td>
      </tr>
    )}
    </>
  );
}

export default function ReviewStep({
  rows,
  images,
  failedImages,
  currency,
  existingCount,
  mode,
  setMode,
  onPatchRow,
  onDeleteRow,
  onDeleteCategory,
}) {
  const [activeImage, setActiveImage] = useState(0);

  const categoryNames = [...new Set(rows.map((r) => r.categoryName).filter(Boolean))];
  const needPrice = rows.filter((r) => r.price === null || r.price === '').length;
  const needDecision = rows.filter(rowNeedsDecision).length;
  const flaggedFirst = [...rows].sort((a, b) => {
    const fa = isRowFlagged(a) ? 0 : 1;
    const fb = isRowFlagged(b) ? 0 : 1;
    return fa - fb || a.order - b.order;
  });

  const active = images[Math.min(activeImage, images.length - 1)];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-gray-700" aria-live="polite">
          {rows.length} items across {categoryNames.length} categories
          {needPrice > 0 && (
            <span className="text-amber-700 font-semibold"> · {needPrice} need a price</span>
          )}
          {needDecision > 0 && (
            <span className="text-amber-700 font-semibold"> · {needDecision} have option prices to confirm</span>
          )}
        </p>
        {existingCount > 0 && (
          <div className="flex items-center gap-3 text-xs">
            <span className="text-gray-500">Your menu already has {existingCount} items.</span>
            <label className="flex items-center gap-1 cursor-pointer">
              <input type="radio" checked={mode === 'add'} onChange={() => setMode('add')} />
              Add to it
            </label>
            <label className="flex items-center gap-1 cursor-pointer">
              <input type="radio" checked={mode === 'replace'} onChange={() => setMode('replace')} />
              Replace it
            </label>
          </div>
        )}
      </div>

      {failedImages.length > 0 && (
        <div className="flex items-start gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            We couldn't read these photo{failedImages.length === 1 ? '' : 's'}: <strong>{failedImages.join(', ')}</strong>.
            Everything else imported below — retake the failed page{failedImages.length === 1 ? '' : 's'} and run a new import to add them.
          </div>
        </div>
      )}

      {/* Category delete chips */}
      {categoryNames.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {categoryNames.map((name) => (
            <span key={name} className="inline-flex items-center gap-1 bg-gray-100 border border-gray-200 rounded-full pl-3 pr-1 py-1 text-xs">
              {name}
              <button
                type="button"
                onClick={() => onDeleteCategory(name)}
                aria-label={`Delete category ${name} and its items`}
                className="text-gray-400 hover:text-red-600 p-0.5 rounded-full"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="grid lg:grid-cols-[1fr_260px] gap-4">
        {/* Editable table */}
        <div className="overflow-x-auto rounded-xl border border-gray-200 max-h-[50vh] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 sticky top-0 z-10">
              <tr className="text-left text-xs text-gray-500">
                <th className="px-2 py-2 w-28">Check</th>
                <th className="px-2 py-2">Name</th>
                <th className="px-2 py-2">Description</th>
                <th className="px-2 py-2 w-24">Price</th>
                <th className="px-2 py-2 w-36">Category</th>
                <th className="px-2 py-2 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {flaggedFirst.map((row) => (
                <RowEditor key={row.uid} row={row} currency={currency} onPatch={onPatchRow} onDelete={onDeleteRow} />
              ))}
            </tbody>
          </table>
        </div>

        {/* Source images alongside for comparison */}
        <aside className="rounded-xl border border-gray-200 p-3 lg:sticky lg:top-0 self-start">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Original photos</p>
          {active?.previewUrl ? (
            <img
              src={active.previewUrl}
              alt={`Menu page ${activeImage + 1}`}
              className="w-full rounded-lg border border-gray-100 max-h-72 object-contain bg-white"
            />
          ) : (
            <div className="h-40 flex items-center justify-center text-gray-400">
              <FileImage className="w-8 h-8" />
            </div>
          )}
          <div className="flex gap-2 mt-2 overflow-x-auto">
            {images.map((img, i) => (
              <button
                key={img.id}
                type="button"
                onClick={() => setActiveImage(i)}
                aria-label={`Show page ${i + 1}`}
                aria-pressed={i === Math.min(activeImage, images.length - 1)}
                className={`shrink-0 w-12 h-12 rounded-md overflow-hidden border-2 ${
                  i === Math.min(activeImage, images.length - 1) ? 'border-blue-600' : 'border-gray-200'
                }`}
              >
                {img.previewUrl ? (
                  <img src={img.previewUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="flex w-full h-full items-center justify-center text-gray-400"><FileImage className="w-4 h-4" /></span>
                )}
              </button>
            ))}
          </div>
        </aside>
      </div>

      {needPrice > 0 && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
          Import is blocked until every item has a price — fill in the {needPrice} highlighted row{needPrice === 1 ? '' : 's'} above.
        </p>
      )}
      {needDecision > 0 && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
          Import is blocked until every option price is marked as “replaces price” or “adds to price” — expand the highlighted item{needDecision === 1 ? '' : 's'} and set each one. A wrong setting charges customers the wrong amount.
        </p>
      )}
    </div>
  );
}