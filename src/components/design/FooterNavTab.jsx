import { toast } from '@/lib/dialogs';
import React, { useState, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Layout as LayoutIcon, Plus, Trash2, ChevronUp, ChevronDown, Pencil } from 'lucide-react';
import FooterNavIcon from '@/components/webmenu/FooterNavIcon';
import FooterNavIconPicker from '@/components/design/FooterNavIconPicker';
import { base44 } from '@/api/base44Client';
import {
  normalizeFooterItems, validateDestination, DESTINATION_TYPES, MAX_FOOTER_ITEMS, FOOTER_ITEMS_VERSION,
} from '@/lib/footerNavItems';

/**
 * FooterNavTab — the Footer Navigation editor.
 *
 * The bar's items are an ORDERED LIST of 3–5 vendor-defined items (label,
 * icon, destination, enabled, position) — added, removed, reordered, renamed.
 * Cart is a system item: fixed behaviour (badge + checkout) but renameable,
 * re-iconable, repositionable and hideable like any other. Every bar style —
 * the ten brand skins included — renders these items; a brand style controls
 * only appearance.
 *
 * Legacy slot configs (left1/cart/chat/orders …) are migrated on read by
 * normalizeFooterItems, preserving labels, enabled flags and uploaded icons;
 * editing then writes the full normalized list.
 */
export default function FooterNavTab({ config, setConfig, user }) {
  const [items, setItems] = useState(() => normalizeFooterItems(config.footer_menu_items).items);
  const pushedRef = useRef(JSON.stringify(items));

  // Re-sync when config is replaced externally (template applied, undo, …),
  // but never from our own push.
  useEffect(() => {
    const stored = JSON.stringify(normalizeFooterItems(config.footer_menu_items).items);
    if (stored !== pushedRef.current) {
      pushedRef.current = stored;
      setItems(normalizeFooterItems(config.footer_menu_items).items);
    }
  }, [config.footer_menu_items]);

  const push = (next) => {
    pushedRef.current = JSON.stringify(next);
    setItems(next);
    setConfig({ ...config, footer_menu_items: { version: FOOTER_ITEMS_VERSION, items: next } });
  };

  const updateItem = (id, patch) => {
    push(items.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const setDestType = (id, type) => {
    const it = items.find((x) => x.id === id);
    const entry = DESTINATION_TYPES.find((t) => t.type === type);
    const patch = { destination: { type, ...(type === 'category' || type === 'product' ? { value: '' } : {}) } };
    // A freshly added item still carries the placeholder label and cutlery
    // icon — it adopts the destination's own defaults (Profile → person icon).
    if (entry?.defaultLabel && it?.label === 'New item') patch.label = entry.defaultLabel;
    // The icon follows the destination while it is still an automatic one: the
    // placeholder cutlery of a new item, or the previous destination's default.
    const prevEntry = DESTINATION_TYPES.find((t) => t.type === it?.destination?.type);
    const iconIsAuto = it?.icon?.type === 'lucide'
      && (it.icon.name === 'utensils' || it.icon.name === prevEntry?.defaultIcon);
    if (entry?.defaultIcon && iconIsAuto) {
      patch.icon = { type: 'lucide', name: entry.defaultIcon };
    }
    updateItem(id, patch);
  };

  const setDestValue = (id, value) => {
    const it = items.find((x) => x.id === id);
    const dest = { ...it.destination, value };
    const err = validateDestination(dest);
    if (err) { toast.error(err); return; }
    updateItem(id, { destination: dest });
  };

  const moveItem = (id, dir) => {
    const i = items.findIndex((x) => x.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    push(next);
  };

  const addItem = () => {
    if (items.length >= MAX_FOOTER_ITEMS) {
      toast.error(`Up to ${MAX_FOOTER_ITEMS} items fit in the bar.`);
      return;
    }
    push([...items, {
      id: `item_${Date.now().toString(36)}`,
      label: 'New item',
      icon: { type: 'lucide', name: 'utensils' },
      destination: { type: 'menu' },
      enabled: true,
    }]);
  };

  const removeItem = (id) => {
    const it = items.find((x) => x.id === id);
    if (it?.system === 'cart') {
      toast.error('Cart is a system item — you can hide it with the toggle, but not remove it.');
      return;
    }
    push(items.filter((x) => x.id !== id));
  };

  // Destination target data (categories / products) for the two picker types.
  const { data: categories = [] } = useQuery({
    queryKey: ['footer-nav-categories', user?.id],
    queryFn: () => base44.entities.Category.filter({ vendor_id: user.id }),
    enabled: Boolean(user?.id),
  });
  const { data: menuItems = [] } = useQuery({
    queryKey: ['footer-nav-menu-items', user?.id],
    queryFn: () => base44.entities.MenuItem.filter({ vendor_id: user.id }),
    enabled: Boolean(user?.id),
  });

  const [iconPickerId, setIconPickerId] = useState(null);
  const activeColor = config.footer_active_color || config.primary_color || '#3B82F6';

  const rowError = (it) => validateDestination(it.destination);

  const DestValueControl = ({ it }) => {
    const d = it.destination || {};
    if (d.type === 'category') {
      return (
        <Select value={d.value || ''} onValueChange={(v) => setDestValue(it.id, v)}>
          <SelectTrigger className="w-full"><SelectValue placeholder="Choose category" /></SelectTrigger>
          <SelectContent>
            {categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
          </SelectContent>
        </Select>
      );
    }
    if (d.type === 'product') {
      return (
        <Select value={d.value || ''} onValueChange={(v) => setDestValue(it.id, v)}>
          <SelectTrigger className="w-full"><SelectValue placeholder="Choose product" /></SelectTrigger>
          <SelectContent>
            {menuItems.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
          </SelectContent>
        </Select>
      );
    }
    if (d.type === 'whatsapp' || d.type === 'phone' || d.type === 'url') {
      return (
        <DestTextInput
          key={it.id + d.type}
          it={it}
          placeholder={d.type === 'url' ? 'example.com/page' : d.type === 'phone' ? '+1 555 010 0123' : 'Leave empty to use your store number'}
          onCommit={(v) => setDestValue(it.id, v)}
        />
      );
    }
    return null;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><LayoutIcon className="w-5 h-5" />Footer Navigation Menu</CardTitle>
        <CardDescription>3–5 buttons at the bottom of your menu — every bar style uses your items, labels and icons</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Hide/show drives the SAME key the Layout tab's Mobile Nav Style
            select uses (layout_mobile_nav_style: 'none' hides the bar) — one
            source of truth, reachable from both tabs. */}
        <div className="flex items-center justify-between p-3 border rounded-lg">
          <div><Label>Show Bottom Navigation Bar</Label><p className="text-sm text-gray-500">Turn off to hide the fixed bar from your customers' menu</p></div>
          <Switch checked={config.layout_mobile_nav_style !== 'none'} onCheckedChange={(v) => setConfig({ ...config, layout_mobile_nav_style: v ? 'classic' : 'none' })} />
        </div>

        <div className="space-y-2">
          <Label>Footer Style</Label>
          <Select value={config.footer_menu_style || 'curved'} onValueChange={(v) => setConfig({ ...config, footer_menu_style: v })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="curved">Curved (Home bump)</SelectItem>
              <SelectItem value="flat">Flat</SelectItem>
              <SelectItem value="floating">Floating (rounded)</SelectItem>
              <SelectItem value="pill">Pill Bar</SelectItem>
              <SelectItem value="notch-dark">Notch (Dark Animated)</SelectItem>
              <SelectItem value="notch-pink">Floating Pink Bar</SelectItem>
              <SelectItem value="bold-red-bar">Bold Red Bar</SelectItem>
              <SelectItem value="cherry-bar">Cherry Bar</SelectItem>
              <SelectItem value="pakistan-notch">Liquid Notch (Pakistan Green)</SelectItem>
              <SelectItem value="orange-bar">Orange Pill Bar</SelectItem>
              <SelectItem value="crimson-bar">Crimson Bar</SelectItem>
              <SelectItem value="teal-bar">Teal Bar</SelectItem>
              <SelectItem value="coral-bar">Coral Dome Bar</SelectItem>
              <SelectItem value="amber-bar">Amber Slider Bar</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-gray-500">Brand bars keep their own shape and colours — but always render your items, labels and icons.</p>
        </div>

        {/* Labels + colours render on the themeable styles; the brand skins
            keep their own fixed look for these (appearance belongs to the style). */}
        {!['notch-dark', 'notch-pink', 'bold-red-bar', 'cherry-bar', 'pakistan-notch', 'orange-bar', 'crimson-bar', 'teal-bar', 'coral-bar', 'amber-bar'].includes(config.footer_menu_style) && (
          <>
            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div><Label>Show Labels</Label><p className="text-sm text-gray-500">Show text labels under the nav icons</p></div>
              <Switch checked={config.footer_show_labels !== false} onCheckedChange={(v) => setConfig({ ...config, footer_show_labels: v })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Active Icon Color</Label>
                <Input type="color" value={activeColor} onChange={(e) => setConfig({ ...config, footer_active_color: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Footer Background</Label>
                <Input type="color" value={config.footer_bg_color || '#FFFFFF'} onChange={(e) => setConfig({ ...config, footer_bg_color: e.target.value })} />
              </div>
            </div>
          </>
        )}

        <div className="border-t pt-4 space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-base font-semibold">Bar Items ({items.length}/{MAX_FOOTER_ITEMS})</Label>
            <Button size="sm" variant="outline" disabled={items.length >= MAX_FOOTER_ITEMS} onClick={addItem}>
              <Plus className="w-4 h-4 mr-1" />Add item
            </Button>
          </div>
          {items.map((it, i) => {
            const err = rowError(it);
            return (
              <div key={it.id} className="p-3 border rounded-lg space-y-2">
                <div className="flex items-center gap-2">
                  <div className="flex flex-col">
                    <button onClick={() => moveItem(it.id, -1)} disabled={i === 0} aria-label={`Move ${it.label} up`} className="text-gray-400 disabled:opacity-30 hover:text-gray-600"><ChevronUp className="w-4 h-4" /></button>
                    <button onClick={() => moveItem(it.id, 1)} disabled={i === items.length - 1} aria-label={`Move ${it.label} down`} className="text-gray-400 disabled:opacity-30 hover:text-gray-600"><ChevronDown className="w-4 h-4" /></button>
                  </div>
                  <button
                    onClick={() => setIconPickerId(it.id)}
                    title="Change icon"
                    className="shrink-0 p-1 rounded border border-gray-200 hover:bg-gray-50"
                  >
                    <FooterNavIcon icon={it.icon} color={activeColor} />
                  </button>
                  <Input
                    value={it.label}
                    onChange={(e) => updateItem(it.id, { label: e.target.value })}
                    placeholder="Label"
                    className="w-24"
                  />
                  <Select value={it.destination?.type || 'menu'} onValueChange={(v) => setDestType(it.id, v)} disabled={Boolean(it.system)}>
                    <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {DESTINATION_TYPES.filter((t) => t.type !== 'cart' || it.system).map((t) => (
                        <SelectItem key={t.type} value={t.type}>{t.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Switch checked={it.enabled !== false} onCheckedChange={(v) => updateItem(it.id, { enabled: v })} />
                  {it.system ? (
                    <Badge className="bg-blue-600 shrink-0">Cart</Badge>
                  ) : (
                    <Button size="icon" variant="ghost" className="shrink-0" onClick={() => removeItem(it.id)} aria-label={`Remove ${it.label}`}>
                      <Trash2 className="w-4 h-4 text-gray-400" />
                    </Button>
                  )}
                </div>
                {['category', 'product', 'whatsapp', 'phone', 'url'].includes(it.destination?.type) && (
                  <div className="pl-9 pr-2">
                    <DestValueControl it={it} />
                    {err && <p className="text-[11px] text-amber-600 mt-1">{err}</p>}
                  </div>
                )}
              </div>
            );
          })}
          <p className="text-xs text-gray-500">Items pointing at a feature you have turned off (WhatsApp, booking, rewards, gift cards) are hidden from your customers automatically.</p>
        </div>
      </CardContent>

      {/* Icon picker — searchable built-in library + custom upload, every slot */}
      <FooterNavIconPicker
        open={Boolean(iconPickerId)}
        onOpenChange={(v) => { if (!v) setIconPickerId(null); }}
        activeColor={activeColor}
        item={items.find((x) => x.id === iconPickerId)}
        onPick={(icon) => iconPickerId && updateItem(iconPickerId, { icon })}
      />
    </Card>
  );
}

function DestTextInput({ it, placeholder, onCommit }) {
  const [val, setVal] = useState(it.destination?.value || '');
  return (
    <Input
      value={val}
      onChange={(e) => setVal(e.target.value)}
      onBlur={() => { const v = val.trim(); if (v !== (it.destination?.value || '')) onCommit(v); }}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
      placeholder={placeholder}
      className="w-full"
    />
  );
}