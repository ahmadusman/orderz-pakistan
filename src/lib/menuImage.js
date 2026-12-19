import { base44 } from '@/api/base44Client';

/**
 * Single entry point for menu / category AI imagery.
 *
 * The generation runs on the server (base44/functions/generateMenuImage) so a
 * vendor's browser call is never the thing that fails, and the server's real
 * failure reason is thrown so the UI can show it instead of a dead-end retry.
 *
 * @param {string} prompt
 * @returns {Promise<string>} the generated image URL
 */
export async function generateMenuImage(prompt) {
  try {
    const res = await base44.functions.invoke('generateMenuImage', { prompt });
    const data = res?.data || {};
    if (!data.url) throw new Error(data.error || 'Image generation failed');
    return data.url;
  } catch (err) {
    const message =
      err?.response?.data?.error ||
      (typeof err?.message === 'string' && err.message !== 'Network Error' ? err.message : null) ||
      'Image generation failed. Please try again.';
    throw new Error(message);
  }
}