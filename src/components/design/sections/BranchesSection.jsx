import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Plus, X, MapPin } from 'lucide-react';

// Design Studio — "Linked Branches" (Layout tab).
//
// Two or more SEPARATE single-vendor stores presented as branches of each
// other: each vendor pastes the other branch's menu link here and picks a short
// name for its own location. The customer then lands on a small picker page and
// continues on whichever store they chose. Nothing is shared — no menu, cart,
// orders or loyalty — so there is no shared data to keep in sync.
//
// Every change goes into the shared draft via `sc`, so undo / revert / publish
// behave exactly like the rest of the Design Studio.
const MAX_LINKS = 10;

export default function BranchesSection({ config, sc }) {
  const links = Array.isArray(config.branch_links) ? config.branch_links : [];
  const enabled = config.branch_selector_enabled !== false;

  const setLink = (index, patch) => {
    const next = links.map((l, i) => (i === index ? { ...l, ...patch } : l));
    sc({ branch_links: next });
  };

  const addLink = () => {
    if (links.length >= MAX_LINKS) return;
    sc({ branch_links: [...links, { label: '', url: '' }], branch_selector_enabled: true });
  };

  const removeLink = (index) => {
    sc({ branch_links: links.filter((_, i) => i !== index) });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Linked Branches</CardTitle>
        <CardDescription>
          Show a “choose a location” page before the menu, linking this store to your other locations.
          Each branch keeps its own menu, prices and orders.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label htmlFor="branch_label">This location’s name</Label>
          <Input
            id="branch_label"
            value={config.branch_label || ''}
            onChange={(e) => sc({ branch_label: e.target.value })}
            placeholder="e.g. Clifton Branch"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Shown on this store’s own card in the picker. Leave blank to use the store name.
          </p>
        </div>

        <div className="space-y-2">
          <Label>Other locations</Label>
          {links.length === 0 && (
            <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
              No branches linked yet — customers go straight to your menu.
            </p>
          )}
          {links.map((link, index) => (
            <div key={index} className="flex items-start gap-2">
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] gap-2">
                <Input
                  value={link.label || ''}
                  onChange={(e) => setLink(index, { label: e.target.value })}
                  placeholder="Area / name (e.g. Gulberg)"
                  aria-label={`Branch ${index + 1} name`}
                />
                <Input
                  value={link.url || ''}
                  onChange={(e) => setLink(index, { url: e.target.value })}
                  placeholder="Menu link or slug"
                  aria-label={`Branch ${index + 1} link`}
                />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => removeLink(index)}
                aria-label={`Remove branch ${index + 1}`}
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" onClick={addLink} disabled={links.length >= MAX_LINKS}>
            <Plus className="w-4 h-4 mr-1.5" />
            Add location
          </Button>
          <p className="text-xs text-muted-foreground">
            Paste the other branch’s full menu URL (or its vendor slug). Do the same in that store’s
            Design Studio so both locations list each other.
          </p>
        </div>

        <div className="flex items-start justify-between gap-3 border-t pt-3">
          <div>
            <Label htmlFor="branch_selector_enabled" className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" />
              Show location picker
            </Label>
            <p className="mt-1 text-xs text-muted-foreground">
              {links.length === 0
                ? 'Add a location first — the picker needs at least one link.'
                : 'Customers choose a location before ordering. A customer who arrives from another branch skips straight to the menu.'}
            </p>
          </div>
          <Switch
            id="branch_selector_enabled"
            checked={enabled}
            disabled={links.length === 0}
            onCheckedChange={(v) => sc({ branch_selector_enabled: v })}
          />
        </div>
      </CardContent>
    </Card>
  );
}