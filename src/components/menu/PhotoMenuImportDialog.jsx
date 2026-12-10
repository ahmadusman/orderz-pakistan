import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Camera, Loader2, Sparkles } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { PLANS_BY_ID } from '@/lib/plans';
import { normalizePackage } from '@/lib/packageTier';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';
import { checkImageQuality } from './photoImport/imageQuality';
import { extractMenuFromImages, normalizeRows, rowNeedsDecision } from './photoImport/extractMenu';
import { rowToMenuShape } from './photoImport/rowToMenu';
import UploadStep from './photoImport/UploadStep';
import ReviewStep from './photoImport/ReviewStep';
import SaveStep from './photoImport/SaveStep';

// Caps chosen to bound cost per import while covering a full printed menu:
// 8 pages × 10 MB is generous for even a large laminated book.
export const MAX_IMAGES = 8;
export const MAX_FILE_MB = 10;
// Vendor-facing cost control: 10 imports per vendor per day. Each import is
// ONE multi-image vision call regardless of page count.
// Client-side (localStorage) — the platform is over its backend-function cap,
// so no server enforcement is added; the plan gate below is the main guard.
export const DAILY_IMPORT_LIMIT = 10;

const rateKey = (vendorId) => `of_photo_imports_${vendorId}`;
const today = () => new Date().toISOString().slice(0, 10);

function getImportCount(vendorId) {
  try {
    const raw = JSON.parse(localStorage.getItem(rateKey(vendorId)) || 'null');
    if (raw && raw.date === today()) return raw.count;
  } catch {}
  return 0;
}

function bumpImportCount(vendorId) {
  try {
    localStorage.setItem(rateKey(vendorId), JSON.stringify({ date: today(), count: getImportCount(vendorId) + 1 }));
  } catch {}
}

export default function PhotoMenuImportDialog({ vendorId, categories = [], existingItems = [], onImportComplete, children }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState('upload'); // upload | extracting | review | saving | done
  const [images, setImages] = useState([]);
  const [rows, setRows] = useState([]);
  const [failedImages, setFailedImages] = useState([]);
  const [uploadError, setUploadError] = useState('');
  const [extractProgress, setExtractProgress] = useState({ done: 0, total: 0 });
  const [extractPhase, setExtractPhase] = useState('upload'); // upload | read
  const [mode, setMode] = useState('add');
  const [importResult, setImportResult] = useState(null);

  const { effectiveUser, isAdminViewing } = useEffectiveVendor();

  // Plan gate read from the shared plan object: photo import is a paid-tier
  // feature (CSV + GloriaFood import remain free on Starter). An admin
  // importing on a vendor's behalf (impersonation, incl. unclaimed listings)
  // bypasses the gate — this doubles as the internal demo-building tool.
  // Writes always carry the EFFECTIVE vendor id, never the admin's own, so
  // admin use lands on the impersonated restaurant's menu.
  const tier = normalizePackage(effectiveUser?.subscription_package);
  const locked = tier === 'starter' && !isAdminViewing;

  const reset = () => {
    setStep('upload');
    setImages([]);
    setRows([]);
    setFailedImages([]);
    setUploadError('');
    setMode('add');
    setImportResult(null);
  };

  const handleClose = () => {
    setOpen(false);
    reset();
  };

  const addFiles = async (files) => {
    setUploadError('');
    const next = [...images];
    for (const file of files) {
      if (next.length >= MAX_IMAGES) {
        setUploadError(`A menu import is capped at ${MAX_IMAGES} photos — extra files were skipped.`);
        break;
      }
      const validType =
        /^image\/(jpeg|png|heic|heif|webp)$/i.test(file.type) ||
        file.type === 'application/pdf' ||
        /\.(jpe?g|png|heic|heif|pdf)$/i.test(file.name || '');
      if (!validType) {
        setUploadError(`"${file.name}" isn't a JPEG, PNG, HEIC or PDF — skipped.`);
        continue;
      }
      if (file.size > MAX_FILE_MB * 1024 * 1024) {
        setUploadError(`"${file.name}" is over ${MAX_FILE_MB} MB — skipped. Retake it at a lower resolution.`);
        continue;
      }
      const decodable = !/^image\/heic/i.test(file.type) && file.type !== 'application/pdf';
      next.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2)}`,
        name: file.name,
        file,
        previewUrl: decodable ? URL.createObjectURL(file) : '',
        fileUrl: null,
        warning: null,
        warningChecked: false,
      });
    }
    setImages(next);
  };

  // Quality warnings run after the list renders — they never block an upload;
  // the vendor decides whether to spend the request.
  const checkPending = async () => {
    for (const img of images) {
      if (img.warningChecked) continue;
      let warning = null;
      let checked = true;
      try {
        const q = await checkImageQuality(img.file);
        warning = q.warning;
      } catch {
        checked = true;
      }
      setImages((prev) => prev.map((x) => (x.id === img.id ? { ...x, warning, warningChecked: checked } : x)));
    }
  };
  React.useEffect(() => {
    if (open && step === 'upload') checkPending();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, images.length]);

  const removeImage = (id) =>
    setImages((prev) => {
      const img = prev.find((x) => x.id === id);
      if (img?.previewUrl) URL.revokeObjectURL(img.previewUrl);
      return prev.filter((x) => x.id !== id);
    });

  const extract = async () => {
    if (getImportCount(vendorId) >= DAILY_IMPORT_LIMIT) {
      setUploadError(`You've used all ${DAILY_IMPORT_LIMIT} photo imports for today. Please try again tomorrow.`);
      return;
    }
    setStep('extracting');
    setExtractPhase('upload');
    setExtractProgress({ done: 0, total: images.length });
    setFailedImages([]);

    // Upload all pages in parallel — a failed upload only drops that page.
    const uploaded = [];
    const failures = [];
    await Promise.all(
      images.map(async (img) => {
        try {
          const { file_url } = await base44.integrations.Core.UploadFile({ file: img.file });
          uploaded.push(file_url);
          setImages((prev) => prev.map((x) => (x.id === img.id ? { ...x, fileUrl: file_url } : x)));
        } catch {
          failures.push(img.name);
        } finally {
          setExtractProgress((p) => ({ ...p, done: p.done + 1 }));
        }
      })
    );
    if (uploaded.length === 0) {
      setStep('upload');
      setUploadError('Uploading failed — check your connection and try again.');
      return;
    }

    // Multi-image vision confirmed: ONE extraction call for the whole menu —
    // 1 integration credit per import regardless of page count.
    setExtractPhase('read');
    let allRows = [];
    try {
      const cats = await extractMenuFromImages(uploaded);
      allRows = normalizeRows(cats, null);
    } catch {
      setStep('upload');
      setUploadError(
        "We couldn't read these photos. If one page is blurry or sideways, remove it and try again — or add your items manually with the \"Add Item\" button."
      );
      return;
    }

    if (allRows.length === 0) {
      setStep('upload');
      setFailedImages(failures);
      setUploadError(
        "We couldn't find any menu items in these photos. Retake them in better light, fill the frame with the page and avoid glare — or add your items manually with the \"Add Item\" button."
      );
      return;
    }
    bumpImportCount(vendorId);
    setRows(allRows);
    setFailedImages(failures);
    setStep('review');
  };

  const patchRow = (uid, patch) =>
    setRows((prev) => prev.map((r) => (r.uid === uid ? { ...r, ...patch } : r)));
  const deleteRow = (uid) => setRows((prev) => prev.filter((r) => r.uid !== uid));
  const deleteCategory = (name) => setRows((prev) => prev.filter((r) => r.categoryName !== name));

  // Everything is validated before any write. New categories are created
  // first; if the item bulk write then fails, the created categories are
  // deleted again — no partial import is ever left behind. In "replace" mode
  // the old menu is only removed AFTER the new one is fully written, so a
  // failure can never destroy the vendor's existing menu.
  const save = async () => {
    const finalRows = rows.filter((r) => r.name.trim());
    if (finalRows.some((r) => r.price === null || r.price === '')) return;
    // An option choice with an undetermined replace/add setting is never
    // written: the wrong one produces wrong checkout totals.
    if (finalRows.some(rowNeedsDecision)) return;

    setStep('saving');
    let createdCategoryIds = [];
    try {
      const catIdByName = new Map(categories.map((c) => [c.name.trim().toLowerCase(), c.id]));
      const toCreate = [];
      [...new Set(finalRows.map((r) => r.categoryName.trim()))].forEach((name, i) => {
        if (!catIdByName.has(name.toLowerCase())) {
          toCreate.push({ vendor_id: vendorId, name, is_active: true, sort_order: 100 + i });
        }
      });
      if (toCreate.length) {
        const created = await base44.entities.Category.bulkCreate(toCreate);
        createdCategoryIds = created.map((c) => c.id);
        created.forEach((c) => catIdByName.set(c.name.trim().toLowerCase(), c.id));
      }

      // rowToMenuShape converts each row's option groups into MenuItem's
      // additive storage shape (base + adjustment) — see rowToMenu.js.
      const payload = finalRows.map((r, i) => ({
        vendor_id: vendorId,
        category_id: catIdByName.get(r.categoryName.trim().toLowerCase()),
        name: r.name.trim(),
        description: r.description || '',
        ...rowToMenuShape(r),
        is_available: false, // inactive until the vendor publishes
        is_featured: false,
        sort_order: i,
      }));
      await base44.entities.MenuItem.bulkCreate(payload);

      if (mode === 'replace' && existingItems.length > 0) {
        const oldItemIds = existingItems.map((x) => x.id);
        if (oldItemIds.length) {
          await base44.entities.MenuItem.deleteMany({ vendor_id: vendorId, id: { $in: oldItemIds } });
        }
        const keptCatIds = new Set(
          [...createdCategoryIds, ...categories.filter((c) => catIdByName.has(c.name.trim().toLowerCase())).map((c) => c.id)]
        );
        const oldCatIds = categories.filter((c) => !keptCatIds.has(c.id)).map((c) => c.id);
        if (oldCatIds.length) {
          await base44.entities.Category.deleteMany({ vendor_id: vendorId, id: { $in: oldCatIds } });
        }
      }

      setImportResult({ items: finalRows.length, cats: new Set(finalRows.map((r) => r.categoryName.trim())).size });
      setStep('done');
      onImportComplete?.();
    } catch (e) {
      // Roll back the created categories so nothing partial is left.
      for (const id of createdCategoryIds) {
        try { await base44.entities.Category.delete(id); } catch {}
      }
      setStep('review');
      toast.error('Import failed and nothing was saved: ' + (e?.message || 'please try again.'));
    }
  };

  const needPrice = rows.filter((r) => r.price === null || r.price === '').length;
  const needDecision = rows.filter(rowNeedsDecision).length;
  const currency = effectiveUser?.vendor_currency || '';
  const wide = step === 'review' || step === 'saving';

  return (
    <>
      <div onClick={() => setOpen(true)}>{children}</div>
      <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
        <DialogContent
          className={`${wide ? 'max-w-5xl' : 'max-w-2xl'} max-h-[85vh] overflow-hidden flex flex-col`}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Camera className="w-5 h-5 text-blue-600" />
              Import Menu from Photos
              <Badge variant="outline" className="text-blue-700 border-blue-200">
                <Sparkles className="w-3 h-3 mr-1" />AI
              </Badge>
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto">
            {locked ? (
              <div className="text-center py-10 space-y-3">
                <p className="text-lg font-bold text-gray-800">
                  Photo menu import is a {PLANS_BY_ID.standard.name} plan feature
                </p>
                <p className="text-sm text-gray-500 max-w-md mx-auto">
                  AI reads your printed menu so you don't have to type it. Upgrade to {PLANS_BY_ID.standard.name} or above to
                  use it — CSV and GloriaFood import stay free on every plan.
                </p>
              </div>
            ) : step === 'upload' || step === 'extracting' ? (
              <UploadStep
                images={images}
                extracting={step === 'extracting'}
                extractPhase={extractPhase}
                extractProgress={extractProgress}
                error={uploadError}
                onAddFiles={addFiles}
                onRemoveImage={removeImage}
                onExtract={extract}
              />
            ) : step === 'review' || step === 'saving' ? (
              <ReviewStep
                rows={rows}
                images={images.filter((x) => x.fileUrl)}
                failedImages={failedImages}
                currency={currency}
                existingCount={existingItems.length}
                mode={mode}
                setMode={setMode}
                onPatchRow={patchRow}
                onDeleteRow={deleteRow}
                onDeleteCategory={deleteCategory}
              />
            ) : (
              <SaveStep
                importedCount={importResult?.items || 0}
                categoryCount={importResult?.cats || 0}
                failedImages={failedImages}
                onClose={handleClose}
              />
            )}
          </div>

          {(step === 'review' || step === 'saving') && (
            <div className="border-t pt-4 flex items-center justify-between shrink-0">
              <p className="text-sm text-gray-500">
                {needPrice > 0
                  ? `${needPrice} item${needPrice === 1 ? '' : 's'} still need a price`
                  : needDecision > 0
                    ? `${needDecision} item${needDecision === 1 ? '' : 's'} still need option prices confirmed`
                    : `${rows.length} item${rows.length === 1 ? '' : 's'} ready to import${mode === 'replace' ? ' — replacing your current menu' : ''}`}
              </p>
              <Button
                onClick={save}
                disabled={step === 'saving' || needPrice > 0 || needDecision > 0 || rows.length === 0}
                className="bg-blue-600 hover:bg-blue-700"
              >
                {step === 'saving' ? (
                  <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Saving…</>
                ) : (
                  <>Import {rows.length} item{rows.length === 1 ? '' : 's'}</>
                )}
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}