import { toast } from '@/lib/dialogs';
import React, { useState, useRef, useEffect } from 'react';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Upload, X, Video, Sparkles, Wand2, Loader2, Play, AlertTriangle } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { generateVendorVideo } from '@/lib/vendorVideo';
import {
  CUISINES, REGIONS, VIDEO_STYLES,
  detectCuisineRegion, buildVideoPrompt,
} from '@/lib/cuisineDetection';
import {
  useVideoHeaderStatus, setVideoPreparing, setVideoLoading, resetVideoStatus,
  reportVideoReady, reportVideoError,
} from '@/lib/videoHeaderState';

export default function VideoHeaderSection({ config, setConfig, menuItems = [], vendor = {} }) {
  const sc = (patch) => setConfig({ ...config, ...patch });
  const vstatus = useVideoHeaderStatus();

  const [uploading, setUploading] = useState(false);
  const [phase, setPhase] = useState('idle'); // idle | analyzing | confirm | generating
  const [detected, setDetected] = useState(null);
  const [choice, setChoice] = useState({ cuisine: '', region: '', style: 'warm-rustic' });
  const [genStep, setGenStep] = useState('');

  // Debounced sliders: label updates instantly, preview updates ~100ms later.
  const [hDraft, setHDraft] = useState(config.header_video_height || 220);
  const [oDraft, setODraft] = useState(config.header_video_overlay ?? 20);
  const hTimer = useRef(null);
  const oTimer = useRef(null);

  useEffect(() => { setHDraft(config.header_video_height || 220); }, [config.header_video_height]);
  useEffect(() => { setODraft(config.header_video_overlay ?? 20); }, [config.header_video_overlay]);

  const onHeight = (v) => {
    setHDraft(v);
    clearTimeout(hTimer.current);
    hTimer.current = setTimeout(() => sc({ header_video_height: v }), 100);
  };
  const onOverlay = (v) => {
    setODraft(v);
    clearTimeout(oTimer.current);
    oTimer.current = setTimeout(() => sc({ header_video_overlay: v }), 100);
  };

  const persisted = {
    cuisine: config.header_video_cuisine,
    region: config.header_video_region,
    style: config.header_video_style || 'warm-rustic',
  };
  const hasPersisted = !!(persisted.cuisine && persisted.region);

  const poster = vendor?.vendor_header_bg_image || '';

  const handleVideoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      toast.error('Video file is too large. Please use a file under 50MB.');
      return;
    }
    setUploading(true);
    setVideoPreparing(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      // The vendor's OWN header clip — saved on design_config, never as a Banner.
      sc({ header_video_url: file_url, header_video_poster: poster || '', header_video_enabled: true });
      setVideoLoading();
    } catch (error) {
      toast.error('Failed to upload video. Please try again.');
      resetVideoStatus();
    }
    setUploading(false);
  };

  const removeVideo = () => {
    resetVideoStatus();
    sc({ header_video_url: '', header_video_poster: '', header_video_enabled: false });
  };

  const startFlow = () => {
    if (menuItems.length === 0) {
      toast.error('Please add menu items first so we can analyse your cuisine.');
      return;
    }
    if (hasPersisted) {
      setChoice({ cuisine: persisted.cuisine, region: persisted.region, style: persisted.style });
      setDetected({ cuisine: persisted.cuisine, region: persisted.region, style: persisted.style, confidence: 'high', dishFocus: null });
      setPhase('confirm');
      return;
    }
    setPhase('analyzing');
    setTimeout(() => {
      const result = detectCuisineRegion(vendor, menuItems, config);
      setDetected(result);
      setChoice({ cuisine: result.cuisine, region: result.region, style: result.style || 'warm-rustic' });
      setPhase('confirm');
    }, 350);
  };

  const cancelConfirm = () => {
    setPhase('idle');
    setDetected(null);
  };

  const generateVideo = async () => {
    if (!choice.cuisine || !choice.region) {
      toast.error('Please pick a cuisine and a region.');
      return;
    }
    setPhase('generating');
    setVideoPreparing(true);
    setGenStep('Building prompt & generating video…');
    try {
      const dishFocus = detected?.dishFocus || null;
      const videoPrompt = buildVideoPrompt({
        cuisine: choice.cuisine,
        region: choice.region,
        style: choice.style,
        dishFocus,
      });

      const videoUrl = await generateVendorVideo({
        prompt: videoPrompt,
        duration: 6,
        aspect_ratio: '16:9',
      });

      // Saved to the vendor's own header-video fields (design_config), never to
      // a Banner — banner videos stay with the banner carousel.
      sc({
        header_video_url: videoUrl,
        header_video_poster: poster || '',
        header_video_enabled: true,
        header_video_cuisine: choice.cuisine,
        header_video_region: choice.region,
        header_video_style: choice.style,
      });
      setVideoLoading();
      setGenStep('');
      setPhase('idle');
      setDetected(null);
      toast.success('AI video generated.');
    } catch (error) {
      console.error('AI video generation failed:', error);
      const errMsg = error?.response?.data?.detail || error?.data?.detail || error?.message || 'Unknown error';
      toast.error(`Failed to generate AI video: ${errMsg}. This can happen if the app is out of integration credits or the video service is busy. Please try again or upload your own video.`);
      setGenStep('');
      resetVideoStatus();
      setPhase('confirm');
    }
  };

  const busy = phase === 'analyzing' || phase === 'generating';
  const url = config.header_video_url;
  const preparing = vstatus.preparing || uploading || phase === 'generating';
  const showBoxSkeleton = preparing || (vstatus.status === 'loading');
  const showBoxError = vstatus.status === 'error';
  const showBoxReady = vstatus.status === 'ready';

  let statusMsg = null;
  if (url) {
    if (showBoxError) {
      statusMsg = (
        <p className="text-xs text-red-600 flex items-center gap-1">
          <AlertTriangle className="w-3 h-3" /> Video couldn't load — showing your header image instead.
        </p>
      );
    } else if (showBoxReady) {
      statusMsg = (
        <p className="text-xs text-green-600 flex items-center gap-1">
          <Sparkles className="w-3 h-3" /> Video header is active. It will loop in your customer menu header.
        </p>
      );
    } else {
      statusMsg = (
        <p className="text-xs text-amber-600 flex items-center gap-1">
          <Loader2 className="w-3 h-3 animate-spin" /> Preparing your video…
        </p>
      );
    }
  }

  return (
    <div className="border-t pt-4 space-y-4">
      <div className="flex items-center gap-2">
        <Video className="w-5 h-5 text-purple-600" />
        <Label className="font-semibold text-base">Video Header</Label>
        <Badge className="bg-purple-500">NEW</Badge>
      </div>
      <p className="text-sm text-gray-500 -mt-2">
        Add a video as your header background instead of a static image. Upload your own or let AI generate one based on your cuisine.
        This is your header clip — it plays in the Classic menu header, and is separate from the banner carousel below it.
      </p>

      <div className="flex items-center justify-between p-3 border rounded-lg">
        <div>
          <Label className="text-sm">Enable Video Header</Label>
          <p className="text-xs text-gray-500">Show video instead of image in the header</p>
        </div>
        <Switch
          checked={config.header_video_enabled === true}
          onCheckedChange={(v) => sc({ header_video_enabled: v })}
        />
      </div>

      {config.header_video_enabled && (
        <div className="space-y-4">
          {/* Video Preview — never a blank box */}
          {url ? (
            <div className="space-y-3">
              <div className="relative w-full h-32 rounded-lg border-2 border-gray-200 overflow-hidden bg-gray-100">
                {/* The video itself remounts (key=url) so a new src always starts playing.
                    Load/error events drive the shared status store — without them the
                    "Preparing your video…" skeleton never clears after generation/upload. */}
                {!showBoxError && (
                  <video
                    key={url}
                    src={url}
                    poster={poster || undefined}
                    autoPlay
                    loop
                    muted={config.header_video_muted !== false}
                    playsInline
                    onLoadedData={reportVideoReady}
                    onCanPlay={reportVideoReady}
                    onError={reportVideoError}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                )}
                {/* Fallback header image shown when the video errors (or as poster bg) */}
                {showBoxError && poster && (
                  <img src={poster} alt="Header" className="absolute inset-0 w-full h-full object-cover" />
                )}
                {/* Play badge so the box is never blank/grey */}
                {!showBoxSkeleton && !showBoxError && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-10 h-10 rounded-full bg-black/40 backdrop-blur flex items-center justify-center">
                      <Play className="w-4 h-4 text-white fill-white" />
                    </div>
                  </div>
                )}
                {/* Shimmer skeleton while uploading / generating / buffering */}
                {showBoxSkeleton && (
                  <div className="absolute inset-0 animate-pulse bg-gradient-to-r from-gray-200 via-gray-300 to-gray-200 flex items-center justify-center">
                    <span className="text-xs text-gray-600 flex items-center gap-1.5">
                      <Loader2 className="w-3 h-3 animate-spin" /> Preparing your video…
                    </span>
                  </div>
                )}
                <Button
                  size="sm"
                  variant="destructive"
                  className="absolute -top-2 -right-2 rounded-full w-7 h-7 p-0 z-10"
                  onClick={removeVideo}
                >
                  <X className="w-3 h-3" />
                </Button>
              </div>
              {statusMsg}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Upload Video */}
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center">
                <Upload className="w-8 h-8 mx-auto mb-2 text-gray-400" />
                <Label className="text-sm font-medium block mb-2">Upload Your Own Video</Label>
                <p className="text-xs text-gray-500 mb-3">MP4, WebM up to 50MB. Recommended: 16:9 landscape, 6-10 seconds.</p>
                <Input
                  type="file"
                  accept="video/*"
                  disabled={uploading}
                  onChange={handleVideoUpload}
                  className="max-w-xs mx-auto cursor-pointer"
                />
                {uploading && <p className="text-xs text-gray-500 mt-2 flex items-center justify-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> Uploading video...</p>}
              </div>

              {/* OR Divider */}
              <div className="flex items-center gap-4">
                <div className="flex-1 h-px bg-gray-300" />
                <span className="text-sm text-gray-500 font-medium">OR</span>
                <div className="flex-1 h-px bg-gray-300" />
              </div>

              {/* AI Video Generator */}
              <div className="border-2 border-purple-200 rounded-lg p-4 bg-gradient-to-br from-purple-50 to-pink-50 space-y-3">
                <div className="flex items-center gap-2">
                  <Wand2 className="w-5 h-5 text-purple-600" />
                  <Label className="font-semibold text-purple-900">AI Video Generator</Label>
                  <Badge className="bg-purple-500">AI</Badge>
                </div>
                <p className="text-sm text-purple-800">
                  We analyse your menu and location, detect your cuisine and region, then generate a cinematic food video. You confirm before anything is generated.
                </p>
                {menuItems.length > 0 && (
                  <p className="text-xs text-purple-600">
                    📋 Found {menuItems.length} menu items to analyse
                  </p>
                )}

                {/* Confirm / edit panel — nothing is generated until the owner clicks "Generate video" */}
                {phase === 'confirm' && detected && (
                  <div className="bg-white rounded-lg p-3 border border-purple-200 space-y-3">
                    <p className="text-xs font-semibold text-purple-900">
                      We analysed {menuItems.length} menu items.
                    </p>
                    <p className={`text-xs font-medium ${detected.confidence === 'low' ? 'text-amber-700' : 'text-purple-700'}`}>
                      {detected.confidence === 'low'
                        ? 'We weren\u2019t sure \u2014 please confirm.'
                        : `Detected: ${detected.cuisine} \u00b7 ${detected.region}.`}
                    </p>

                    <div className="grid grid-cols-1 gap-2">
                      <div>
                        <Label className="text-xs text-gray-600">Cuisine</Label>
                        <Select value={choice.cuisine} onValueChange={(v) => setChoice(c => ({ ...c, cuisine: v }))}>
                          <SelectTrigger className="mt-1"><SelectValue placeholder="Pick cuisine" /></SelectTrigger>
                          <SelectContent>
                            {CUISINES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-xs text-gray-600">Region</Label>
                        <Select value={choice.region} onValueChange={(v) => setChoice(c => ({ ...c, region: v }))}>
                          <SelectTrigger className="mt-1"><SelectValue placeholder="Pick region" /></SelectTrigger>
                          <SelectContent>
                            {REGIONS.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label className="text-xs text-gray-600">Style</Label>
                        <Select value={choice.style} onValueChange={(v) => setChoice(c => ({ ...c, style: v }))}>
                          <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {VIDEO_STYLES.map(s => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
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
                      <Button variant="outline" onClick={cancelConfirm} disabled={busy}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {(phase === 'idle' || phase === 'analyzing') && (
                  <Button
                    onClick={startFlow}
                    disabled={busy || menuItems.length === 0}
                    className="w-full bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
                  >
                    {phase === 'analyzing' ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Analysing your menu…
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 mr-2" />
                        Generate AI Video from My Cuisine
                      </>
                    )}
                  </Button>
                )}

                {phase === 'generating' && (
                  <Button disabled className="w-full bg-gradient-to-r from-purple-600 to-pink-600">
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    {genStep || 'Generating...'}
                  </Button>
                )}

                {(phase === 'generating' || phase === 'analyzing') && (
                  <p className="text-xs text-purple-600 text-center">
                    {phase === 'generating'
                      ? '⏳ Video generation takes 30-60 seconds. Please keep this tab open.'
                      : '⏳ Analysing your menu and location…'}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Video Settings */}
          {config.header_video_url && (
            <div className="space-y-3 border-t pt-3">
              <div className="space-y-2">
                <Label className="text-sm">Video Header Height: {hDraft}px</Label>
                <Input
                  type="range"
                  min="120"
                  max="400"
                  value={hDraft}
                  onChange={(e) => onHeight(+e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm">Video Overlay Darkness: {oDraft}%</Label>
                <Input
                  type="range"
                  min="0"
                  max="80"
                  value={oDraft}
                  onChange={(e) => onOverlay(+e.target.value)}
                />
                <p className="text-xs text-gray-500">Darkens the video so header text stays readable</p>
              </div>
              <div className="flex items-center justify-between p-2.5 border rounded-lg">
                <div>
                  <Label className="text-sm">Mute Video</Label>
                  <p className="text-xs text-gray-500">Play without sound (recommended for menus)</p>
                </div>
                <Switch
                  checked={config.header_video_muted !== false}
                  onCheckedChange={(v) => sc({ header_video_muted: v })}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}