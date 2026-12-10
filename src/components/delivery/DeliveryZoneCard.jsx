import React from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Circle as CircleIcon, Pencil, Pentagon, Trash2 } from 'lucide-react';

const feeSummary = (z) => {
  const parts = [];
  if (z.base_fee) parts.push(`${z.base_fee} base`);
  if (z.per_km_rate) parts.push(`+${z.per_km_rate}/km`);
  if (!z.base_fee && !z.per_km_rate) parts.push('No fee');
  if (typeof z.min_fee === 'number') parts.push(`min ${z.min_fee}`);
  if (typeof z.max_fee === 'number') parts.push(`max ${z.max_fee}`);
  if (typeof z.free_delivery_over === 'number') parts.push(`free over ${z.free_delivery_over}`);
  return parts.join(' • ');
};

export default function DeliveryZoneCard({ zone, color, busy, onEdit, onDelete, onToggle }) {
  return (
    <Card className="p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
          <p className="font-semibold truncate">{zone.name}</p>
        </div>
        <Switch checked={zone.is_active !== false} disabled={busy} onCheckedChange={onToggle} />
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <Badge variant="outline" className="flex items-center gap-1">
          {zone.zone_type === 'polygon' ? <Pentagon className="w-3 h-3" /> : <CircleIcon className="w-3 h-3" />}
          {zone.zone_type === 'polygon'
            ? `${(zone.polygon || []).length} points`
            : `${zone.radius_km || 5} km radius`}
        </Badge>
        {zone.is_active === false && <Badge variant="secondary">Inactive</Badge>}
      </div>
      <p className="text-xs text-gray-500">Fee: {feeSummary(zone)}</p>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" className="flex-1" onClick={onEdit} disabled={busy}>
          <Pencil className="w-4 h-4 mr-1" /> Edit
        </Button>
        <Button variant="outline" size="sm" className="text-red-600 border-red-300 hover:text-red-700" onClick={onDelete} disabled={busy}>
          <Trash2 className="w-4 h-4" />
        </Button>
      </div>
    </Card>
  );
}