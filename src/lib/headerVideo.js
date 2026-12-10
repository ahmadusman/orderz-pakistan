// Header video — the vendor's OWN header clip.
//
// Produced by the AI Video Generator in Design Studio → Header → Video Header
// (or uploaded there) and stored on design_config as header_video_url +
// header_video_poster. It is deliberately NOT a Banner: banners are the
// product-linked band below Deals & Offers, and their videos belong to that
// carousel only.
//
// Every Classic design with a hero / header reads the header media through
// resolveHeaderMedia(), so a new design (Design 3, …) opts into the same
// header_video_url / header_video_poster fields by calling this and nothing
// else. The fallback order is fixed and never leaves an empty header:
//
//   Enable Video Header ON + header_video_url  →  play the clip (poster frame)
//   else vendor hero / banner image            →  the static image
//   else ''                                    →  the caller's brand gradient

/**
 * The header clip itself. Returns empty video unless BOTH the toggle is on and
 * a URL is stored — turning "Enable Video Header" off reverts the header to the
 * image/gradient without deleting the generated clip.
 */
export function resolveHeaderVideo(config = {}) {
  const url = (config?.header_video_url || '').trim();
  const enabled = config?.header_video_enabled === true;
  if (!enabled || !url) return { video: '', poster: '' };
  return { video: url, poster: (config?.header_video_poster || '').trim() };
}

/**
 * One background for any Classic header: the clip when enabled, otherwise the
 * given image, otherwise nothing (the caller paints its gradient). Exactly one
 * of `video` / `image` is ever non-empty.
 */
export function resolveHeaderMedia(config = {}, image = '') {
  const { video, poster } = resolveHeaderVideo(config);
  if (video) return { video, poster: poster || image || '', image: '' };
  return { video: '', poster: '', image: image || '' };
}