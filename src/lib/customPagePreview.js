// Opens a Custom Page's HTML exactly as a browser would render it — including
// its <style> and <script> — without saving it first. A blob URL is a real
// document, so what the admin previews is what visitors get.
export function openHtmlPreview(html) {
  if (!html || !String(html).trim()) return;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  window.open(url, '_blank', 'noopener');
  // Give the new tab time to load before releasing the blob.
  setTimeout(() => URL.revokeObjectURL(url), 60 * 1000);
}