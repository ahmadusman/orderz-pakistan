import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { base44 } from '@/api/base44Client';
import CustomPageRenderer from '@/components/customPages/CustomPageRenderer';
import PageNotFound from '@/lib/PageNotFound';

/**
 * Public route for admin-uploaded Custom Pages: /p/<slug>.
 * Only PUBLISHED pages resolve — drafts and unknown slugs 404.
 */
export default function CustomPageView() {
  const { slug: rawSlug } = useParams();
  // Slugs are stored lowercase; accept /p/Promo-Eid the same as /p/promo-eid.
  const slug = (rawSlug || '').toLowerCase();
  const [page, setPage] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    base44.entities.CustomPage
      .filter({ slug, status: 'published' })
      .then((rows) => { if (active) setPage(rows[0] || null); })
      .catch(() => { if (active) setPage(null); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);

  if (loading) {
    return (
      <div className="fixed inset-0 flex items-center justify-center bg-white">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin" />
      </div>
    );
  }

  if (!page) return <PageNotFound />;

  return <CustomPageRenderer html={page.htmlContent} title={page.title} />;
}