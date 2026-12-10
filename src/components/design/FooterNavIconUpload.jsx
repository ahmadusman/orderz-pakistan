import React, { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/lib/dialogs';
import { base44 } from '@/api/base44Client';
import { Loader2, Trash2, Upload as UploadIcon } from 'lucide-react';
import FooterNavIcon from '@/components/webmenu/FooterNavIcon';

const MAX_PROCESS_BYTES = 20 * 1024 * 1024; // above this we can't process — below it we downscale instead of rejecting
const MAX_SVG_BYTES = 512 * 1024;
const OUTPUT_PX = 256;
const ACCEPTED = 'image/png,image/jpeg,image/webp,image/svg+xml';

function readImage(url) {
  return new Promise((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = () => reject(new Error('decode'));
    im.src = url;
  });
}

/**
 * Loads a raster file, center-covers it to a square, downscales to 256px and
 * measures how much of the result is transparent — used to pick the default
 * rendering (full colour vs tinted silhouette) the vendor can confirm in the
 * preview. Nothing is rejected for being non-square or large: it is cropped
 * and scaled, with the result shown before upload.
 */
async function processRaster(file) {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await readImage(objectUrl);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error('decode');
    const side = Math.min(w, h);
    const sx = (w - side) / 2;
    const sy = (h - side) / 2;
    const out = Math.round(Math.min(1, OUTPUT_PX / side) * side);
    const canvas = document.createElement('canvas');
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, sx, sy, side, side, 0, 0, out, out);
    const data = ctx.getImageData(0, 0, out, out).data;
    let clear = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 250) clear++;
    const transparentFraction = clear / (out * out);
    const previewUrl = canvas.toDataURL('image/png');
    const blob = await new Promise((resolve) => canvas.toBlob((b) => resolve(b), 'image/png'));
    return { previewUrl, blob, transparentFraction, cropped: Math.abs(w / h - 1) > 0.05 };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * FooterNavIconUpload — custom icon control for every footer-nav slot.
 *
 * Accepts PNG, JPG, WEBP and SVG. Non-square rasters are center-cropped to a
 * square and anything oversized is downscaled to 256px — the vendor confirms
 * the crop in a preview before upload instead of getting a rejection. Opaque
 * artwork defaults to FULL-COLOUR rendering; largely transparent artwork
 * defaults to the tinted-silhouette rendering; the vendor picks in the preview
 * and both treatments are shown live before upload.
 */
export default function FooterNavIconUpload({ item, activeColor, onChange }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [iconDraft, setIconDraft] = useState(null); // { previewUrl, blob, transparentFraction, treatment }
  const icon = item?.icon && item.icon.type === 'upload' ? item.icon : null;
  const url = icon?.url || null;

  const handleFile = async (file) => {
    if (!file) return;
    const isSvg = file.type === 'image/svg+xml';
    if (!isSvg && !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      toast.error(`That file is a ${file.type ? file.type.replace('image/', '').toUpperCase() : 'format'} — footer icons accept PNG, JPG, WEBP or SVG.`);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    if (isSvg && file.size > MAX_SVG_BYTES) {
      toast.error('That SVG is over 512 KB — please simplify or export a smaller file.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    if (!isSvg && file.size > MAX_PROCESS_BYTES) {
      toast.error(`That file is ${(file.size / (1024 * 1024)).toFixed(1)} MB — too large to process. Please use an image under 20 MB.`);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    setBusy(true);
    try {
      if (isSvg) {
        // SVGs are vector art: no canvas processing. Rendered full colour.
        setIconDraft({ svgUrl: objectUrlFor(file), transparentFraction: 0, treatment: 'full', isSvg: true });
      } else {
        const r = await processRaster(file);
        setIconDraft({ ...r, treatment: r.transparentFraction > 0.3 ? 'tint' : 'full', isSvg: false });
      }
    } catch {
      toast.error('That image could not be read — it may be corrupted or in an unsupported format.');
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  const objectUrlFor = (file) => URL.createObjectURL(file);

  const confirmUpload = async () => {
    setBusy(true);
    try {
      const opaque = iconDraft.treatment === 'full';
      let file_url;
      if (iconDraft.isSvg) {
        const blob = await fetch(iconDraft.svgUrl).then((r) => r.blob());
        ({ file_url } = await base44.integrations.Core.UploadPublicFile({ file: blob }));
      } else {
        ({ file_url } = await base44.integrations.Core.UploadPublicFile({ file: iconDraft.blob }));
      }
      onChange({ type: 'upload', url: file_url, opaque });
      setIconDraft(null);
      toast.success('Icon updated');
    } catch {
      toast.error('Could not upload the icon. Please try again.');
    }
    setBusy(false);
  };

  return (
    <div className="flex items-center gap-2 pt-2 border-t">
      <FooterNavIcon icon={icon || undefined} color={activeColor} />
      <div className="flex-1">
        <p className="text-xs font-medium text-gray-600">Custom icon (optional)</p>
        <p className="text-[11px] text-gray-400">PNG, JPG, WEBP or SVG · any shape (auto-cropped) · full colour or tinted to match</p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED}
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <Button size="sm" variant="outline" disabled={busy} onClick={() => inputRef.current?.click()}>
        {busy ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <UploadIcon className="w-3.5 h-3.5 mr-1" />}
        {url ? 'Replace' : 'Upload'}
      </Button>
      {url && (
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => onChange(null)} aria-label="Remove custom icon">
          <Trash2 className="w-3.5 h-3.5" />
        </Button>
      )}

      {/* Crop + treatment preview — the vendor confirms exactly what will appear before upload */}
      <Dialog open={Boolean(iconDraft)} onOpenChange={(open) => { if (!open) setIconDraft(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{iconDraft?.cropped ? 'Icon preview — cropped to square' : 'Icon preview'}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center gap-4 py-2">
            <img src={iconDraft?.previewUrl || iconDraft?.svgUrl} alt="Icon preview" className="w-24 h-24 rounded-lg border object-cover" />
            {!iconDraft?.isSvg && (
              <div className="grid grid-cols-2 gap-3 w-full">
                {[
                  { key: 'full', title: 'Full colour', hint: 'Your artwork as-is' },
                  { key: 'tint', title: 'Tint to match', hint: 'Silhouette in your nav colour' },
                ].map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setIconDraft((d) => ({ ...d, treatment: t.key }))}
                    className={`flex flex-col items-center gap-1 p-3 rounded-lg border-2 text-center ${iconDraft?.treatment === t.key ? 'border-blue-500 bg-blue-50' : 'border-gray-200'}`}
                  >
                    <FooterNavIcon
                      icon={{ type: 'upload', url: iconDraft?.previewUrl, opaque: t.key === 'full' }}
                      color={activeColor}
                      size={28}
                    />
                    <span className="text-xs font-medium">{t.title}</span>
                    <span className="text-[10px] text-gray-500">{t.hint}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setIconDraft(null)}>Cancel</Button>
            <Button size="sm" disabled={busy} onClick={confirmUpload}>
              {busy ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : null}
              Use this icon
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}