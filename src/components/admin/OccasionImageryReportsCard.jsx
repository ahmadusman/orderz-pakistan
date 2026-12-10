import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { base44 } from '@/api/base44Client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Flag, Loader2 } from 'lucide-react';
import { toast } from '@/lib/dialogs';

// Admin review surface for vendor-reported AI occasion imagery. AI generation
// exclusions are prompt-enforced only, so a vendor can receive an inappropriate
// image; each report freezes the occasion, the exact prompt that produced the
// asset, and its URL — so the prompt can be corrected in the occasion catalog
// (src/lib/occasionHeaders.js) rather than being regenerated blindly.
export default function OccasionImageryReportsCard() {
  const qc = useQueryClient();
  const [notes, setNotes] = useState({}); // report id -> draft admin note

  const { data: reports = [], isLoading } = useQuery({
    queryKey: ['occasion-imagery-reports'],
    queryFn: () => base44.entities.OccasionImageryReport.filter({}, '-created_date', 50),
  });

  const patch = async (r, data) => {
    try {
      await base44.entities.OccasionImageryReport.update(r.id, data);
      qc.invalidateQueries({ queryKey: ['occasion-imagery-reports'] });
      toast.success('Report updated');
    } catch {
      toast.error('Failed to update report');
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Flag className="w-5 h-5 text-red-500" />
          Occasion Imagery Reports
          {reports.length > 0 && <Badge className="bg-red-500">{reports.filter((r) => r.status === 'new').length} new</Badge>}
        </CardTitle>
        <CardDescription>
          Vendor-flagged AI occasion imagery. Each report shows the exact prompt that produced the asset — fix misfiring prompts in the occasion catalog, then mark the report handled.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading && <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-muted-foreground" /></div>}
        {!isLoading && reports.length === 0 && (
          <p className="text-sm text-muted-foreground py-4 text-center">
            No imagery reports yet. When a vendor flags a generated occasion header, it appears here with the prompt that produced it.
          </p>
        )}
        {reports.map((r) => (
          <div key={r.id} className="border rounded-lg p-3 space-y-2">
            <div className="flex gap-3">
              {r.media_type === 'image' ? (
                <img src={r.asset_url} alt={r.occasion_label} className="w-20 h-20 object-cover rounded border shrink-0" />
              ) : (
                <video src={r.asset_url} muted loop autoPlay playsInline className="w-20 h-20 object-cover rounded border shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-sm">{r.occasion_label || r.occasion_id}</span>
                  <Badge variant="outline">{r.media_type}</Badge>
                  <Badge className={r.status === 'new' ? 'bg-amber-500' : r.status === 'reviewed' ? 'bg-blue-500' : 'bg-emerald-600'}>{r.status}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">{r.vendor_name || r.vendor_id} · {new Date(r.created_date).toLocaleString()}</p>
                <a href={r.asset_url} target="_blank" rel="noreferrer" className="text-xs text-blue-600 underline break-all">{r.asset_url}</a>
              </div>
            </div>
            <div>
              <Label className="text-xs">Prompt sent (frozen at generation time)</Label>
              <p className="text-xs text-gray-600 bg-muted/50 border rounded p-2 mt-1 max-h-24 overflow-auto">{r.prompt}</p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <Label className="text-xs">Status</Label>
                <Select value={r.status} onValueChange={(v) => patch(r, { status: v })}>
                  <SelectTrigger className="w-36 mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="new">New</SelectItem>
                    <SelectItem value="reviewed">Reviewed</SelectItem>
                    <SelectItem value="resolved">Resolved</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1 min-w-[220px]">
                <Label className="text-xs">Admin notes</Label>
                <Input
                  className="mt-1"
                  value={notes[r.id] ?? r.admin_notes ?? ''}
                  onChange={(e) => setNotes((p) => ({ ...p, [r.id]: e.target.value }))}
                  placeholder="What was wrong / what to fix in the prompt"
                />
              </div>
              <Button size="sm" variant="outline" onClick={() => patch(r, { admin_notes: notes[r.id] ?? r.admin_notes ?? '' })}>Save notes</Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}