import React from "react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/use-toast";
import { Loader2, RefreshCw, CheckCircle, AlertTriangle } from "lucide-react";

const STATUS_STYLES = {
  queued: "bg-blue-100 text-blue-700",
  failed: "bg-red-100 text-red-700",
  disconnected: "bg-amber-100 text-amber-700",
  synced: "bg-green-100 text-green-700",
};

const errText = (e) => e?.response?.data?.error || e.message || "Something went wrong";

export default function SquareSyncHealth({ vendorId }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: jobs = [], isLoading } = useQuery({
    queryKey: ["squareSyncJobs", vendorId],
    queryFn: () => base44.entities.SquareSyncJob.filter({ vendor_id: vendorId }, "-created_date", 100),
    enabled: !!vendorId,
    refetchInterval: 60 * 1000,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["squareSyncJobs", vendorId] });

  const retry = useMutation({
    mutationFn: (jobId) => base44.functions.invoke("squareOrderSync", { action: "retry", job_id: jobId }),
    onSuccess: (res) => {
      toast({
        title: res.data?.status === "synced" ? "Order mirrored to Square" : "Retry attempted",
        description: res.data?.status === "synced" ? "The order now appears in your Square reporting."
          : res.data?.error || "Queued for the next push cycle.",
        variant: res.data?.status === "synced" ? undefined : "destructive",
      });
      invalidate();
    },
    onError: (e) => toast({ title: "Retry failed", description: errText(e), variant: "destructive" }),
  });

  const retryAll = useMutation({
    mutationFn: () => base44.functions.invoke("squareOrderSync", { action: "drain", vendor_scoped: true }),
    onSuccess: (res) => {
      toast({
        title: "Push cycle run",
        description: `${res.data?.synced || 0} mirrored · ${res.data?.retry_scheduled || 0} retrying · ${res.data?.failed || 0} failed · ${res.data?.disconnected || 0} parked`,
      });
      invalidate();
    },
    onError: (e) => toast({ title: "Push cycle failed", description: errText(e), variant: "destructive" }),
  });

  const pending = jobs.filter((j) => j.status === "queued" || j.status === "failed" || j.status === "disconnected");
  const syncedCount = jobs.filter((j) => j.status === "synced").length;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              Order mirroring
              {pending.length === 0 && syncedCount > 0 && <CheckCircle className="w-4 h-4 text-green-500" />}
            </CardTitle>
            <CardDescription>
              Every paid OrderFlow order is mirrored into Square automatically as a completed record — it can
              never delay or fail a customer order. Failures retry with backoff and stay visible here.
            </CardDescription>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => retryAll.mutate()}
            disabled={retryAll.isPending}
            aria-label="Run push cycle"
          >
            {retryAll.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4 text-gray-400" />}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-gray-400" /></div>
        ) : jobs.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-4">
            No orders mirrored yet — the first paid order after connecting will appear here.
          </p>
        ) : (
          <>
            <div className="flex items-center gap-2 text-xs">
              <Badge className={STATUS_STYLES.synced}>{syncedCount} synced</Badge>
              <Badge className={STATUS_STYLES.queued}>{jobs.filter((j) => j.status === "queued").length} queued</Badge>
              <Badge className={STATUS_STYLES.failed}>{jobs.filter((j) => j.status === "failed").length} failed</Badge>
              <Badge className={STATUS_STYLES.disconnected}>{jobs.filter((j) => j.status === "disconnected").length} parked</Badge>
            </div>

            {pending.length > 0 && (
              <div className="space-y-2">
                {pending.map((job) => (
                  <div key={job.id} className="flex items-start justify-between gap-3 rounded-lg border border-gray-100 bg-gray-50 p-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-gray-800">#{job.order_number || job.order_id.slice(0, 8)}</span>
                        <Badge className={`border-0 ${STATUS_STYLES[job.status] || ""}`}>{job.status}</Badge>
                        {job.attempts > 0 && <span className="text-xs text-gray-400">{job.attempts} attempts</span>}
                      </div>
                      {job.last_error && (
                        <p className="text-xs text-red-600 mt-0.5 flex items-start gap-1">
                          <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" /> {job.last_error}
                        </p>
                      )}
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => retry.mutate(job.id)}
                      disabled={retry.isPending || job.status === "queued"}
                    >
                      {retry.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Retry now"}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}