import React from 'react';
import { sanitizeLandingHtml } from '@/lib/sanitizeLandingHtml';

// `richtext` block — admin-authored HTML, sanitized before it is rendered.
export default function RichTextBlock({ data = {} }) {
  const html = sanitizeLandingHtml(data.html);
  if (!html) return null;

  return (
    <section className="py-16 bg-white">
      <div
        className="max-w-3xl mx-auto px-6 prose prose-slate prose-headings:font-black prose-headings:text-gray-900 prose-p:text-gray-600"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </section>
  );
}