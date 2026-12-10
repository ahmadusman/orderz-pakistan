import React from 'react';
import { WEB_MENU_TEMPLATES } from '@/lib/webMenuTemplates';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Crown, Check } from 'lucide-react';

export default function TemplatesGallery({ config, onApply, isLocked }) {
  if (isLocked) {
    return (
      <div className="bg-white rounded-xl p-6 border space-y-4">
        <div className="flex items-center gap-2 text-amber-600">
          <Crown className="w-5 h-5" />
          <h3 className="font-bold">Web Menu Templates</h3>
        </div>
        <p className="text-sm text-gray-500">
          Professionally designed, full-menu templates are available on the <strong>Standard</strong> plan and up.
          Upgrade to instantly apply any of {WEB_MENU_TEMPLATES.length} ready-made looks to your web menu.
        </p>
        <Button asChild className="bg-amber-500 hover:bg-amber-600 text-white">
          <a href="/VendorPayment">Upgrade to unlock templates</a>
        </Button>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl p-4 border space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-bold flex items-center gap-2"><Crown className="w-4 h-4 text-amber-500"/> Web Menu Templates</h3>
          <p className="text-xs text-gray-500">{WEB_MENU_TEMPLATES.length} complete designs — apply one to instantly restyle your whole menu.</p>
        </div>
        <Badge variant="secondary" className="text-xs">Standard+</Badge>
      </div>

      <div className="grid sm:grid-cols-2 gap-3">
        {WEB_MENU_TEMPLATES.map((tpl) => {
          const isActive = config.primary_color === tpl.config.primary_color &&
            config.background_color === tpl.config.background_color &&
            config.font_family === tpl.config.font_family &&
            config.menu_layout === tpl.config.menu_layout;
          return (
            <button
              key={tpl.id}
              onClick={() => onApply(tpl)}
              className={`text-left border-2 rounded-xl overflow-hidden transition hover:shadow-md ${isActive ? 'border-blue-500 ring-2 ring-blue-100' : 'border-gray-200 hover:border-gray-300'}`}
            >
              {/* Preview swatch */}
              <div className="h-16 flex items-center justify-center relative"
                style={{ background: tpl.config.header_bg, color: tpl.config.header_text_color, fontFamily: tpl.config.font_family }}>
                <span className="text-2xl">{tpl.accent}</span>
                <span className="absolute bottom-1 left-2 text-[10px] font-semibold opacity-90">{tpl.config.menu_layout.toUpperCase()} · {tpl.config.header_layout}</span>
                {isActive && (
                  <span className="absolute top-1 right-1 bg-blue-500 text-white rounded-full p-0.5"><Check className="w-3 h-3"/></span>
                )}
              </div>
              <div className="p-2.5">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-sm">{tpl.name}</p>
                  <div className="flex gap-0.5">
                    {tpl.preview_colors.map((c, i) => (
                      <span key={i} className="w-3 h-3 rounded-full border border-gray-200" style={{ background: c }}/>
                    ))}
                  </div>
                </div>
                <p className="text-[11px] text-gray-500 leading-snug mt-0.5">{tpl.description}</p>
              </div>
            </button>
          );
        })}
      </div>
      <p className="text-[11px] text-gray-400 text-center">Applying a template replaces your current design. Fine-tune any element in the other tabs.</p>
    </div>
  );
}