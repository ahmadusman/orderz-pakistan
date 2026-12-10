import React, { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, Camera, X, AlertTriangle, FileImage } from 'lucide-react';

// Per-image thumbnail with a remove control; HEIC/PDF that the browser
// cannot render fall back to a document tile instead of a broken image.
function Thumb({ image, onRemove }) {
  return (
    <div className="relative group rounded-xl border border-gray-200 overflow-hidden bg-gray-50">
      {image.previewUrl ? (
        <img
          src={image.previewUrl}
          alt={image.name}
          className="w-full h-28 object-cover"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
            e.currentTarget.parentElement.querySelector('[data-fallback]')?.style.setProperty('display', 'flex');
          }}
        />
      ) : null}
      <div
        data-fallback
        style={{ display: image.previewUrl ? 'none' : 'flex' }}
        className="w-full h-28 items-center justify-center text-gray-400"
      >
        <FileImage className="w-8 h-8" />
      </div>
      <button
        type="button"
        onClick={() => onRemove(image.id)}
        aria-label={`Remove ${image.name}`}
        className="absolute top-1 right-1 bg-black/70 text-white rounded-full p-1 hover:bg-black"
      >
        <X className="w-3.5 h-3.5" />
      </button>
      <div className="p-2">
        <p className="text-xs text-gray-600 truncate">{image.name}</p>
        {image.warning ? (
          <Badge variant="outline" className="mt-1 bg-amber-50 border-amber-300 text-amber-700 text-[10px] whitespace-normal text-left leading-tight">
            <AlertTriangle className="w-2.5 h-2.5 mr-0.5 shrink-0" />
            {image.warning}
          </Badge>
        ) : null}
      </div>
    </div>
  );
}

export default function UploadStep({
  images,
  extracting,
  extractPhase,
  extractProgress,
  error,
  onAddFiles,
  onRemoveImage,
  onExtract,
}) {
  const inputRef = useRef(null);

  return (
    <div className="space-y-4">
      <div className="rounded-xl p-4 border bg-blue-50 border-blue-200">
        <p className="text-sm font-medium text-gray-700">
          Photograph your printed menu and upload the pages
        </p>
        <p className="text-xs text-gray-500 mt-1">
          JPEG, PNG, HEIC or PDF · up to 8 pages, 10 MB each. AI reads each page — you check and correct everything before it saves.
        </p>
      </div>

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="w-full border-2 border-dashed border-gray-300 rounded-xl py-8 text-center hover:border-blue-400 hover:bg-blue-50/40 transition"
      >
        <Camera className="w-8 h-8 mx-auto text-gray-400" />
        <p className="text-sm font-medium text-gray-600 mt-2">Choose menu photos</p>
        <p className="text-xs text-gray-400">A menu is rarely one page — select several at once</p>
      </button>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.heic,.heif,.pdf,image/jpeg,image/png,image/heic,image/heif,application/pdf"
        className="hidden"
        onChange={(e) => {
          onAddFiles(Array.from(e.target.files || []));
          e.target.value = '';
        }}
      />

      {images.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {images.map((img) => (
            <Thumb key={img.id} image={img} onRemove={onRemoveImage} />
          ))}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg p-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>{error}</div>
        </div>
      )}

      {extracting ? (
        <div className="flex items-center gap-2 text-sm text-blue-700 bg-blue-50 border border-blue-200 rounded-lg p-3">
          <Loader2 className="w-4 h-4 animate-spin" />
          {extractPhase === 'read'
            ? 'Reading your menu with AI…'
            : `Uploading photo ${extractProgress.done} of ${extractProgress.total}…`}
        </div>
      ) : (
        <Button
          onClick={onExtract}
          disabled={images.length === 0}
          className="w-full bg-blue-600 hover:bg-blue-700"
        >
          <Camera className="w-4 h-4 mr-2" />
          Read {images.length > 0 ? images.length : ''} menu photo{images.length === 1 ? '' : 's'} with AI
        </Button>
      )}
    </div>
  );
}