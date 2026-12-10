import React, { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useToast } from "@/components/ui/use-toast";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";
import { Loader2, CheckCircle, XCircle } from "lucide-react";

// Square redirects the vendor here after they approve access. The code is
// exchanged server-side with our app secret, and only for the signed-in vendor
// the connect link was issued to; the vendor never sees a token.
export default function SquareCallback() {
  const { toast } = useToast();
  const [phase, setPhase] = useState("working");
  const [error, setError] = useState(null);

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const code = urlParams.get("code");
    const oauthState = urlParams.get("state");
    const oauthError = urlParams.get("error") || urlParams.get("error_description");

    if (oauthError) {
      setError(`Square reported: ${oauthError}. Please start the connection again.`);
      setPhase("error");
      return;
    }
    if (!code || !oauthState) {
      setError("Missing connection data from Square. Please start the connection again from the Square page.");
      setPhase("error");
      return;
    }

    base44.functions.invoke("manageSquareIntegration", { action: "oauth_exchange", code, state: oauthState })
      .then((res) => {
        sessionStorage.removeItem("sq_cb_login");
        toast({ title: "Square connected", description: "Import your menu and start mirroring paid orders." });
        // The exchange finished on the canonical callback (no session needed
        // there); send the vendor back to the origin they started on.
        window.location.href = res.data?.redirect || "/SquarePOSIntegration";
      })
      .catch((e) => {
        // The exchange requires the signed-in vendor who started it. Not
        // signed in on this domain → sign in once and come back here (Square's
        // code stays valid for a few minutes). The flag stops a login loop.
        if (e?.response?.data?.code === "login_required" && !sessionStorage.getItem("sq_cb_login")) {
          sessionStorage.setItem("sq_cb_login", "1");
          base44.auth.redirectToLogin(window.location.href);
          return;
        }
        sessionStorage.removeItem("sq_cb_login");
        setError(e?.response?.data?.error || e.message || "The connection could not be completed.");
        setPhase("error");
      });
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
      <Card className="max-w-md w-full">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {phase === "working" ? (
              <><Loader2 className="w-5 h-5 animate-spin text-gray-400" /> Finishing your Square connection…</>
            ) : phase === "error" ? (
              <><XCircle className="w-5 h-5 text-red-500" /> Connection failed</>
            ) : (
              <><CheckCircle className="w-5 h-5 text-green-500" /> Square connected</>
            )}
          </CardTitle>
          {phase === "working" && (
            <CardDescription>This only takes a moment — you can close this page when it returns to OrderFlow.</CardDescription>
          )}
        </CardHeader>
        {phase === "error" && (
          <CardContent className="space-y-4">
            <p className="text-sm text-red-600">{error}</p>
            <Button asChild variant="outline" className="w-full">
              <Link to="/SquarePOSIntegration">Back to the Square page</Link>
            </Button>
          </CardContent>
        )}
      </Card>
    </div>
  );
}