import React, { useRef } from 'react';
import { base44 } from '@/api/base44Client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Image as ImageIcon, Plus, Trash2, X } from 'lucide-react';

// Uploads one image to public storage and reports the URL back.
function ImageField({ value, onChange, uploading, setUploading, label, hint }) {
  const inputRef = useRef(null);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      onChange(file_url);
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };
  return (
    <div>
      <Label className="text-sm">{label}</Label>
      {hint ? <p className="text-xs text-muted-foreground mb-2">{hint}</p> : null}
      <div className="flex items-center gap-3 mt-2">
        {value ? (
          <img src={value} alt="" className="h-14 w-20 rounded-md object-cover border" />
        ) : (
          <div className="h-14 w-20 rounded-md border border-dashed flex items-center justify-center text-gray-300">
            <ImageIcon className="w-5 h-5" />
          </div>
        )}
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={pick} />
        <Button type="button" size="sm" variant="outline" disabled={uploading} onClick={() => inputRef.current?.click()}>
          {uploading ? 'Uploading…' : value ? 'Replace' : 'Upload'}
        </Button>
        {value ? (
          <Button type="button" size="sm" variant="ghost" onClick={() => onChange('')}>
            <X className="w-4 h-4" />
          </Button>
        ) : null}
      </div>
    </div>
  );
}

// Showcase (web-only) layout settings: promo bar, tagline, hero and page
// background images, the between-sections promo banners, and the optional
// payment badge row.
export default function ShowcaseCard({ config, setConfig, uploading, setUploading }) {
  const banners = config.showcase_banners || [];

  const setBanner = (index, patch) => {
    const next = banners.map((b, i) => (i === index ? { ...b, ...patch } : b));
    setConfig({ ...config, showcase_banners: next });
  };
  const addBanner = () => setConfig({ ...config, showcase_banners: [...banners, { image_url: '', link: '' }] });
  const removeBanner = (index) => setConfig({ ...config, showcase_banners: banners.filter((_, i) => i !== index) });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Showcase layout</CardTitle>
        <CardDescription>
          Web only — the storefront page on desktop and tablet. Your phone menu keeps its own layout.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <Label className="text-sm">Promo bar text</Label>
            <Input
              className="mt-2"
              value={config.showcase_promo_text || ''}
              placeholder="Free delivery over $30"
              onChange={(e) => setConfig({ ...config, showcase_promo_text: e.target.value })}
            />
            <p className="text-xs text-muted-foreground mt-1">Thin bar at the very top. Leave empty to hide it.</p>
          </div>
          <div>
            <Label className="text-sm">Tagline</Label>
            <Input
              className="mt-2"
              value={config.showcase_tagline || ''}
              placeholder="Take away · Dine-in · Delivery"
              onChange={(e) => setConfig({ ...config, showcase_tagline: e.target.value })}
            />
            <p className="text-xs text-muted-foreground mt-1">Shown under your store name in the hero.</p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <ImageField
            label="Hero image"
            hint="Falls back to your header image when empty."
            value={config.showcase_hero_image || ''}
            onChange={(url) => setConfig({ ...config, showcase_hero_image: url })}
            uploading={uploading}
            setUploading={setUploading}
          />
          <ImageField
            label="Page background"
            hint="Sits behind all content, softened so text stays readable."
            value={config.showcase_bg_image || ''}
            onChange={(url) => setConfig({ ...config, showcase_bg_image: url })}
            uploading={uploading}
            setUploading={setUploading}
          />
        </div>

        <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
          <div>
            <Label className="text-sm">Show payment badges</Label>
            <p className="text-xs text-muted-foreground mt-1">
              A row of accepted-payment labels under the hero. Turn on only for the methods you take.
            </p>
          </div>
          <Switch
            checked={!!config.showcase_show_payment_badges}
            onCheckedChange={(v) => setConfig({ ...config, showcase_show_payment_badges: v })}
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <div>
              <Label className="text-sm">Promo banners</Label>
              <p className="text-xs text-muted-foreground mt-1">
                Full-width banners between menu sections, one after every two categories.
              </p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={addBanner}>
              <Plus className="w-4 h-4 mr-1" />
              Add
            </Button>
          </div>

          <div className="mt-3 space-y-3">
            {banners.length === 0 ? (
              <p className="text-sm text-muted-foreground">No banners yet.</p>
            ) : null}
            {banners.map((banner, index) => (
              <div key={index} className="rounded-lg border p-3 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <ImageField
                    label={`Banner ${index + 1}`}
                    value={banner.image_url || ''}
                    onChange={(url) => setBanner(index, { image_url: url })}
                    uploading={uploading}
                    setUploading={setUploading}
                  />
                  <Button type="button" size="sm" variant="ghost" onClick={() => removeBanner(index)}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
                <div>
                  <Label className="text-xs">Link (optional)</Label>
                  <Input
                    className="mt-1"
                    value={banner.link || ''}
                    placeholder="https://… or a page path"
                    onChange={(e) => setBanner(index, { link: e.target.value })}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}