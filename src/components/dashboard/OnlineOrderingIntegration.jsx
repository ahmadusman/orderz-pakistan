import React, { useState } from 'react';
import { createPageUrl } from '@/utils';
import { Copy, Check, Code, ExternalLink, Globe, Smartphone, Monitor, ChevronDown, ChevronUp } from 'lucide-react';

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-vd-control bg-vd-card border border-vd-border hover:bg-vd-muted transition font-medium"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-vd-accent" /> : <Copy className="w-3.5 h-3.5 text-vd-meta" />}
      {copied ? 'Copied!' : 'Copy'}
    </button>
  );
}

function CodeBlock({ code }) {
  return (
    <div className="relative">
      <pre className="bg-gray-900 text-green-400 text-xs p-4 rounded-xl overflow-x-auto leading-relaxed font-mono whitespace-pre-wrap break-all">
        {code}
      </pre>
      <div className="absolute top-2 right-2">
        <CopyButton text={code} />
      </div>
    </div>
  );
}

export default function OnlineOrderingIntegration({ vendorId, storeName }) {
  const [activeMethod, setActiveMethod] = useState('iframe');
  const [previewDevice, setPreviewDevice] = useState('mobile');

  const menuUrl = `${window.location.origin}${createPageUrl('CustomerMenu')}?vendor=${vendorId}`;

  const iframeCode = `<!-- ${storeName || 'Your Store'} - Online Ordering Widget -->
<iframe
  src="${menuUrl}"
  width="100%"
  height="700px"
  style="border: none; border-radius: 16px; box-shadow: 0 4px 24px rgba(0,0,0,0.1);"
  title="Order Online"
  loading="lazy"
  allow="geolocation"
></iframe>`;

  const buttonCode = `<!-- Order Online Button -->
<a
  href="${menuUrl}"
  target="_blank"
  rel="noopener noreferrer"
  style="
    display: inline-flex;
    align-items: center;
    gap: 10px;
    background: #22C55E;
    color: white;
    padding: 14px 28px;
    border-radius: 50px;
    font-family: sans-serif;
    font-size: 16px;
    font-weight: 600;
    text-decoration: none;
    box-shadow: 0 4px 12px rgba(34,197,94,0.35);
    transition: transform 0.2s;
  "
  onmouseover="this.style.transform='scale(1.04)'"
  onmouseout="this.style.transform='scale(1)'"
>
  🛒 Order Online
</a>`;

  const popupCode = `<!-- Order Online Popup Button -->
<button
  onclick="document.getElementById('order-modal').style.display='flex'"
  style="
    background: #22C55E; color: white;
    padding: 14px 28px; border: none; border-radius: 50px;
    font-size: 16px; font-weight: 600; cursor: pointer;
  "
>🛒 Order Now</button>

<!-- Modal Overlay -->
<div id="order-modal" style="
  display:none; position:fixed; inset:0; background:rgba(0,0,0,0.6);
  z-index:9999; align-items:center; justify-content:center; padding:20px;
">
  <div style="background:white; border-radius:20px; width:100%; max-width:480px; height:80vh; overflow:hidden; position:relative;">
    <button
      onclick="document.getElementById('order-modal').style.display='none'"
      style="position:absolute; top:12px; right:16px; background:rgba(0,0,0,0.1); border:none; border-radius:50%; width:32px; height:32px; font-size:18px; cursor:pointer; z-index:1;"
    >×</button>
    <iframe
      src="${menuUrl}"
      width="100%" height="100%"
      style="border:none;"
      title="Order Online"
      allow="geolocation"
    ></iframe>
  </div>
</div>`;

  const methods = [
    { id: 'iframe', label: 'Embed', icon: Monitor, desc: 'Full menu embedded on your page' },
    { id: 'button', label: 'Button', icon: Globe, desc: 'Opens menu in a new tab' },
    { id: 'popup', label: 'Popup', icon: Smartphone, desc: 'Opens as a modal overlay' },
  ];

  const codeMap = { iframe: iframeCode, button: buttonCode, popup: popupCode };

  return (
    <div className="vd-card overflow-hidden">
      {/* Header */}
      <div className="px-5 pt-5 pb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-vd-control bg-vd-muted flex items-center justify-center">
            <Globe className="w-5 h-5 text-vd-meta" />
          </div>
          <div>
            <p className="font-bold text-vd-text text-sm">Website Integration</p>
            <p className="text-xs text-vd-meta">Embed your online ordering on any website</p>
          </div>
        </div>
        <a
          href={menuUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-xs text-vd-accent font-medium"
        >
          Preview <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>

      {/* Method Selector */}
      <div className="px-5 pb-4">
        <div className="grid grid-cols-3 gap-2">
          {methods.map(m => (
            <button
              key={m.id}
              onClick={() => setActiveMethod(m.id)}
              className={`rounded-vd-control p-3 text-left transition border-2 ${
                activeMethod === m.id
                  ? 'border-vd-accent bg-vd-accentSoft'
                  : 'border-vd-border bg-vd-muted hover:border-vd-accent'
              }`}
            >
              <m.icon className={`w-4 h-4 mb-1 ${activeMethod === m.id ? 'text-vd-accent' : 'text-vd-meta'}`} />
              <p className={`text-xs font-bold ${activeMethod === m.id ? 'text-vd-accentText' : 'text-vd-body'}`}>{m.label}</p>
              <p className="text-xs text-vd-meta leading-tight mt-0.5">{m.desc}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Code Block */}
      <div className="px-5 pb-5">
        <p className="text-xs text-vd-meta font-medium mb-2 uppercase tracking-wide">HTML Code — Paste into your website</p>
        <CodeBlock code={codeMap[activeMethod]} />

        {activeMethod === 'iframe' && (
          <div className="mt-3 p-3 bg-vd-warnBg rounded-vd-control border border-vd-warnBorder">
            <p className="text-xs text-vd-warnText font-medium">💡 Tip: Works great with Wix, Squarespace, WordPress, Shopify & any website builder.</p>
          </div>
        )}
        {activeMethod === 'button' && (
          <div className="mt-3 p-3 bg-vd-muted rounded-vd-control border border-vd-border">
            <p className="text-xs text-vd-body font-medium">💡 Tip: Place this button in your header or hero section for maximum visibility.</p>
          </div>
        )}
        {activeMethod === 'popup' && (
          <div className="mt-3 p-3 bg-vd-muted rounded-vd-control border border-vd-border">
            <p className="text-xs text-vd-body font-medium">💡 Tip: Best for landing pages — keeps customers on your site while ordering.</p>
          </div>
        )}
      </div>

      {/* Direct Link */}
      <div className="px-5 pb-5 border-t border-vd-divider pt-4">
        <p className="text-xs text-vd-meta font-medium mb-2">Direct Menu Link</p>
        <div className="flex items-center gap-2 bg-vd-muted rounded-vd-control px-3 py-2.5 border border-vd-divider">
          <span className="text-xs text-vd-body flex-1 truncate font-mono">{menuUrl}</span>
          <CopyButton text={menuUrl} />
        </div>
      </div>
    </div>
  );
}