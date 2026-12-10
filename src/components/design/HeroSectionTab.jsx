import { toast } from '@/lib/dialogs';
import React from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Upload, X, Wand2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';

export default function HeroSectionTab({ config, setConfig, user, setUser, uploading, setUploading }) {
  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(prev => ({ ...prev, heroBg: true }));
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      setUser(prev => ({ ...prev, vendor_header_bg_image: file_url }));
    } catch {
      toast.error('Failed to upload hero background image');
    }
    setUploading(prev => ({ ...prev, heroBg: false }));
  };

  const heroHeight = config.hero_height || 220;
  const overlay = config.hero_overlay_opacity ?? 20;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Wand2 className="w-5 h-5 text-purple-600" />
          Hero Section
        </CardTitle>
        <CardDescription>
          Edit the headline, subheadline, and background image shown at the top of your web menu
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-center justify-between py-2">
          <div>
            <Label htmlFor="hero_enabled">Enable Hero Section</Label>
            <p className="text-sm text-gray-500">Display the hero text overlay on your web menu header</p>
          </div>
          <Switch
            id="hero_enabled"
            checked={config.hero_enabled === true}
            onCheckedChange={(checked) => setConfig({ ...config, hero_enabled: checked })}
          />
        </div>

        <div className="space-y-2">
          <Label>Hero Headline</Label>
          <Input
            value={config.hero_headline || ''}
            onChange={(e) => setConfig({ ...config, hero_headline: e.target.value })}
            placeholder="e.g., Authentic Flavors, Made Fresh Daily"
          />
        </div>

        <div className="space-y-2">
          <Label>Hero Subheadline</Label>
          <Textarea
            value={config.hero_subheadline || ''}
            onChange={(e) => setConfig({ ...config, hero_subheadline: e.target.value })}
            placeholder="e.g., Order online for pickup or delivery"
            rows={2}
          />
        </div>

        <div className="flex items-center justify-between py-2">
          <div>
            <Label htmlFor="hero_cta_enabled">Hero Call-to-Action Button</Label>
            <p className="text-sm text-gray-500">Show a button under the hero text linking to any page</p>
          </div>
          <Switch
            id="hero_cta_enabled"
            checked={config.hero_cta_enabled === true}
            onCheckedChange={(checked) => setConfig({ ...config, hero_cta_enabled: checked })}
          />
        </div>
        {config.hero_cta_enabled === true && (
          <>
            <div className="space-y-2">
              <Label>CTA Text</Label>
              <Input
                value={config.hero_cta_text || ''}
                onChange={(e) => setConfig({ ...config, hero_cta_text: e.target.value })}
                placeholder="e.g., Order Now"
              />
            </div>
            <div className="space-y-2">
              <Label>CTA Link (URL)</Label>
              <Input
                value={config.hero_cta_url || ''}
                onChange={(e) => setConfig({ ...config, hero_cta_url: e.target.value })}
                placeholder="https://your-site.com/order"
              />
            </div>
          </>
        )}

        <div className="space-y-2">
          <Label>Background Image</Label>
          <p className="text-xs text-gray-500">The image displayed behind your hero text on the web menu</p>
          {user?.vendor_header_bg_image ? (
            <div className="relative inline-block w-full">
              <img
                src={user.vendor_header_bg_image}
                alt="Hero background"
                className="w-full h-40 object-cover rounded-lg border-2 border-gray-200"
              />
              <Button
                size="sm"
                variant="destructive"
                className="absolute -top-2 -right-2 rounded-full w-7 h-7 p-0"
                onClick={() => setUser(prev => ({ ...prev, vendor_header_bg_image: '' }))}
              >
                <X className="w-3 h-3" />
              </Button>
            </div>
          ) : (
            <div className="border-2 border-dashed border-gray-300 rounded-lg p-6 text-center">
              <Upload className="w-8 h-8 mx-auto mb-2 text-gray-400" />
              <Input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                disabled={uploading?.heroBg}
                className="max-w-xs mx-auto cursor-pointer"
              />
              {uploading?.heroBg && <p className="text-xs text-gray-500 mt-2">Uploading...</p>}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Text Position</Label>
            <Select
              value={config.hero_text_position || 'center'}
              onValueChange={(v) => setConfig({ ...config, hero_text_position: v })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="top">Top</SelectItem>
                <SelectItem value="center">Center</SelectItem>
                <SelectItem value="bottom">Bottom</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Text Alignment</Label>
            <Select
              value={config.hero_text_align || 'center'}
              onValueChange={(v) => setConfig({ ...config, hero_text_align: v })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="left">Left</SelectItem>
                <SelectItem value="center">Center</SelectItem>
                <SelectItem value="right">Right</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>Text Color</Label>
            <div className="flex gap-2">
              <Input
                type="color"
                value={config.hero_text_color || '#FFFFFF'}
                onChange={(e) => setConfig({ ...config, hero_text_color: e.target.value })}
                className="w-16 h-10"
              />
              <Input
                value={config.hero_text_color || '#FFFFFF'}
                onChange={(e) => setConfig({ ...config, hero_text_color: e.target.value })}
                className="flex-1"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Height: {heroHeight}px</Label>
            <Input
              type="range"
              min="120"
              max="400"
              value={heroHeight}
              onChange={(e) => setConfig({ ...config, hero_height: parseInt(e.target.value) })}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Image Overlay: {overlay}%</Label>
          <Input
            type="range"
            min="0"
            max="80"
            value={overlay}
            onChange={(e) => setConfig({ ...config, hero_overlay_opacity: parseInt(e.target.value) })}
          />
          <p className="text-xs text-gray-500">Darkens the background image so text stays readable</p>
        </div>

        {/* Live Preview */}
        <div className="border-t pt-4">
          <Label className="text-base font-semibold mb-3 block">Preview</Label>
          <div
            className="relative rounded-lg overflow-hidden border"
            style={{
              height: '180px',
              background: user?.vendor_header_bg_image
                ? `url(${user.vendor_header_bg_image}) center/cover`
                : (config.header_bg || '#E5E7EB'),
            }}
          >
            <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${overlay / 100})` }} />
            <div
              className="absolute inset-0 flex px-6"
              style={{
                flexDirection: 'column',
                justifyContent: config.hero_text_position === 'top' ? 'flex-start' : config.hero_text_position === 'bottom' ? 'flex-end' : 'center',
                alignItems: config.hero_text_align === 'left' ? 'flex-start' : config.hero_text_align === 'right' ? 'flex-end' : 'center',
                textAlign: config.hero_text_align || 'center',
              }}
            >
              {config.hero_headline && (
                <h3 className="font-bold leading-tight" style={{ color: config.hero_text_color || '#FFFFFF', fontSize: '20px', textShadow: '0 2px 6px rgba(0,0,0,0.5)' }}>
                  {config.hero_headline}
                </h3>
              )}
              {config.hero_subheadline && (
                <p className="mt-1 leading-snug" style={{ color: config.hero_text_color || '#FFFFFF', fontSize: '13px', opacity: 0.95, textShadow: '0 1px 4px rgba(0,0,0,0.5)' }}>
                  {config.hero_subheadline}
                </p>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}