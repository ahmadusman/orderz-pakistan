import { base44 } from '@/api/base44Client';

/**
 * Single entry point for vendor AI video generation (header clip, Drill-In hero
 * card, seasonal occasion card).
 *
 * The generation runs on the server (base44/functions/generateVendorVideo) so a
 * vendor's browser call is never the thing that fails with the client-side
 * "daily ai limit reached", and the server's real failure reason is thrown so
 * the UI can show it instead of a dead-end retry.
 *
 * @param {{ prompt: string, duration?: 4|6|8, aspect_ratio?: '16:9'|'9:16', generate_audio?: boolean }} params
 * @returns {Promise<string>} the generated video URL
 */
export async function generateVendorVideo({
  prompt,
  duration = 6,
  aspect_ratio = '16:9',
  generate_audio = false,
} = {}) {
  try {
    const res = await base44.functions.invoke('generateVendorVideo', {
      prompt,
      duration,
      aspect_ratio,
      generate_audio,
    });
    const data = res?.data || {};
    if (!data.url) throw new Error(data.error || 'Video generation failed');
    return data.url;
  } catch (err) {
    const message =
      err?.response?.data?.error ||
      (typeof err?.message === 'string' && err.message !== 'Network Error' ? err.message : null) ||
      'Video generation failed. Please try again.';
    throw new Error(message);
  }
}