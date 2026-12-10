import React from 'react';

const ORDERFLOW_LOGO = 'https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/694db571cf9dcb239e37fc90/de48dd8d8_Gemini_Generated_Image_soeowosoeowosoeo1.png';

export default function PoweredByOrderFlow({ className = '' }) {
  return (
    <a
      href="https://orderz.online"
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1.5 text-xs text-gray-500 hover:opacity-80 transition ${className}`}
    >
      <span>Powered by</span>
      <span className="inline-flex items-center bg-black rounded px-1.5 py-0.5">
        <img src={ORDERFLOW_LOGO} alt="OrderFlow" className="h-5 w-auto" />
      </span>
    </a>
  );
}