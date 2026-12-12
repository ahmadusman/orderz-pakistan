import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { createPageUrl } from '@/utils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { QrCode, Download, Utensils, Table2, Loader2, ExternalLink, AlertCircle, RefreshCw, Plus } from 'lucide-react';
import QRCodePreview from '@/components/qrcode/QRCodePreview';
import QRDesignControls from '@/components/qrcode/QRDesignControls';
import { downloadQRCode } from '@/lib/qrDownload';
import { getPublicOrigin } from '@/lib/publicOrigin';
import { useEffectiveVendor } from '@/hooks/useEffectiveVendor';

// Shows the exact URL a QR encodes, in plain text, plus a "Test this link"
// action. Permanent safeguard so a vendor can verify the destination before
// spending money on printing.
function QrDestination({ url }) {
  return (
    <div className="w-full mt-1">
      <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2">
        <span className="text-xs text-gray-500 font-medium shrink-0">Encodes:</span>
        <span className="text-xs font-mono text-gray-700 truncate flex-1" title={url}>{url}</span>
        <a href={url} target="_blank" rel="noopener noreferrer">
          <Button size="sm" variant="outline" className="h-7 px-2 text-xs shrink-0">
            <ExternalLink className="w-3 h-3 mr-1" /> Test this link
          </Button>
        </a>
      </div>
    </div>
  );
}

export default function QRCodeDesigner() {
  // The destination must come from the *effective* vendor (the session vendor,
  // or the impersonated vendor under admin view) — never base44.auth.me(),
  // which returns the admin and would encode every impersonated session with
  // the admin's id. No default/sample vendor is ever substituted.
  const { effectiveUser: user, isLoading } = useEffectiveVendor();
  const queryClient = useQueryClient();
  const { data: tables = [] } = useQuery({
    queryKey: ['qr-tables', user?.id],
    queryFn: () => base44.entities.Table.filter({ vendor_id: user.id }),
    enabled: !!user?.id,
  });
  // Table QR secrets — lazily minted server-side on first ask. The secret in
  // the printed URL (?table=<id>&t=<token>) is what lets a scan open a guest
  // session; a table link without it can only browse the menu.
  const {
    data: qrTokenTables = [],
    isLoading: qrTokensLoading,
    isError: qrTokensError,
    refetch: refetchQrTokens,
  } = useQuery({
    queryKey: ['table-qr-tokens', user?.id],
    queryFn: async () => {
      const res = await base44.functions.invoke('managePOSTerminal', {
        action: 'get_table_qr_codes',
        vendor_id: user.id,
      });
      return res.data?.tables || [];
    },
    enabled: !!user?.id,
    staleTime: 5 * 60 * 1000,
  });
  const qrTokenByTable = Object.fromEntries(qrTokenTables.map((t) => [t.id, t.token]));
  // Table URLs are built ONLY once the secrets have resolved: a QR without
  // ?t=<token> opens no guest session, so it must never be rendered or saved.
  const qrTokensReady = !qrTokensLoading && !qrTokensError;

  const [newTableNumber, setNewTableNumber] = useState('');
  // Standard-plan vendors get QR tableside ordering but NOT the full Table
  // Management module (All-in-One). Letting them bootstrap a table here keeps
  // "generate and use table QR codes" working on Standard without the floor-plan
  // surface.
  const createTableMutation = useMutation({
    mutationFn: (table_number) => base44.entities.Table.create({
      vendor_id: user.id, table_number, capacity: 4, status: 'available', is_active: true,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['qr-tables', user.id] });
      setNewTableNumber('');
      toast.success('Table created');
    },
    onError: (e) => toast.error('Could not create table', { description: String(e?.message || e) }),
  });

  const [design, setDesign] = useState({
    fgColor: '#000000',
    bgColor: '#FFFFFF',
    showLogo: true,
    logoSize: 20,
    frameStyle: 'simple',
    labelText: 'Scan to View Menu',
    downloadSize: 1000,
  });
  const [downloading, setDownloading] = useState(false);

  if (isLoading) {
    return <div className="flex justify-center items-center min-h-screen"><Loader2 className="w-8 h-8 text-blue-500 animate-spin" /></div>;
  }

  // A wrong QR is far worse than no QR. If the effective vendor cannot be
  // resolved, fail visibly instead of falling back to any default value.
  if (!user || !user.id) {
    return (
      <div className="max-w-lg mx-auto p-6 mt-20">
        <Card>
          <CardContent className="p-8 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-full bg-red-50 flex items-center justify-center">
              <AlertCircle className="w-6 h-6 text-red-500" />
            </div>
            <h2 className="text-xl font-semibold text-gray-900">We couldn't load your menu link</h2>
            <p className="text-sm text-gray-500">Your restaurant's menu URL could not be resolved, so no QR code was generated. A QR pointing to the wrong restaurant is worse than none.</p>
            <Button onClick={() => window.location.reload()} className="mx-auto">
              <RefreshCw className="w-4 h-4 mr-2" /> Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const menuUrl = `${getPublicOrigin()}${createPageUrl('CustomerMenu')}?vendor=${user.id}`;
  const logoUrl = design.showLogo ? (user.vendor_logo_url || '') : '';

  const handleDownload = async (url, label, fileName) => {
    setDownloading(true);
    try {
      await downloadQRCode({ qrUrl: url, fgColor: design.fgColor, bgColor: design.bgColor, logoUrl, showLogo: design.showLogo, logoSize: design.logoSize, frameStyle: design.frameStyle, labelText: label, downloadSize: design.downloadSize, fileName });
    } finally {
      setDownloading(false);
    }
  };

  const handleDownloadAllTables = async () => {
    if (!qrTokensReady) return;
    setDownloading(true);
    try {
      for (const table of tables) {
        const token = qrTokenByTable[table.id];
        if (!token) continue; // never emit a token-less table QR
        const url = `${menuUrl}&table=${table.id}&t=${token}`;
        await downloadQRCode({ qrUrl: url, fgColor: design.fgColor, bgColor: design.bgColor, logoUrl, showLogo: design.showLogo, logoSize: design.logoSize, frameStyle: design.frameStyle, labelText: `Table ${table.table_number}`, downloadSize: design.downloadSize, fileName: `table-${table.table_number}-qr` });
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><QrCode className="w-6 h-6 text-blue-500" /> QR Code Designer</h1>
        <p className="text-sm text-gray-500">Design branded QR codes for your menu and tables</p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><QrCode className="w-5 h-5" /> Design Options</CardTitle></CardHeader>
          <CardContent><QRDesignControls design={design} setDesign={setDesign} /></CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Utensils className="w-5 h-5" /> Menu QR Code</CardTitle></CardHeader>
          <CardContent className="flex flex-col items-center gap-4">
            <QRCodePreview qrUrl={menuUrl} fgColor={design.fgColor} bgColor={design.bgColor} logoUrl={logoUrl} logoSize={design.logoSize} frameStyle={design.frameStyle} labelText={design.labelText} />
            <QrDestination url={menuUrl} />
            <Button onClick={() => handleDownload(menuUrl, design.labelText, 'menu-qr-code')} disabled={downloading} className="w-full">
              {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Download Menu QR
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base"><Table2 className="w-5 h-5" /> Table QR Codes</CardTitle>
            {tables.length > 0 && (
              <Button size="sm" variant="outline" onClick={handleDownloadAllTables} disabled={downloading || !qrTokensReady}>
                {downloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Download All
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {tables.length === 0 ? (
            <div className="space-y-3 py-4">
              <p className="text-sm text-gray-500 text-center">No tables yet. Add one to generate its QR code — customers scan it to order at that table.</p>
              <div className="flex gap-2 max-w-md mx-auto">
                <Input
                  placeholder="Table 1"
                  value={newTableNumber}
                  onChange={(e) => setNewTableNumber(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && newTableNumber.trim()) createTableMutation.mutate(newTableNumber.trim()); }}
                />
                <Button
                  onClick={() => newTableNumber.trim() && createTableMutation.mutate(newTableNumber.trim())}
                  disabled={createTableMutation.isPending || !newTableNumber.trim()}
                >
                  {createTableMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Add Table
                </Button>
              </div>
            </div>
          ) : !qrTokensReady ? (
            <div className="py-8 text-center space-y-2">
              {qrTokensLoading ? (
                <>
                  <Loader2 className="w-6 h-6 text-blue-500 animate-spin mx-auto" />
                  <p className="text-sm text-gray-500">Preparing each table's secure link…</p>
                </>
              ) : (
                <>
                  <AlertCircle className="w-6 h-6 text-red-500 mx-auto" />
                  <p className="text-sm text-gray-500">The table links could not be prepared, so no QR code was generated.</p>
                  <Button size="sm" variant="outline" onClick={() => refetchQrTokens()} className="mx-auto">
                    <RefreshCw className="w-4 h-4 mr-1" /> Retry
                  </Button>
                </>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {tables.map(table => {
                const token = qrTokenByTable[table.id];
                const tableLabel = `Table ${table.table_number}`;
                // No secret, no QR — a code without ?t= can only browse the menu.
                if (!token) {
                  return (
                    <div key={table.id} className="flex flex-col items-center justify-center gap-2 p-4 bg-amber-50 rounded-xl border border-amber-200 text-center">
                      <AlertCircle className="w-5 h-5 text-amber-600" />
                      <p className="text-sm font-semibold text-amber-900">{tableLabel}</p>
                      <p className="text-xs text-amber-700">This table's secure link is not ready, so its QR code is withheld.</p>
                    </div>
                  );
                }
                const tableUrl = `${menuUrl}&table=${table.id}&t=${token}`;
                return (
                  <div key={table.id} className="flex flex-col items-center gap-3 p-4 bg-gray-50 rounded-xl border border-gray-100">
                    <QRCodePreview qrUrl={tableUrl} fgColor={design.fgColor} bgColor={design.bgColor} logoUrl={logoUrl} logoSize={design.logoSize} frameStyle={design.frameStyle} labelText={tableLabel} />
                    <QrDestination url={tableUrl} />
                    <Button size="sm" variant="outline" onClick={() => handleDownload(tableUrl, tableLabel, `table-${table.table_number}-qr`)} disabled={downloading} className="w-full">
                      <Download className="w-4 h-4" /> Download
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}