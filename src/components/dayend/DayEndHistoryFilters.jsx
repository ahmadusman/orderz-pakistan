import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Download, FileSpreadsheet } from 'lucide-react';

// Date range + variance-above-tolerance filter, plus range export to CSV/XLSX.
export default function DayEndHistoryFilters({ filters, onChange, onExportCsv, onExportXls, disabled }) {
  return (
    <div className="flex flex-wrap items-end gap-4 bg-white border border-gray-200 rounded-lg p-4">
      <div className="flex flex-col gap-1">
        <Label htmlFor="deh-from" className="text-xs text-gray-500">From</Label>
        <Input id="deh-from" type="date" value={filters.from || ''} onChange={(e) => onChange({ ...filters, from: e.target.value })} className="w-40" />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="deh-to" className="text-xs text-gray-500">To</Label>
        <Input id="deh-to" type="date" value={filters.to || ''} onChange={(e) => onChange({ ...filters, to: e.target.value })} className="w-40" />
      </div>
      <div className="flex items-center gap-2 h-9">
        <Switch id="deh-above" checked={!!filters.aboveToleranceOnly} onCheckedChange={(v) => onChange({ ...filters, aboveToleranceOnly: v })} />
        <Label htmlFor="deh-above" className="text-sm text-gray-600">Variance above tolerance only</Label>
      </div>
      <div className="ml-auto flex gap-2">
        <Button variant="outline" size="sm" onClick={onExportCsv} disabled={disabled}><Download className="w-4 h-4 mr-1" /> CSV</Button>
        <Button variant="outline" size="sm" onClick={onExportXls} disabled={disabled}><FileSpreadsheet className="w-4 h-4 mr-1" /> XLSX</Button>
      </div>
    </div>
  );
}