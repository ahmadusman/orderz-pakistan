import React from 'react';
import { Zap, ArrowRight, ChevronDown, CheckCircle, Star } from 'lucide-react';

// `hero` block — the split headline + product mockup band at the top of the page.
export default function HeroBlock({ data = {} }) {
  const {
    eyebrow,
    heading,
    heading_highlight,
    subheading,
    bullets = [],
    primary_btn,
    secondary_btn,
    image_url,
    video_url,
    show_mockup = true,
  } = data;

  return (
    <section className="relative overflow-hidden bg-gradient-to-br from-slate-50 via-violet-50 to-indigo-50 pt-20 pb-32">
      {/* Background decorations */}
      <div className="absolute top-0 right-0 w-96 h-96 bg-violet-200 rounded-full blur-3xl opacity-30 translate-x-1/2 -translate-y-1/2" />
      <div className="absolute bottom-0 left-0 w-72 h-72 bg-indigo-200 rounded-full blur-3xl opacity-30 -translate-x-1/2 translate-y-1/2" />

      <div className="max-w-7xl mx-auto px-6 grid md:grid-cols-2 gap-16 items-center relative">
        {/* Left */}
        <div>
          {eyebrow && (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-violet-100 text-violet-700 text-sm font-semibold mb-6">
              <Zap className="w-4 h-4" /> {eyebrow}
            </div>
          )}
          <h1 className="text-5xl md:text-6xl font-black text-gray-900 leading-tight mb-6">
            {heading}{' '}
            {heading_highlight && (
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-600 to-indigo-600">{heading_highlight}</span>
            )}
          </h1>
          {subheading && (
            <p className="text-lg text-gray-600 mb-8 leading-relaxed max-w-lg">{subheading}</p>
          )}
          <div className="flex flex-wrap gap-4 mb-10">
            {primary_btn?.label && (
              <a href={primary_btn.href || '#'} className="inline-flex items-center gap-2 px-7 py-4 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-bold text-sm hover:opacity-90 transition shadow-xl shadow-violet-300">
                {primary_btn.label} <ArrowRight className="w-4 h-4" />
              </a>
            )}
            {secondary_btn?.label && (
              <a href={secondary_btn.href || '#'} className="inline-flex items-center gap-2 px-7 py-4 rounded-2xl border-2 border-gray-200 text-gray-700 font-bold text-sm hover:border-violet-300 hover:text-violet-700 transition">
                {secondary_btn.label} <ChevronDown className="w-4 h-4" />
              </a>
            )}
          </div>
          {bullets.length > 0 && (
            <div className="flex items-center gap-6 flex-wrap">
              {bullets.map((t) => (
                <div key={t} className="flex items-center gap-2 text-sm text-gray-500">
                  <CheckCircle className="w-4 h-4 text-green-500 shrink-0" />
                  {t}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right — custom media, or the product mockup */}
        <div className="relative hidden md:block">
          {video_url ? (
            <video src={video_url} poster={image_url} className="w-full rounded-3xl shadow-2xl" autoPlay muted loop playsInline />
          ) : image_url ? (
            <img src={image_url} alt={heading || 'OrderFlow'} className="w-full rounded-3xl shadow-2xl object-cover" />
          ) : show_mockup ? (
            <HeroMockup />
          ) : null}
        </div>
      </div>
    </section>
  );
}

function HeroMockup() {
  return (
    <div className="relative w-full aspect-square max-w-md mx-auto">
      {/* Main card */}
      <div className="absolute inset-0 m-8 bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden">
        <div className="bg-gradient-to-br from-violet-600 to-indigo-600 p-5">
          <div className="flex items-center justify-between text-white mb-4">
            <span className="font-bold">Live Orders</span>
            <span className="text-xs bg-white/20 px-2 py-1 rounded-full">Today</span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-white text-center">
            {[['24', 'Orders'], ['Rs 184K', 'Revenue'], ['97%', 'Fulfilment']].map(([v, l]) => (
              <div key={l} className="bg-white/10 rounded-xl p-3">
                <p className="font-black text-lg">{v}</p>
                <p className="text-xs opacity-80">{l}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="p-4 space-y-2">
          {[
            { id: '#1042', item: 'Chicken Burger × 2', status: 'Preparing', color: 'bg-yellow-100 text-yellow-700' },
            { id: '#1041', item: 'BBQ Pizza × 1', status: 'Ready', color: 'bg-green-100 text-green-700' },
            { id: '#1040', item: 'Grilled Fish × 3', status: 'Delivered', color: 'bg-gray-100 text-gray-500' },
          ].map((o) => (
            <div key={o.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
              <div>
                <p className="text-xs font-bold text-gray-700">{o.id}</p>
                <p className="text-xs text-gray-500">{o.item}</p>
              </div>
              <span className={`text-xs px-2 py-1 rounded-full font-medium ${o.color}`}>{o.status}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Floating badge — notifications */}
      <div className="absolute top-2 right-2 bg-white shadow-xl rounded-2xl px-3 py-2 border border-gray-100 text-xs">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 bg-green-500 rounded-full flex items-center justify-center"><CheckCircle className="w-3 h-3 text-white" /></div>
          <span className="font-semibold text-gray-700">New Order!</span>
        </div>
      </div>

      {/* Floating badge — loyalty */}
      <div className="absolute bottom-6 -left-2 bg-white shadow-xl rounded-2xl px-3 py-2 border border-gray-100 text-xs">
        <div className="flex items-center gap-2">
          <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
          <span className="font-semibold text-gray-700">+120 pts earned</span>
        </div>
      </div>
    </div>
  );
}