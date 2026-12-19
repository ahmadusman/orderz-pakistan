import React, { useState } from 'react';
import { toast, confirmDialog } from '@/lib/dialogs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Image as ImageIcon, Video, Loader2, Sparkles, Check, RefreshCw, Wand2, X, Flag, Ban } from 'lucide-react';
import { base44 } from '@/api/base44Client';
import { generateVendorVideo } from '@/lib/vendorVideo';
import { OCCASIONS, DEFAULT_VIDEO_EXCLUSIONS } from '@/lib/occasionHeaders';

// Optional panel shown after a vendor applies a seasonal/occasion design
// template while on the Drill-In layout: "Generate a matching header?"
// Photo / Video / Skip — skip is a first-class choice and applying the
// template never depends on this. The occasion is detected, shown and
// editable; the exact fixed prompt is displayed before anything is
// generated. An existing Drill-In header is never overwritten without
// confirmation. Accepted assets write to the existing
// drillin_hero_image / drillin_hero_video keys, plus the occasion greeting
// as REAL TYPE in drillin_hero_headline (AI assets never contain lettering).
//
// MANDATORY VIDEO REVIEW GATE: the video provider only honours prompt-level
// exclusions (no negative-constraint API), and a video has far more frames to
// go wrong in than a still. So a generated clip can only be applied after the
// vendor has PLAYED IT THROUGH TO THE END (the onEnded handler unlocks Apply;
// accept() re-checks the same flag and refuses otherwise — it cannot be
// bypassed), with the content exclusions listed beside the player and a
// Reject button that discards the clip and offers upload instead.
export default function OccasionHeaderOffer({ offer, config, commit, vendor, onGoToUpload, onClose }) {
  const [occasionId, setOccasionId] = useState(offer.occasion.id);
  const occasion = OCCASIONS.find((o) => o.id === occasionId) || offer.occasion;
  const [phase, setPhase] = useState('offer'); // offer | confirm | generating | preview | done | reported | rejected
  const [mediaType, setMediaType] = useState('image');
  const [variantId, setVariantId] = useState(occasion.videoVariants?.[0]?.id || '');
  const [generated, setGenerated] = useState(null); // { type: 'image' | 'video', url, prompt }
  const [videoReviewed, setVideoReviewed] = useState(false);
  const [reporting, setReporting] = useState(false);
  // Review-step overlay preview (the live card's overlay-darkness control) so
  // the vendor can confirm the greeting stays legible over the clip. Committed
  // together with the asset in a single draft update.
  const [previewOverlay, setPreviewOverlay] = useState(config.drillin_hero_overlay ?? 20);
  // Snapshot at mount: what the vendor's Drill-In card already shows — an
  // existing header is only replaced after an explicit confirmation.
  const [existing] = useState({ image: config.drillin_hero_image || '', video: config.drillin_hero_video || '' });

  const variants = occasion.videoVariants || [];
  const selectedVariant = variants.find((v) => v.id === variantId) || null;
  const promptText = mediaType === 'video'
    ? (selectedVariant ? selectedVariant.prompt : occasion.videoPrompt)
    : occasion.imagePrompt;
  const canGenerate = !occasion.noGeneration && !!promptText && !(mediaType === 'video' && !occasion.allowVideo);
  const reviewExclusions = occasion.videoExclusions || DEFAULT_VIDEO_EXCLUSIONS;
  const greeting = occasion.defaultHeadline || '';
  // The gate: Apply is only reachable for a video after the full clip played.
  const canApply = !!generated && (generated.type !== 'video' || videoReviewed);

  const changeOccasion = (id) => {
    setOccasionId(id);
    const occ = OCCASIONS.find((o) => o.id === id);
    setVariantId(occ?.videoVariants?.[0]?.id || '');
  };

  const choose = (type) => {
    setMediaType(type);
    setPhase('confirm');
  };

  const skip = () => {
    toast.info('Skipped — you can upload your own photo or video anytime in the Drill-In Home Card settings.');
    onClose();
  };

  const generate = async () => {
    if (!canGenerate) return;
    setPhase('generating');
    setVideoReviewed(false); // a new clip must be reviewed from scratch
    try {
      let url;
      if (mediaType === 'image') {
        const res = await base44.integrations.Core.GenerateImage({ prompt: occasion.imagePrompt });
        url = res?.url;
      } else {
        // Muted looping portrait clip — the Drill-In home card is a tall
        // mobile card, matching the existing Drill-In AI video pipeline.
        url = await generateVendorVideo({
          prompt: promptText,
          duration: 6,
          aspect_ratio: '9:16',
          generate_audio: false,
        });
      }
      if (!url) throw new Error('No asset URL returned');
      // Freeze the exact prompt that produced this asset so a report is
      // auditable even if the catalog is corrected later.
      setGenerated({ type: mediaType, url, prompt: promptText });
      setPhase('preview');
    } catch (e) {
      const errMsg = e?.response?.data?.detail || e?.data?.detail || e?.message || 'Unknown error';
      toast.error(`Generation failed: ${errMsg}. This can happen when the app is short on integration credits — try again, or upload your own image in the Drill-In Home Card settings.`);
      setPhase('confirm');
    }
  };

  const accept = async () => {
    // The review gate, enforced again here — it cannot be bypassed even if
    // the disabled Apply button were somehow triggered.
    if (!generated || (generated.type === 'video' && !videoReviewed)) return;
    const existingUrl = generated.type === 'image' ? existing.image : existing.video;
    if (existingUrl) {
      const ok = await confirmDialog({
        title: 'Replace your current header?',
        body: `This replaces your existing Drill-In card ${generated.type}. You can undo or revert afterwards, and nothing is live until you publish.`,
        tone: 'warning',
        confirmLabel: 'Replace',
        cancelLabel: 'Keep current',
      });
      if (!ok) return;
    }
    const patch = generated.type === 'image'
      ? { drillin_hero_media: 'image', drillin_hero_image: generated.url }
      : { drillin_hero_media: 'video', drillin_hero_video: generated.url, drillin_hero_overlay: previewOverlay };
    // The occasion greeting is real type over the header, never baked into
    // the AI asset. Set the occasion default; cleared when none so a stale
    // greeting can't linger over an unrelated header.
    patch.drillin_hero_headline = greeting;
    commit((prev) => ({ ...prev, ...patch }), `Generate ${occasion.label} header`);
    toast.success(
      `${occasion.label} header added to your draft — publish to make it live.`
      + (greeting ? ` Greeting “${greeting}” is set on the card — edit it anytime in the Drill-In Home Card settings.` : '')
    );
    setPhase('done');
  };

  // Review gate Reject: discard the clip entirely (never applied) and offer
  // the vendor's own upload instead.
  const rejectClip = () => {
    setGenerated(null);
    setVideoReviewed(false);
    setPhase('rejected');
  };

  // Report path: the exclusions are prompt-enforced only, so an inappropriate
  // asset can still reach a vendor. This logs the occasion, the frozen prompt,
  // and the asset URL to an admin-visible record (OccasionImageryReport) so the
  // prompt can be corrected rather than regenerated blindly. The reported
  // asset is never applied.
  const report = async () => {
    if (!generated) return;
    const ok = await confirmDialog({
      title: `Report this ${generated.type === 'video' ? 'clip' : 'image'}?`,
      body: 'It will not be applied. Our team reviews the exact prompt that produced it so the next vendor gets a better result — nothing is shared with your customers.',
      tone: 'warning',
      confirmLabel: 'Report',
      cancelLabel: 'Cancel',
    });
    if (!ok) return;
    setReporting(true);
    try {
      await base44.entities.OccasionImageryReport.create({
        vendor_id: vendor?.id || '',
        vendor_name: vendor?.vendor_store_name || '',
        occasion_id: occasion.id,
        occasion_label: occasion.label,
        media_type: generated.type,
        prompt: generated.prompt,
        asset_url: generated.url,
        status: 'new',
      });
      setGenerated(null);
      setVideoReviewed(false);
      setPhase('reported');
    } catch {
      toast.error('Could not submit the report — please try again.');
    }
    setReporting(false);
  };

  return (
    <Card className="border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-pink-50">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2">
          <Wand2 className="w-5 h-5 text-purple-600" />
          Generate a matching header?
          <Button variant="ghost" size="icon" className="ml-auto w-7 h-7" onClick={onClose} title="Close">
            <X className="w-4 h-4" />
          </Button>
        </CardTitle>
        <CardDescription>
          You applied “{offer.templateName}”. We can generate a matching header for your Drill-In home card — or skip and use your own photo anytime.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {phase === 'offer' && (
          occasion.noGeneration ? (
            <p className="text-sm text-amber-800 rounded-lg bg-amber-50 border border-amber-200 p-3">
              {occasion.note}
            </p>
          ) : (
            <>
              <p className="text-sm font-medium text-purple-900">
                Detected occasion: {occasion.label} — you can change it on the next step.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => choose('image')} className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700">
                  <ImageIcon className="w-4 h-4 mr-2" /> Photo
                </Button>
                <Button variant="outline" onClick={() => choose('video')} disabled={!occasion.allowVideo}>
                  <Video className="w-4 h-4 mr-2" /> Video
                </Button>
                <Button variant="outline" onClick={skip}>Skip</Button>
              </div>
              {occasion.allowVideo && occasion.videoExclusions && (
                <p className="text-xs text-gray-500">
                  Video includes a required review step: you&apos;ll play the full clip and check it against our content exclusions before it can be applied — with a Reject button if anything looks wrong.
                </p>
              )}
            </>
          )
        )}

        {phase === 'confirm' && (
          <div className="space-y-3">
            {occasion.noGeneration ? (
              <p className="text-sm text-amber-800 rounded-lg bg-amber-50 border border-amber-200 p-3">{occasion.note}</p>
            ) : (
              <>
                <div>
                  <Label className="text-xs text-gray-600">Occasion (detected — change if wrong)</Label>
                  <Select value={occasionId} onValueChange={changeOccasion}>
                    <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {OCCASIONS.filter((o) => !o.noGeneration).map((o) => (
                        <SelectItem key={o.id} value={o.id}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {mediaType === 'video' && variants.length > 0 && (
                  <div>
                    <Label className="text-xs text-gray-600">Video concept</Label>
                    <Select value={variantId} onValueChange={setVariantId}>
                      <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {variants.map((v) => (
                          <SelectItem key={v.id} value={v.id}>{v.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-[11px] text-gray-500 mt-1">
                      Pick the tone that fits your customers — neither style is required.
                    </p>
                  </div>
                )}

                <div>
                  <Label className="text-xs text-gray-600">Exact prompt we&apos;ll send</Label>
                  <p className="text-[11px] text-gray-600 bg-white border border-purple-100 rounded-lg p-2 mt-1 max-h-28 overflow-auto">
                    {promptText}
                  </p>
                </div>
                {greeting && (
                  <p className="text-xs text-purple-700">
                    Greeting shown over your card: “{greeting}” — real type, not part of the {mediaType === 'video' ? 'clip' : 'photo'} — editable in the Drill-In Home Card settings.
                  </p>
                )}
              </>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                onClick={generate}
                disabled={!canGenerate}
                className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
              >
                <Sparkles className="w-4 h-4 mr-2" />
                Generate {mediaType === 'video' ? 'video' : 'photo'}
              </Button>
              <Button variant="outline" onClick={() => setPhase('offer')}>Back</Button>
              <Button variant="ghost" onClick={skip}>Skip</Button>
            </div>
          </div>
        )}

        {phase === 'generating' && (
          <div className="space-y-2">
            <Button disabled className="w-full bg-gradient-to-r from-purple-600 to-pink-600">
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Generating {mediaType === 'video' ? 'video' : 'photo'} for {occasion.label}…
            </Button>
            <p className="text-xs text-purple-600 text-center">
              {mediaType === 'video' ? '⏳ Takes 30-60 seconds. Please keep this tab open.' : '⏳ Takes 5-10 seconds. Please keep this tab open.'}
            </p>
          </div>
        )}

        {phase === 'preview' && generated && generated.type === 'video' && (
          <div className="space-y-3">
            <p className="text-sm font-medium text-purple-900">Review the full clip — {occasion.label}</p>
            <div className="relative rounded-lg overflow-hidden border-2 border-purple-200">
              {/* Deliberate review player: controls on, no autoplay loop —
                  the vendor watches it through; onEnded unlocks Apply. */}
              <video
                key={generated.url}
                src={generated.url}
                controls
                playsInline
                preload="metadata"
                onEnded={() => setVideoReviewed(true)}
                className="w-full h-56 object-cover"
              />
              {/* Legibility check: the greeting over the clip with the live
                  overlay value. pointer-events-none keeps the player clickable. */}
              <div className="absolute inset-0 pointer-events-none" style={{ background: `rgba(0,0,0,${previewOverlay / 100})` }} />
              <p className="absolute top-2 left-2 pointer-events-none text-white text-sm font-extrabold drop-shadow">
                {greeting || vendor?.vendor_store_name || 'Your greeting'}
              </p>
            </div>

            <div>
              <Label className="text-xs text-gray-600">Overlay darkness: {previewOverlay}%</Label>
              <Input
                type="range"
                min="0"
                max="80"
                step="5"
                value={previewOverlay}
                onChange={(e) => setPreviewOverlay(+e.target.value)}
              />
              <p className="text-[11px] text-gray-500">Check the greeting above stays readable — this is the same control your live card uses.</p>
            </div>

            <div className="bg-white border border-purple-100 rounded-lg p-3">
              <p className="text-xs font-semibold text-purple-900 mb-1">Before applying, watch the whole clip and check it for:</p>
              <ul className="text-xs text-gray-700 space-y-0.5 list-disc list-inside">
                {reviewExclusions.map((x) => <li key={x}>{x}</li>)}
              </ul>
            </div>

            {videoReviewed ? (
              <p className="text-xs text-green-700 font-medium">✓ Full clip watched — you can apply it, or reject and upload your own instead.</p>
            ) : (
              <p className="text-xs text-amber-700 font-medium">▶ Play the full clip to unlock “Use this header”. Apply stays locked until you&apos;ve watched it to the end.</p>
            )}

            <div className="flex flex-wrap gap-2">
              <Button
                onClick={accept}
                disabled={!canApply}
                className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
              >
                <Check className="w-4 h-4 mr-2" /> Use this header
              </Button>
              <Button variant="outline" className="text-red-600 hover:text-red-700" onClick={rejectClip}>
                <Ban className="w-4 h-4 mr-2" /> Reject clip
              </Button>
              <Button variant="ghost" onClick={generate}>
                <RefreshCw className="w-4 h-4 mr-2" /> Regenerate
              </Button>
              <Button variant="ghost" className="text-red-600 hover:text-red-700" onClick={report} disabled={reporting}>
                <Flag className="w-4 h-4 mr-1" /> {reporting ? 'Reporting…' : 'Report'}
              </Button>
            </div>
          </div>
        )}

        {phase === 'preview' && generated && generated.type === 'image' && (
          <div className="space-y-3">
            <p className="text-sm font-medium text-purple-900">Preview — {occasion.label}</p>
            <img src={generated.url} alt={`${occasion.label} header preview`} className="w-full h-56 object-cover rounded-lg border-2 border-purple-200" />
            <div className="flex flex-wrap gap-2">
              <Button onClick={accept} className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700">
                <Check className="w-4 h-4 mr-2" /> Use this header
              </Button>
              <Button variant="outline" onClick={generate}>
                <RefreshCw className="w-4 h-4 mr-2" /> Regenerate
              </Button>
              <Button variant="ghost" onClick={() => setPhase('offer')}>Change type</Button>
              <Button variant="ghost" className="text-red-600 hover:text-red-700" onClick={report} disabled={reporting}>
                <Flag className="w-4 h-4 mr-1" /> {reporting ? 'Reporting…' : 'Report this image'}
              </Button>
            </div>
          </div>
        )}

        {phase === 'done' && (
          <div className="space-y-3">
            <p className="text-sm text-green-700 flex items-center gap-1.5 font-medium">
              <Check className="w-4 h-4" /> Added to your draft. Publish to make it live — or regenerate below.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={generate}>
                <RefreshCw className="w-4 h-4 mr-2" /> Regenerate
              </Button>
              <Button variant="ghost" onClick={onClose}>Close</Button>
            </div>
          </div>
        )}

        {phase === 'rejected' && (
          <div className="space-y-3">
            <p className="text-sm font-medium text-purple-900">Clip discarded — nothing was applied.</p>
            <p className="text-xs text-gray-600">Upload your own photo or video instead, or generate a different clip.</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={onGoToUpload} className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700">
                <ImageIcon className="w-4 h-4 mr-2" /> Upload my own photo / video
              </Button>
              <Button variant="outline" onClick={generate}>
                <RefreshCw className="w-4 h-4 mr-2" /> Generate another clip
              </Button>
              <Button variant="ghost" onClick={onClose}>Close</Button>
            </div>
          </div>
        )}

        {phase === 'reported' && (
          <div className="space-y-3">
            <p className="text-sm text-green-700 font-medium">Reported — thanks. It was not applied.</p>
            <p className="text-xs text-gray-600">No need to regenerate — upload your own photo or video for the Drill-In home card instead.</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={onGoToUpload} className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700">
                <ImageIcon className="w-4 h-4 mr-2" /> Upload my own photo / video
              </Button>
              <Button variant="ghost" onClick={onClose}>Close</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}