import React, { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import CustomPageRenderer from '@/components/customPages/CustomPageRenderer';
import { readCustomPageHtml } from '@/lib/customPageStorage';

/**
 * Serves the site root (/) from the Custom Page flagged as the landing page.
 * Rules:
 *  - the page must be PUBLISHED — a draft landing never goes live and the
 *    default home page renders instead;
 *  - it is served to EVERY visitor at "/", logged in or not;
 *  - the check runs before the default home renders, so a published landing
 *    page is never preceded by the old home page.
 */
export default function CustomLandingGate({ children }) {
  // 'loading' → waiting on the lookup, 'landing' → custom page, 'default' → old home
  const [state, setState] = useState('loading');
  const [landing, setLanding] = useState(null);

  useEffect(() => {
    let active = true;

    base44.entities.CustomPage
      // Only one page can carry the flag (the admin editor clears the others);
      // newest first guards against legacy duplicates.
      .filter({ isLandingPage: true, status: 'published' }, '-updated_date', 1)
      .then(async (rows) => {
        const page = rows[0] || null;
        if (!active) return;
        if (!page) { setState('default'); return; }
        // A large page keeps its HTML in file storage — resolve it before deciding.
        const html = await readCustomPageHtml(page).catch(() => '');
        if (!active) return;
        if (!html.trim()) { setState('default'); return; }
        setLanding({ ...page, htmlContent: html });
        setState('landing');
      })
      .catch(() => { if (active) setState('default'); });

    return () => { active = false; };
  }, []);

  if (state === 'landing') {
    return <CustomPageRenderer html={landing.htmlContent} title={landing.title} />;
  }

  // Blank while the lookup runs: the root must not flash the old home page
  // before a published landing page takes over.
  if (state === 'loading') {
    return <div className="fixed inset-0 bg-white" />;
  }

  return children;
}