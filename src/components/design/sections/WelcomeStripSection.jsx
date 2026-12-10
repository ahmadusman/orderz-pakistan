import React, { useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Upload, X } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { toast } from '@/lib/dialogs';
import { DESIGN_SETTINGS_BY_ID } from '@/lib/designSettingsRegistry';
import { WELCOME_FONT_STACKS, WELCOME_SIZE_PX } from '@/lib/welcomeStrip';

// Classic Design 1 — welcome strip settings.
//
// A row that sits inside the brand header, between the customer address and the
// search bar: the vendor's PNG (transparency kept) on the left with a message
// beside it. Presentational — every change goes into the Design Studio draft via
// `sc`, so undo / revert / publish and the phone preview work as usual, and the
// style previews here use the exact stack and px size the live menu renders.

const HEX = /^#[0-9a-fA-F]{6}$/;

export default function WelcomeStripSection({ config, sc }) {
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  const fontOptions = DESIGN_SETTINGS_BY_ID.welcome_strip_font?.options || Object.keys(WELCOME_FONT_STACKS);
  const sizeOptions = DESIGN_SETTINGS_BY_ID.welcome_strip_size?.options || Object.keys(WELCOME_SIZE_PX);

  const enabled = config.welcome_strip_enabled === true;
  const text = config.welcome_strip_text || '';
  const image = config.welcome_strip_image || '';
  const colour = config.welcome_strip_color || '';
  const font = config.welcome_strip_font || 'System';
  const size = config.welcome_strip_size || 'Medium';

  const upload = async (file) => {
    if (!file) return;
    if (file.type !== 'image/png') {
      toast.error('Please upload a PNG — transparency has to survive.');
      return;
    }
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      sc({ welcome_strip_image: file_url });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Welcome strip</p>
          <p className="text-xs text-muted-foreground">
            Shows in the brand header, between the customer address and the search bar.
          </p>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={(v) => sc({ welcome_strip_enabled: v })}
          aria-label="Show the welcome strip"
        />
      </div>

      <div className={enabled ? 'space-y-3' : 'space-y-3 opacity-60'}>
        <div className="space-y-1">
          <Label className="text-xs">Message</Label>
          <Input
            value={text}
            onChange={(e) => sc({ welcome_strip_text: e.target.value })}
            placeholder="e.g. Free spring rolls on orders over $40"
          />
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Image (PNG, transparent background)</Label>
          <div className="flex items-center gap-2">
            {image ? (
              <div className="flex items-center gap-2 rounded-md border bg-muted/40 p-1.5">
                <img src={image} alt="" style={{ height: 36, width: 'auto', maxWidth: 80, objectFit: 'contain' }} />
                <button
                  type="button"
                  onClick={() => sc({ welcome_strip_image: '' })}
                  aria-label="Remove image"
                  className="text-muted-foreground hover:text-foreground"
                >
                  <X size={14} />
                </button>
              </div>
            ) : null}
            <input
              ref={fileRef}
              type="file"
              accept="image/png"
              className="hidden"
              onChange={(e) => upload(e.target.files?.[0])}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
            >
              <Upload className="mr-1.5 h-3.5 w-3.5" />
              {uploading ? 'Uploading...' : image ? 'Replace PNG' : 'Upload PNG'}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">Text colour</Label>
            <div className="flex items-center gap-1.5">
              <input
                type="color"
                aria-label="Text colour"
                value={HEX.test(colour) ? colour : '#ffffff'}
                onChange={(e) => sc({ welcome_strip_color: e.target.value })}
                className="h-9 w-9 cursor-pointer rounded-md border bg-background p-0.5"
              />
              <Input
                value={colour}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  if (!v) return sc({ welcome_strip_color: '' });
                  const hex = v.startsWith('#') ? v : `#${v}`;
                  if (/^#[0-9a-fA-F]{0,6}$/.test(hex)) sc({ welcome_strip_color: hex });
                }}
                placeholder="Auto"
                className="h-9"
              />
            </div>
            <button
              type="button"
              onClick={() => sc({ welcome_strip_color: '' })}
              className="text-[11px] text-muted-foreground underline-offset-2 hover:underline"
            >
              {colour ? 'Use auto contrast' : 'Auto contrast (recommended)'}
            </button>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">Font</Label>
            <Select value={font} onValueChange={(v) => sc({ welcome_strip_font: v })}>
              <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {fontOptions.map((option) => (
                  <SelectItem key={option} value={option}>{option}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Size</Label>
          <div
            role="group"
            aria-label="Welcome message size"
            className="inline-flex rounded-lg border bg-muted/40 p-0.5"
          >
            {sizeOptions.map((option) => {
              const active = size === option;
              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={active}
                  onClick={() => sc({ welcome_strip_size: option })}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${active ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                >
                  {option}
                </button>
              );
            })}
          </div>
        </div>

        {/* Style preview — same stack/px the menu renders, so what's chosen
            here is what the customer sees. */}
        {(text || image) && (
          <div className="flex items-center gap-2.5 rounded-md bg-slate-900 px-3 py-2">
            {image && (
              <img src={image} alt="" style={{ height: 28, width: 'auto', maxWidth: 60, objectFit: 'contain', flexShrink: 0 }} />
            )}
            {text && (
              <p
                className="min-w-0"
                style={{
                  fontFamily: WELCOME_FONT_STACKS[font] || WELCOME_FONT_STACKS.System,
                  fontSize: (WELCOME_SIZE_PX[size] || WELCOME_SIZE_PX.Medium) * 0.85,
                  color: HEX.test(colour) ? colour : '#ffffff',
                  fontWeight: 600,
                  lineHeight: 1.3,
                }}
              >
                {text}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}