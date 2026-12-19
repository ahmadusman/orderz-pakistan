import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';

// AI imagery for menu items and categories.
//
// Generated SERVER-SIDE with the service role on purpose: the browser's own
// `integrations.Core.GenerateImage` call is what vendors reported failing with
// a dead-end "Failed to generate image. Please try again." toast. A server call
// is not subject to the caller's client-side integration permissions, and it
// can hand the real failure reason back so the UI stops guessing.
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

    const aspect_ratio = body?.aspect_ratio === '16:9' ? '16:9' : '1:1';

    const result = await base44.asServiceRole.integrations.Core.GenerateImage({
      prompt,
      aspect_ratio,
    });
    const url = result?.url || result?.data?.url;
    if (!url) {
      return Response.json(
        { error: 'Image generation returned no image. Please try again.' },
        { status: 502 }
      );
    }
    return Response.json({ url });
  } catch (error) {
    return Response.json(
      { error: error?.message || 'Image generation failed' },
      { status: 502 }
    );
  }
}