import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import moment from 'moment';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle
} from '@/components/ui/alert-dialog';
import { Switch } from '@/components/ui/switch';
import { Plus, Pencil, Copy, Trash2, Eye, EyeOff, Rocket, ExternalLink, FileCode, Star, Loader2 } from 'lucide-react';
import CustomPageDialog from '@/components/admin/CustomPageDialog';
import { openHtmlPreview } from '@/lib/customPagePreview';
import { readCustomPageHtml, toCustomPagePayload } from '@/lib/customPageStorage';

const ALL_STATUSES = { status: { $in: ['draft', 'published'] } };
const LIVE_BASE = typeof window !== 'undefined' ? window.location.origin : '';

export default function AdminCustomPages() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const { data: pages = [], isLoading } = useQuery({
    queryKey: ['admin-custom-pages'],
    queryFn: () => base44.entities.CustomPage.filter(ALL_STATUSES, '-updated_date', 200)
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-custom-pages'] });

  // The edited page is resolved from the freshest list, so a status or landing
  // change saved straight from the dialog is never shown stale on reopen.
  const editing = editingId ? pages.find((p) => p.id === editingId) || null : null;

  const openNew = () => { setEditingId(null); setDialogOpen(true); };
  const openEdit = (page) => { setEditingId(page.id); setDialogOpen(true); };

  const duplicate = async (page) => {
    setBusyId(page.id);
    try {
      const used = new Set(pages.map((p) => p.slug));
      const base = `${page.slug}-copy`;
      let slug = base;
      let n = 2;
      while (used.has(slug)) { slug = `${base}-${n}`; n += 1; }
      // Reuse the storage rule: a large page's HTML comes from its file and the
      // copy is written back as a file too, never as an oversized field.
      const html = await readCustomPageHtml(page);
      await base44.entities.CustomPage.create(await toCustomPagePayload({
        html,
        slug,
        title: `${page.title} (copy)`,
        status: 'draft',
        isLandingPage: false
      }));
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  // A large page's HTML lives in file storage, so resolve it before previewing.
  const previewPage = async (page) => {
    setBusyId(page.id);
    try {
      openHtmlPreview(await readCustomPageHtml(page));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusyId(deleting.id);
    try {
      await base44.entities.CustomPage.delete(deleting.id);
      setDeleting(null);
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  // Publish / unpublish straight from the list — one tap, saved immediately.
  const updateStatus = async (page, status) => {
    setBusyId(page.id);
    try {
      await base44.entities.CustomPage.update(page.id, { status });
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  // Only one page may be the landing page: turning one on clears the others.
  const updateLanding = async (page, next) => {
    setBusyId(page.id);
    try {
      if (next) {
        const others = pages.filter((p) => p.isLandingPage && p.id !== page.id);
        await Promise.all(others.map((p) => base44.entities.CustomPage.update(p.id, { isLandingPage: false })));
      }
      await base44.entities.CustomPage.update(page.id, { isLandingPage: next });
      await refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Custom Pages</h2>
          <p className="text-sm text-slate-500 mt-1">
            Upload standalone HTML pages. Published pages render at <span className="font-mono text-slate-700">/p/&lt;slug&gt;</span>.
            Use <strong className="font-semibold text-slate-700">Publish</strong> and the{' '}
            <strong className="font-semibold text-slate-700">Landing</strong> switch on any row.
          </p>
        </div>
        <Button onClick={openNew} className="bg-slate-900 hover:bg-slate-800">
          <Plus className="w-4 h-4 mr-1.5" /> New page
        </Button>
      </div>

      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : pages.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-6">
            <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center mb-3">
              <FileCode className="w-6 h-6 text-slate-400" />
            </div>
            <p className="font-semibold text-slate-900">No custom pages yet</p>
            <p className="text-sm text-slate-500 mt-1 max-w-sm">
              Create one and paste your HTML, or upload a complete .html file.
            </p>
          </div>
        ) : (
          <div>
            {pages.map((page) => (
              <div key={page.id} className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-slate-100 last:border-0">
                <div className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0">
                  <FileCode className="w-4 h-4 text-slate-500" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900 truncate">{page.title}</p>
                    {page.isLandingPage && (
                      <Badge
                        className={`gap-1 ${page.status === 'published'
                          ? 'bg-amber-100 text-amber-700 hover:bg-amber-100'
                          : 'bg-slate-100 text-slate-500 hover:bg-slate-100'}`}
                      >
                        <Star className="w-3 h-3" />
                        {page.status === 'published' ? 'Landing · serving /' : 'Landing (not live)'}
                      </Badge>
                    )}
                  </div>
                  {page.status === 'published' ? (
                    <a
                      href={`/p/${page.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="block text-xs font-mono text-blue-600 hover:underline truncate"
                    >
                      {LIVE_BASE}/p/{page.slug}
                    </a>
                  ) : (
                    <p className="text-xs text-slate-400 truncate font-mono">
                      {LIVE_BASE}/p/{page.slug} · 404 while draft
                    </p>
                  )}
                </div>

                <Badge variant={page.status === 'published' ? 'default' : 'secondary'}>
                  {page.status === 'published' ? 'Published' : 'Draft'}
                </Badge>

                <span className="hidden xl:block text-xs text-slate-400 w-24 text-right">
                  {page.updated_date ? moment(page.updated_date).format('MMM D, YYYY') : '—'}
                </span>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <Button
                    size="sm"
                    onClick={() => updateStatus(page, page.status === 'published' ? 'draft' : 'published')}
                    disabled={busyId === page.id}
                    className={page.status === 'published'
                      ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 shadow-none'
                      : 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-none'}
                  >
                    {busyId === page.id ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                    ) : page.status === 'published' ? (
                      <EyeOff className="w-3.5 h-3.5 mr-1" />
                    ) : (
                      <Rocket className="w-3.5 h-3.5 mr-1" />
                    )}
                    {page.status === 'published' ? 'Unpublish' : 'Publish'}
                  </Button>

                  <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none whitespace-nowrap">
                    <Switch
                      checked={!!page.isLandingPage}
                      onCheckedChange={(v) => updateLanding(page, v)}
                      disabled={busyId === page.id}
                    />
                    Landing
                  </label>
                </div>

                <div className="flex items-center gap-0.5">
                  <Button variant="ghost" size="icon" title="Preview" onClick={() => previewPage(page)}>
                    <Eye className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="icon" title="Edit" onClick={() => openEdit(page)}>
                    <Pencil className="w-4 h-4" />
                  </Button>
                  <Button
                    variant="ghost" size="icon" title="Duplicate"
                    onClick={() => duplicate(page)} disabled={busyId === page.id}
                  >
                    <Copy className="w-4 h-4" />
                  </Button>
                  {page.status === 'published' && (
                    <Button variant="ghost" size="icon" title="Open live page" asChild>
                      <a href={`/p/${page.slug}`} target="_blank" rel="noreferrer">
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    </Button>
                  )}
                  <Button
                    variant="ghost" size="icon" title="Delete"
                    className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    onClick={() => setDeleting(page)} disabled={busyId === page.id}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <CustomPageDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        page={editing}
        onSaved={refresh}
      />

      <AlertDialog open={!!deleting} onOpenChange={(open) => { if (!open) setDeleting(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The page is removed for good, and /p/{deleting?.slug} stops resolving. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-red-600 hover:bg-red-700">
              Delete page
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}