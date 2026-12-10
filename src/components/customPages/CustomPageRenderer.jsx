import React, { useEffect } from 'react';

/**
 * Renders a Custom Page's standalone HTML document in FULL isolation from the app.
 *
 * The page goes into a sandboxed iframe via srcDoc, which gives it its own
 * document: its <style> and <script> run exactly as written and none of the
 * app's global / reset / Tailwind CSS leaks in. The iframe fills the viewport,
 * so the result matches the standalone file (and the admin Preview).
 */
export default function CustomPageRenderer({ html, title }) {
  // Browser tab title comes from the Custom Page title.
  useEffect(() => {
    if (!title) return;
    const previous = document.title;
    document.title = title;
    return () => { document.title = previous; };
  }, [title]);

  return (
    <iframe
      srcDoc={html || ''}
      title={title || 'Custom page'}
      sandbox="allow-scripts allow-same-origin allow-popups allow-forms allow-top-navigation-by-user-activation"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        border: 0,
        display: 'block',
        background: '#fff'
      }}
    />
  );
}