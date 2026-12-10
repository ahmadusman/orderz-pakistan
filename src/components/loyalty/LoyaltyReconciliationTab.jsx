import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck, Wrench } from 'lucide-react';
import { toast } from 'sonner';

/**
 * THE POINTS AUDIT.
 *
 * A member's balance is a cache; the ledger is what actually happened. This
 * screen compares the two for every wallet (server-side, in pages) and shows
 * which ones disagree. Repair is a separate, explicit step: it sets the cached
 * balance to the ledger's signed sum — never the other way round — and each
 * write is guarded on the balance the audit read, so a live credit is skipped
 * rather than overwritten.
 */
export default function LoyaltyReconciliationTab({ vendorId }) {
  const [report, setReport] = useState(null);
  const [running, setRunning] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const [confirmRepair, setConfirmRepair] = useState(false);
  const queryClient = useQueryClient();

  const runAudit = async (mode = 'report') => {
    const setBusy = mode === 'repair' ? setRepairing : setRunning;
    setBusy(true);
    const res = await base44.functions.invoke('manageLoyaltyAdmin', {
      action: 'reconcile',
      vendor_id: vendorId,
      mode,
    });
    setBusy(false);

    if (res.data?.error) { toast.error(res.data.error); return null; }
    setReport(res.data);
    return res.data;
  };

  const repair = async () => {
    setConfirmRepair(false);
    const result = await runAudit('repair');
    if (!result) return;
    const r = result.repair || {};
    toast.success(
      `Repaired ${r.repaired || 0} balance${r.repaired === 1 ? '' : 's'}` +
      (r.skipped ? ` · ${r.skipped} skipped (balance moved during the audit)` : '') +
      (r.failed ? ` · ${r.failed} failed` : ''),
    );
    queryClient.invalidateQueries({ queryKey: ['loyalty-members'] });
    queryClient.invalidateQueries({ queryKey: ['loyalty-stats'] });
    queryClient.invalidateQueries({ queryKey: ['loyalty-ledger'] });
  };

  const summary = report?.summary;
  const drift = report?.drift || [];
  const repairResult = report?.repair;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-purple-600" />
                Points audit
              </CardTitle>
              <CardDescription>
                Compares every member's points balance with the transaction ledger behind it.
              </CardDescription>
            </div>
            <Button onClick={() => runAudit('report')} disabled={running || repairing}>
              {running ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {running ? 'Auditing…' : 'Run audit'}
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {!report ? (
            <p className="py-6 text-sm text-gray-600">
              Run an audit to check the store's balances. Nothing is changed by an audit.
            </p>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-3 rounded-lg bg-gray-50">
                <p className="text-xs text-gray-600">Members scanned</p>
                <p className="text-xl font-bold">{summary?.wallets ?? 0}</p>
              </div>
              <div className="p-3 rounded-lg bg-emerald-50">
                <p className="text-xs text-gray-600">Balances agree</p>
                <p className="text-xl font-bold text-emerald-700">{summary?.consistent ?? 0}</p>
              </div>
              <div className="p-3 rounded-lg bg-amber-50">
                <p className="text-xs text-gray-600">Drifted</p>
                <p className="text-xl font-bold text-amber-700">{summary?.drifted ?? 0}</p>
              </div>
              <div className="p-3 rounded-lg bg-red-50">
                <p className="text-xs text-gray-600">Total drift</p>
                <p className="text-xl font-bold text-red-700">{summary?.total_abs_delta ?? 0}</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {report && drift.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-amber-600" />
                  Balances that disagree
                </CardTitle>
                <CardDescription>
                  A repair sets the balance to the ledger's total — the ledger is the record of what happened.
                </CardDescription>
              </div>
              <Button
                variant="destructive"
                onClick={() => setConfirmRepair(true)}
                disabled={repairing || running}
              >
                {repairing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Wrench className="w-4 h-4 mr-2" />}
                {repairing ? 'Repairing…' : `Repair ${summary?.drifted ?? 0} balance${summary?.drifted === 1 ? '' : 's'}`}
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Member</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead className="text-right">Stored balance</TableHead>
                    <TableHead className="text-right">Ledger total</TableHead>
                    <TableHead className="text-right">Difference</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {drift.map((row) => (
                    <TableRow key={row.wallet_id}>
                      <TableCell className="font-medium">{row.customer_name || 'Unknown'}</TableCell>
                      <TableCell>{row.customer_phone}</TableCell>
                      <TableCell className="text-right">{row.cached_balance}</TableCell>
                      <TableCell className="text-right">{row.ledger_sum}</TableCell>
                      <TableCell className={`text-right font-bold ${row.delta > 0 ? 'text-red-600' : 'text-amber-600'}`}>
                        {row.delta > 0 ? '+' : ''}{row.delta}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {report.truncated && (
              <p className="text-xs text-gray-500 mt-2">
                Showing the first {drift.length} of {summary?.drifted} drifted balances.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {report && summary?.drifted === 0 && (
        <Card>
          <CardContent className="py-6 flex items-center gap-3 text-emerald-700">
            <CheckCircle2 className="w-6 h-6" />
            <div>
              <p className="font-semibold">Every balance matches its ledger</p>
              <p className="text-sm text-gray-600">
                {summary?.wallets ?? 0} members checked, no drift found.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {repairResult && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Last repair</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2 text-sm">
            <Badge className="bg-emerald-500">{repairResult.repaired} repaired</Badge>
            {repairResult.skipped > 0 && <Badge className="bg-amber-500">{repairResult.skipped} skipped</Badge>}
            {repairResult.failed > 0 && <Badge className="bg-red-500">{repairResult.failed} failed</Badge>}
            {repairResult.remaining > 0 && <Badge variant="outline">{repairResult.remaining} over this run's cap</Badge>}
            {repairResult.skipped > 0 && (
              <p className="w-full text-xs text-gray-600">
                A skipped balance moved while the audit was running (a live order, most likely).
                Run the audit again to include it.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <AlertDialog open={confirmRepair} onOpenChange={setConfirmRepair}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Repair {summary?.drifted ?? 0} balances?</AlertDialogTitle>
            <AlertDialogDescription>
              Each flagged member's stored balance will be set to the total of their transactions.
              Points are never invented or removed beyond that correction, and a balance that changes
              during the repair is skipped.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={repair}>Repair balances</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}