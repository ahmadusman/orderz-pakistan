import { base44 } from '@/api/base44Client';

// A Custom Page's HTML cannot live in the record above 20,000 characters — the
// platform rejects the write with "Field 'htmlContent' exceeds the maximum
// allowed size". Large documents are therefore uploaded to public storage and
// the record only carries the URL. Both helpers below are the single place that
// decides where a page's HTML lives, so saving and rendering can never disagree.

// Stay well under the 20,000-character field cap: the editor also carries the
// document in a textarea and re-saves it on every edit.
export const INLINE_HTML_LIMIT = 15000;

/**
 * Builds the CustomPage write payload for a document, moving oversized HTML into
 * public storage. Returns { htmlContent, html_file_url, ...rest } — never both.
 */
export async function toCustomPagePayload({ html, slug, ...rest }) {
  const text = String(html || '');
  // `slug` is required by the entity, so it is carried back into the payload
  // alongside the other fields (it is only used for the file name otherwise).
  const base = { ...rest, ...(slug ? { slug } : {}) };
  if (text.length <= INLINE_HTML_LIMIT) {
    return { ...base, htmlContent: text, html_file_url: '' };
  }
  const file = new File([text], `${slug || 'custom-page'}.html`, { type: 'text/html' });
  const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
  return { ...base, htmlContent: '', html_file_url: file_url };
}

/**
 * Resolves a stored page's HTML, from the record when it is small or from its
 * uploaded file when it was too large to store inline.
 */
export async function readCustomPageHtml(page) {
  if (!page) return '';
  if (page.htmlContent) return page.htmlContent;
  if (!page.html_file_url) return '';
  const res = await fetch(page.html_file_url);
  if (!res.ok) throw new Error('Could not load this page’s HTML file.');
  return res.text();
}