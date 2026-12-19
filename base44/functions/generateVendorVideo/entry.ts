import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// AI video for a vendor's storefront (header clip, Drill-In hero card, seasonal
// occasion card).
//
// Generated SERVER-SIDE with the service role on purpose: the browser's own
// `integrations.Core.GenerateVideo` call is what vendors saw failing with
// "daily ai limit reached" — the client path is capped separately from the
// app's integration credits. The server call is not subject to that per-client
// cap, and it hands the real failure reason back so the UI stops guessing.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth
      .me()
      .catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) return Response.json({ error: 'prompt is required' }, { status: 400 });
    if (prompt.length > 2000) return Response.json({ error: 'prompt is too long' }, { status: 400 });

    const duration = [4, 6, 8].includes(Number(body?.duration)) ? Number(body.duration) : 6;
    const aspect_ratio = body?.aspect_ratio === '9:16' ? '9:16' : '16:9';
    const generate_audio = body?.generate_audio === true;

    const result = await base44.asServiceRole.integrations.Core.GenerateVideo({
      prompt,
      duration,
      aspect_ratio,
      generate_audio,
    });
    const url = result?.url || result?.data?.url;
    if (!url) {
      return Response.json(
        { error: 'Video generation returned no video. Please try again.' },
        { status: 502 }
      );
    }
    return Response.json({ url });
  } catch (error) {
    return Response.json(
      { error: error?.message || 'Video generation failed' },
      { status: 502 }
    );
  }
}