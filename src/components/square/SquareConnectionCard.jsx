import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { Loader2, Link2, Unlink, RefreshCw, AlertCircle } from "lucide-react";

const errText = (e) => e?.response?.data?.error || e.message || "Something went wrong";

export default function SquareConnectionCard() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke("manageSquareIntegration", { action: "status" });
      setStatus(res.data);
    } catch (e) {
      toast({ title: "Could not load Square status", description: errText(e), variant: "destructive" });
    }
    setLoading(false);
  };

  useEffect(() => { loadStatus(); }, []);

  const connect = async () => {
    try {
      const res = await base44.functions.invoke("manageSquareIntegration", { action: "oauth_url", origin: window.location.origin });
      if (res.data?.url) window.location.href = res.data.url;
    } catch (e) {
      toast({ title: "Cannot start Square connection", description: errText(e), variant: "destructive" });
    }
  };

  const setLocation = async (locationId) => {
    setSaving(true);
    try {
      await base44.functions.invoke("manageSquareIntegration", { action: "set_location", location_id: locationId });
      toast({ title: "Location saved", description: "Paid orders will mirror into this Square location." });
      await loadStatus();
    } catch (e) {
      toast({ title: "Could not save location", description: errText(e), variant: "destructive" });
    }
    setSaving(false);
  };

  const disconnect = async () => {
    setSaving(true);
    try {
      await base44.functions.invoke("manageSquareIntegration", { action: "disconnect" });
      toast({ title: "Square disconnected", description: "Order mirroring is paused. Reconnect anytime — nothing is lost." });
      await loadStatus();
    } catch (e) {
      toast({ title: "Could not disconnect", description: errText(e), variant: "destructive" });
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-10">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </CardContent>
      </Card>
    );
  }

  const integration = status?.integration;
  const connected = integration?.status === "connected";
  const locations = status?.locations || [];
  const hasLocation = !!integration?.location_id;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              Square account
              {status?.environment && (
                <Badge variant={status.environment === "production" ? "default" : "secondary"}>
                  {status.environment}
                </Badge>
              )}
            </CardTitle>
            <CardDescription>
              {connected
                ? "Connected via your own Square login — no API tokens to manage."
                : "Connect your Square account to import your menu and mirror paid orders into your Square reporting."}
            </CardDescription>
          </div>
          <Button variant="ghost" size="icon" onClick={loadStatus} aria-label="Refresh">
            <RefreshCw className="w-4 h-4 text-gray-400" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {integration?.error_message && (
          <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{integration.error_message}</span>
          </div>
        )}

        {!connected && (
          <Button onClick={connect} className="w-full bg-slate-900 hover:bg-slate-800">
            <Link2 className="w-4 h-4 mr-2" /> Connect Square
          </Button>
        )}

        {connected && (
          <>
            <div className="space-y-1">
              <p className="text-sm font-medium">Square location</p>
              {locations.length > 0 ? (
                <Select
                  value={integration.location_id || undefined}
                  onValueChange={(v) => v && setLocation(v)}
                  disabled={saving}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={hasLocation ? integration.location_id : "Choose a location"} />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((loc) => (
                      <SelectItem key={loc.id} value={loc.id}>
                        {loc.name} {loc.status !== "ACTIVE" ? `(${loc.status.toLowerCase()})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <p className="text-xs text-gray-500">No locations found on this Square account.</p>
              )}
              <p className="text-xs text-gray-500">
                The Square location your imported menu came from, and where paid orders are mirrored.
              </p>
            </div>

            <div className="flex items-center justify-between text-xs text-gray-500">
              <span>
                {integration.orders_synced > 0 && `${integration.orders_synced} orders mirrored`}
                {integration.orders_synced > 0 && integration.last_sync &&
                  ` · last ${new Date(integration.last_sync).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}`}
              </span>
              <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700" onClick={disconnect} disabled={saving}>
                <Unlink className="w-3.5 h-3.5 mr-1" /> Disconnect
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}