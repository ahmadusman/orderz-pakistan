import { toast } from '@/lib/dialogs';
import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Upload, X, Video, Sparkles, Wand2, Loader2 } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { generateVendorVideo } from '@/lib/vendorVideo';
import {
  CUISINES, REGIONS, VIDEO_STYLES,
  detectCuisineRegion, buildVideoPrompt,
} from '@/lib/cuisineDetection';

// Design Studio section for the Drill-In layout's home hero card (mobile).
// Lets the vendor use their own image or video as the card background —
// including an AI-generated food video (same cuisine/region/style flow as the
// web video header, portrait 9:16) — and toggle the customer location &
// distance row shown just under the card. Rendered only when the vendor's
// layout_variant is 'drillin'.
export default function DrillInHomeCardSection({ config, setConfig, menuItems = [], vendor = {} }) {
  const sc = (patch) => setConfig({ ...config, ...patch });
  const media = config.drillin_hero_media || 'default';
  const overlay = config.drillin_hero_overlay ?? 20;

  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | confirm | generating
  const [detected, setDetected] = useState(null);
  const [choice, setChoice] = useState({ cuisine: '', region: '', style: 'warm-rustic' });

  // Reuse the web video-header's persisted cuisine/region/style so the vendor
  // doesn't re-confirm what we already know about their restaurant.
  const hasPersisted = !!(config.header_video_cuisine && config.header_video_region);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      sc({ drillin_hero_image: file_url, drillin_hero_media: 'image' });
    } catch {
      toast.error('Failed to upload image. Please try again.');
    }
    setUploadingImage(false);
  };

  const handleVideoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      toast.error('Video file is too large. Please use a file under 50MB.');
      return;
    }
    setUploadingVideo(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      sc({ drillin_hero_video: file_url, drillin_hero_media: 'video' });
      toast.success('Video added to your Drill-In home card.');
    } catch {
      toast.error('Failed to upload video. Please try again.');
    }
    setUploadingVideo(false);
  };

  const startAiFlow = () => {
    if (menuItems.length === 0) {
      toast.error('Please add menu items first so we can analyse your cuisine.');
      return;
    }
    if (hasPersisted) {
      const p = {
        cuisine: config.header_video_cuisine,
        region: config.header_video_region,
        style: config.header_video_style || 'warm-rustic',
      };
      setChoice(p);
      setDetected({ ...p, confidence: 'high', dishFocus: null });
      setPhase('confirm');
      return;
    }
    const result = detectCuisineRegion(vendor, menuItems, config);
    setDetected(result);
    setChoice({ cuisine: result.cuisine, region: result.region, style: result.style || 'warm-rustic' });
    setPhase('confirm');
  };

  const generateVideo = async () => {
    if (!choice.cuisine || !choice.region) {
      toast.error('Please pick a cuisine and a region.');
      return;
    }
    setPhase('generating');
    try {
      const videoPrompt = buildVideoPrompt({
        cuisine: choice.cuisine,
        region: choice.region,
        style: choice.style,
        dishFocus: detected?.dishFocus || null,
      });
      // Portrait video — the Drill-In card is a tall mobile card.
      const videoUrl = await generateVendorVideo({
        prompt: videoPrompt,
        duration: 6,
        aspect_ratio: '9:16',
      });
      sc({
        drillin_hero_video: videoUrl,
        drillin_hero_media: 'video',
        header_video_cuisine: choice.cuisine,
        header_video_region: choice.region,
        header_video_style: choice.style,
      });
      setPhase('idle');
      setDetected(null);
      toast.success('AI video generated for your Drill-In home card.');
    } catch (error) {
      const errMsg = error?.response?.data?.detail || error?.data?.detail || error?.message || 'Unknown error';
      toast.error(`Failed to generate AI video: ${errMsg}. This can happen if the app is out of integration credits or the video service is busy. Please try again or upload your own video.`);
      setPhase('confirm');
    }
  };

  const busy = phase === 'generating';

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Video className="w-5 h-5 text-purple-600" />
          Drill-In Home Card (Mobile)
        </CardTitle>
        <CardDescription>
          The big card at the top of your Drill-In home screen. Use your own background image or video — or let AI generate a food video.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-2">
          <Label>Card Background</Label>
          <Select value={media} onValueChange={(v) => sc({ drillin_hero_media: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="default">Default (header image / brand gradient)</SelectItem>
              <SelectItem value="image">Custom image</SelectItem>
              <SelectItem value="video">Video</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {media === 'image' && (
          <div className="space-y-2">
            <Label>Card Background Image</Label>
            {config.drillin_hero_image ? (
              <div className="relative w-full">
                <img src={config.drillin_hero_image} alt="Card background" className="w-full h-40 object-cover rounded-lg border-2 border-gray-200" />
                <Button size="sm" variant="destructive" className="absolute -top-2 -right-2 rounded-full w-7 h-7 p-0" onClick={() => sc({ drillin_hero_image: '' })}>
                  <X className="w-3 h-3" />
                </Button>
              </div>
            ) : (
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center">
                <Upload className="w-8 h-8 mx-auto mb-2 text-gray-400" />
                <Input type="file" accept="image/*" disabled={uploadingImage} onChange={handleImageUpload} className="max-w-xs mx-auto cursor-pointer" />
                {uploadingImage && <p className="text-xs text-gray-500 mt-2">Uploading…</p>}
              </div>
            )}
          </div>
        )}

        {media === 'video' && (
          <div className="space-y-4">
            {config.drillin_hero_video ? (
              <div className="relative w-full h-40 rounded-lg border-2 border-gray-200 overflow-hidden bg-gray-100">
                <video
                  key={config.drillin_hero_video}
                  src={config.drillin_hero_video}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <Button size="sm" variant="destructive" className="absolute -top-2 -right-2 rounded-full w-7 h-7 p-0 z-10" onClick={() => sc({ drillin_hero_video: '' })}>
                  <X className="w-3 h-3" />
                </Button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center">
                  <Upload className="w-8 h-8 mx-auto mb-2 text-gray-400" />
                  <Label className="text-sm font-medium block mb-2">Upload Your Own Video</Label>
                  <p className="text-xs text-gray-500 mb-3">MP4, WebM up to 50MB. Portrait (9:16) looks best in the card.</p>
                  <Input type="file" accept="video/*" disabled={uploadingVideo} onChange={handleVideoUpload} className="max-w-xs mx-auto cursor-pointer" />
                  {uploadingVideo && <p className="text-xs text-gray-500 mt-2">Uploading video…</p>}
                </div>

                <div className="flex items-center gap-4">
                  <div className="flex-1 h-px bg-gray-300" />
                  <span className="text-sm text-gray-500 font-medium">OR</span>
                  <div className="flex-1 h-px bg-gray-300" />
                </div>

                <div className="border-2 border-purple-200 rounded-lg p-4 bg-gradient-to-br from-purple-50 to-pink-50 space-y-3">
                  <div className="flex items-center gap-2">
                    <Wand2 className="w-5 h-5 text-purple-600" />
                    <Label className="font-semibold text-purple-900">AI Video Generator</Label>
                    <Badge className="bg-purple-500">AI</Badge>
                  </div>
                  <p className="text-sm text-purple-800">
                    We analyse your menu and location, detect your cuisine and region, then generate a cinematic portrait food video for the card. You confirm before anything is generated.
                  </p>
                  {menuItems.length > 0 && (
                    <p className="text-xs text-purple-600">📋 Found {menuItems.length} menu items to analyse</p>
                  )}

                  {phase === 'confirm' && detected && (
                    <div className="bg-white rounded-lg p-3 border border-purple-200 space-y-3">
                      <div className="grid grid-cols-1 gap-2">
                        <div>
                          <Label className="text-xs text-gray-600">Cuisine</Label>
                          <Select value={choice.cuisine} onValueChange={(v) => setChoice((c) => ({ ...c, cuisine: v }))}>
                            <SelectTrigger className="mt-1"><SelectValue placeholder="Pick cuisine" /></SelectTrigger>
                            <SelectContent>
                              {CUISINES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label className="text-xs text-gray-600">Region</Label>
                          <Select value={choice.region} onValueChange={(v) => setChoice((c) => ({ ...c, region: v }))}>
                            <SelectTrigger className="mt-1"><SelectValue placeholder="Pick region" /></SelectTrigger>
                            <SelectContent>
                              {REGIONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                        <div>
                          <Label className="text-xs text-gray-600">Style</Label>
                          <Select value={choice.style} onValueChange={(v) => setChoice((c) => ({ ...c, style: v }))}>
                            <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {VIDEO_STYLES.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                      <div className="flex gap-2 pt-1">
                        <Button
                          onClick={generateVideo}
                          disabled={!choice.cuisine || !choice.region || busy}
                          className="flex-1 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
                        >
                          <Sparkles className="w-4 h-4 mr-2" />
                          Generate video
                        </Button>
                        <Button variant="outline" onClick={() => { setPhase('idle'); setDetected(null); }} disabled={busy}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}

                  {phase === 'idle' && (
                    <Button
                      onClick={startAiFlow}
                      disabled={menuItems.length === 0}
                      className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
                    >
                      <Sparkles className="w-4 h-4 mr-2" />
                      Generate AI Video from My Cuisine
                    </Button>
                  )}

                  {phase === 'generating' && (
                    <>
                      <Button disabled className="w-full bg-gradient-to-r from-purple-600 to-pink-600">
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Generating video…
                      </Button>
                      <p className="text-xs text-purple-600 text-center">⏳ Takes 30-60 seconds. Please keep this tab open.</p>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {(media === 'image' || media === 'video') && (
          <div className="space-y-2">
            <Label>Overlay Darkness: {overlay}%</Label>
            <Input
              type="range"
              min="0"
              max="80"
              value={overlay}
              onChange={(e) => sc({ drillin_hero_overlay: +e.target.value })}
            />
            <p className="text-xs text-gray-500">Darkens the background so the greeting, store name and button stay readable</p>
          </div>
        )}

        <div className="space-y-2">
          <Label>Card Greeting (optional)</Label>
          <Input
            value={config.drillin_hero_headline || ''}
            onChange={(e) => sc({ drillin_hero_headline: e.target.value })}
            placeholder="e.g. Ramadan Mubarak"
          />
          <p className="text-xs text-gray-500">
            Rendered over the card background, above your store name. AI-generated headers never contain lettering — set the greeting here so it stays sharp, correct and editable.
          </p>
        </div>

        <div className="flex items-center justify-between p-3 border rounded-lg">
          <div>
            <Label className="text-sm">Show Location &amp; Distance Row</Label>
            <p className="text-xs text-gray-500">Customer location on one side, restaurant distance on the other — tapping distance opens a route map (needs your store's map pin)</p>
          </div>
          <Switch
            checked={config.drillin_show_location_row !== false}
            onCheckedChange={(v) => sc({ drillin_show_location_row: v })}
          />
        </div>
      </CardContent>
    </Card>
  );
}