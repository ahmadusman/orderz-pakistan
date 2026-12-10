import React from "react";
import { Link } from "react-router-dom";
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Clock } from "lucide-react";

// Shared screen for POS integrations that are not currently available.
// No credentials are collected and no simulated connection state is shown —
// the vendor sees a plain, honest status.
export default function POSUnavailableScreen({ provider, blurb }) {
  return (
    <div className="max-w-xl mx-auto p-6">
      <div className="flex items-center gap-3 mb-6">
        <Link to="/VendorDashboard">
          <Button variant="ghost" size="sm"><ArrowLeft className="w-4 h-4 mr-1" /> Back</Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold">{provider} POS</h1>
          <p className="text-sm text-gray-500">Integration status</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-gray-400" /> Not yet available
          </CardTitle>
          <CardDescription>{blurb}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-gray-500">
            OrderFlow runs your restaurant on its own POS, kitchen display, and online ordering — nothing is
            blocked while this integration is pending. It will appear here the moment it is live.
          </p>
        </CardContent>
        <CardFooter>
          <Button asChild variant="outline">
            <Link to="/VendorDashboard">Back to dashboard</Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}