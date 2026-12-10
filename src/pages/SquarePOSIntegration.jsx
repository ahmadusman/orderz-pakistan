import React from "react";
import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useEffectiveVendor } from "@/hooks/useEffectiveVendor";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { ArrowLeft, Loader2, ShieldCheck, Download, Receipt } from "lucide-react";
import SquareConnectionCard from "@/components/square/SquareConnectionCard";
import SquareMenuImport from "@/components/square/SquareMenuImport";
import SquareSyncHealth from "@/components/square/SquareSyncHealth";

export default function SquarePOSIntegration() {
  const { effectiveUser: user, isLoading: vendorLoading } = useEffectiveVendor();

  const { data: integrations = [], isLoading } = useQuery({
    queryKey: ["squareIntegration", user?.id],
    queryFn: () => base44.entities.ThirdPartyIntegration.filter({ vendor_id: user?.id, integration_type: "square_pos" }),
    enabled: !!user?.id,
  });

  const integration = integrations[0] || null;
  const connected = integration?.status === "connected";

  return (
    <div className="max-w-2xl mx-auto p-6">
      <div className="flex items-center gap-3 mb-6">
        <Link to="/VendorDashboard">
          <Button variant="ghost" size="sm"><ArrowLeft className="w-4 h-4 mr-1" /> Back</Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">Square Integration</h1>
          <p className="text-sm text-gray-500">Mirror OrderFlow sales into your Square account for complete reporting.</p>
        </div>
      </div>

      {vendorLoading || isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
        </div>
      ) : (
        <div className="space-y-6">
          <SquareConnectionCard />

          {connected ? (
            <>
              <SquareMenuImport />
              <SquareSyncHealth vendorId={user?.id} />
            </>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>What connecting Square does</CardTitle>
                <CardDescription>OrderFlow stays in charge of your menu and your prices — Square is a reporting mirror.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-gray-600">
                <div className="flex items-start gap-3">
                  <Download className="w-4 h-4 mt-0.5 text-blue-600 shrink-0" />
                  <p><span className="font-medium text-gray-800">One-time menu import.</span> Bring your Square catalog (categories, items, sizes, modifiers) into OrderFlow with a full preview before anything is written.</p>
                </div>
                <div className="flex items-start gap-3">
                  <Receipt className="w-4 h-4 mt-0.5 text-blue-600 shrink-0" />
                  <p><span className="font-medium text-gray-800">Automatic order mirroring.</span> Every paid OrderFlow order lands in Square as a <em>completed</em> record — never as an open ticket on your register — so your Square reporting stays complete.</p>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-4 h-4 mt-0.5 text-blue-600 shrink-0" />
                  <p><span className="font-medium text-gray-800">Nothing can break an order.</span> Mirroring happens after payment, with retries and full visibility on this page. Square can never delay or cancel a customer's order.</p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}