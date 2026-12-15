import React, { useEffect, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Upload, Eye, Loader2, Rocket, EyeOff, Star } from 'lucide-react';
import { isReservedSlug, slugify } from '@/lib/customPageSlug';
import { openHtmlPreview } from '@/lib/customPagePreview';
import { INLINE_HTML_LIMIT, readCustomPageHtml, toCustomPagePayload } from '@/lib/customPageStorage';

const EMPTY = { title: '', slug: '', htmlContent: '', status: 'draft', isLandingPage: false };

export default function CustomPageDialog({ open, onOpenChange, page, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [slugEdited, setSlugEdited] = useState(false);
  const [fileName, setFileName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [statusBusy, setStatusBusy] = useState(false);
  const fileRef = useRef(null);

  // Reset only when a DIFFERENT page is opened (or the dialog reopens), never when
  // the list refreshes after a status change — otherwise unsaved HTML edits in the
  // textarea would be wiped by the refetch.
  useEffect(() => {
    if (!open) return;
    let active = true;
    if (page) {
      setForm({
        title: page.title || '',
        slug: page.slug || '',
        htmlContent: page.htmlContent || '',
        status: page.status || 'draft',
        isLandingPage: !!page.isLandingPage
      });
      setSlugEdited(true);
      // A large page keeps its HTML in file storage, not in the record, so pull
      // it back in — otherwise the editor would open empty and refuse to save.
      if (!page.htmlContent && page.html_file_url) {
        readCustomPageHtml(page)
          .then((html) => { if (active) setForm((f) => ({ ...f, htmlContent: html })); })
          .catch(() => { if (active) setError('Could not load this page’s HTML file.'); });
      }
    } else {
      setForm(EMPTY);
      setSlugEdited(false);
    }
    setFileName('');
    setError('');
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, page?.id]);

  const published = form.status === 'published';
  const liveUrl = `${window.location.origin}/p/${form.slug}`;

  const handleTitle = (value) => {
    setForm((f) => ({ ...f, title: value, slug: slugEdited ? f.slug : slugify(value) }));
  };

  const handleSlug = (value) => {
    setSlugEdited(true);
    setForm((f) => ({ ...f, slug: value }));
  };

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/\.html?$/i.test(file.name) && file.type !== 'text/html') {
      setError('Choose a .html file.');
      return;
    }
    const text = await file.text();
    setForm((f) => {
      const title = f.title || file.name.replace(/\.html?$/i, '');
      return {
        ...f,
        htmlContent: text,
        title,
        slug: f.slug || slugify(title)
      };
    });
    setFileName(file.name);
    setError('');
  };

  // Publishing and the landing flag save the moment they change on an existing
  // page, so going live never waits for "Save changes". A brand-new page has no
  // record yet, so its toggles travel with Create.
  const togglePublish = async () => {
    const next = published ? 'draft' : 'published';
    setStatusBusy(true);
    setError('');
    try {
      if (page) {
        await base44.entities.CustomPage.update(page.id, { status: next });
        onSaved();
      }
      setForm((f) => ({ ...f, status: next }));
    } catch (err) {
      setError(err?.message || 'Could not change the page status.');
    } finally {
      setStatusBusy(false);
    }
  };

  const toggleLanding = async (next) => {
    setStatusBusy(true);
    setError('');
    try {
      if (page) {
        if (next) {
          // Only one page can serve the root: clear the flag everywhere first.
          await base44.entities.CustomPage.updateMany(
            { isLandingPage: true },
            { $set: { isLandingPage: false } }
          );
        }
        await base44.entities.CustomPage.update(page.id, { isLandingPage: next });
        onSaved();
      }
      setForm((f) => ({ ...f, isLandingPage: next }));
    } catch (err) {
      setError(err?.message || 'Could not change the landing setting.');
    } finally {
      setStatusBusy(false);
    }
  };

  const handleSave = async () => {
    const title = form.title.trim();
    const slug = slugify(form.slug || form.title);
    if (!title) { setError('Add a title.'); return; }
    if (!slug) { setError('Add a URL slug (letters, numbers and dashes).'); return; }
    if (isReservedSlug(slug)) { setError(`“${slug}” is a reserved word — choose another slug.`); return; }
    if (!form.htmlContent.trim()) { setError('Paste your HTML or upload a .html file.'); return; }

    setSaving(true);
    setError('');
    try {
      const clash = await base44.entities.CustomPage.filter({ slug });
      if (clash.some((p) => p.id !== page?.id)) {
        setError(`The slug “${slug}” is already used by another page.`);
        setSaving(false);
        return;
      }
      // Oversized documents go to file storage; the record keeps only the URL.
      const payload = await toCustomPagePayload({
        html: form.htmlContent,
        slug,
        title,
        status: form.status,
        isLandingPage: !!form.isLandingPage
      });
      const saved = page
        ? await base44.entities.CustomPage.update(page.id, payload)
        : await base44.entities.CustomPage.create(payload);

      // Only one page can be the landing page: clear the others, then keep this one.
      // Done after the save, so a failed save never leaves the site without a landing page.
      if (payload.isLandingPage) {
        await base44.entities.CustomPage.updateMany(
          { isLandingPage: true },
          { $set: { isLandingPage: false } }
        );
        await base44.entities.CustomPage.update(saved.id, { isLandingPage: true });
      }
      onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Could not save this page.');
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || statusBusy;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{page ? 'Edit custom page' : 'New custom page'}</DialogTitle>
          <DialogDescription>
            A full standalone HTML document. It renders at /p/&lt;slug&gt; with its own styles and scripts.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cp-title">Title</Label>
              <Input
                id="cp-title"
                value={form.title}
                onChange={(e) => handleTitle(e.target.value)}
                placeholder="Eid Promotion"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cp-slug">Slug</Label>
              <div className="flex items-center rounded-md border border-input bg-background pl-3 focus-within:ring-1 focus-within:ring-ring">
                <span className="text-sm text-muted-foreground">/</span>
                <Input
                  id="cp-slug"
                  value={form.slug}
                  onChange={(e) => handleSlug(e.target.value)}
                  onBlur={(e) => setForm((f) => ({ ...f, slug: slugify(e.target.value) }))}
                  placeholder="promo-eid"
                  className="border-0 shadow-none focus-visible:ring-0"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {/* Status — saves immediately on an existing page. */}
            <div className="rounded-md border border-input px-3 py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-sm">Status</Label>
                <Badge variant={published ? 'default' : 'secondary'}>
                  {published ? 'Published' : 'Draft'}
                </Badge>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={togglePublish}
                disabled={busy}
                className={
                  published
                    ? 'w-full bg-slate-200 text-slate-700 hover:bg-slate-300'
                    : 'w-full bg-emerald-600 text-white hover:bg-emerald-700'
                }
              >
                {statusBusy ? (
                  <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                ) : published ? (
                  <EyeOff className="w-4 h-4 mr-1.5" />
                ) : (
                  <Rocket className="w-4 h-4 mr-1.5" />
                )}
                {published ? 'Unpublish' : 'Publish'}
              </Button>
              <p className="text-xs text-muted-foreground leading-snug">
                {published ? (
                  <>
                    Live at{' '}
                    <a href={liveUrl} target="_blank" rel="noreferrer" className="font-mono text-blue-600 hover:underline">
                      /p/{form.slug}
                    </a>
                  </>
                ) : (
                  'Hidden from the public — a draft returns 404 at its URL.'
                )}
              </p>
            </div>

            {/* Landing page — saves immediately on an existing page. */}
            <div className="rounded-md border border-input px-3 py-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="cp-landing" className="text-sm cursor-pointer">Landing page</Label>
                <Switch
                  id="cp-landing"
                  checked={form.isLandingPage}
                  onCheckedChange={toggleLanding}
                  disabled={busy}
                />
              </div>
              <p className="text-xs text-muted-foreground leading-snug flex gap-1.5">
                <Star className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                <span>
                  Serve this page at the site root (<span className="font-mono">/</span>) for logged-out visitors.
                  Only one page can be the landing page.
                </span>
              </p>
              {form.isLandingPage && !published && (
                <p className="text-xs text-amber-600">
                  Not live yet — the home page stays until you publish this page.
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="cp-html">HTML</Label>
              <div className="flex items-center gap-2">
                <input ref={fileRef} type="file" accept=".html,.htm,text/html" onChange={handleFile} className="hidden" />
                <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
                  <Upload className="w-3.5 h-3.5 mr-1.5" /> Upload .html
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openHtmlPreview(form.htmlContent)}
                  disabled={!form.htmlContent.trim()}
                >
                  <Eye className="w-3.5 h-3.5 mr-1.5" /> Preview
                </Button>
              </div>
            </div>
            <textarea
              id="cp-html"
              value={form.htmlContent}
              onChange={(e) => setForm((f) => ({ ...f, htmlContent: e.target.value }))}
              placeholder={'<!DOCTYPE html>\n<html>\n  <head><title>My page</title></head>\n  <body>Hello</body>\n</html>'}
              spellCheck={false}
              className="w-full min-h-[260px] rounded-md border border-input bg-background px-3 py-2 font-mono text-xs leading-relaxed outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
            <p className="text-xs text-muted-foreground">
              {fileName ? `Loaded from ${fileName} · ` : ''}
              {form.htmlContent.length.toLocaleString()} characters
              {form.htmlContent.length > INLINE_HTML_LIMIT && ' · saved as a file (too large for the record)'}
            </p>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Close</Button>
          <Button onClick={handleSave} disabled={busy}>
            {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            {page ? 'Save changes' : 'Create page'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}