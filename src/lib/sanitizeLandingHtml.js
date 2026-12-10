// Minimal allow-list sanitizer for the `richtext` landing block. Blocks are
// admin-authored, but the rendered HTML still goes through this so a pasted
// script tag or javascript: link can never reach the public page.
export function sanitizeLandingHtml(html = '') {
  if (!html || typeof window === 'undefined' || !window.DOMParser) return '';
  const doc = new window.DOMParser().parseFromString(String(html), 'text/html');
  doc.body.querySelectorAll('script,style,iframe,object,embed,form,input,button,link,meta').forEach((n) => n.remove());
  doc.body.querySelectorAll('*').forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      const value = (attr.value || '').trim().toLowerCase();
      if (name.startsWith('on')) el.removeAttribute(attr.name);
      else if ((name === 'href' || name === 'src') && value.startsWith('javascript:')) el.removeAttribute(attr.name);
    });
  });
  return doc.body.innerHTML;
}