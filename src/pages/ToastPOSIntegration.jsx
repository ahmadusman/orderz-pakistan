import React from "react";
import POSUnavailableScreen from "@/components/pos/POSUnavailableScreen";

// Toast has no public sandbox: API access exists only after an approved
// integration partnership (application → discovery/legal review → signed
// partner agreement → sandbox credentials → certification → alpha/beta → GA).
// Nothing to configure here until that process completes.
export default function ToastPOSIntegration() {
  return (
    <POSUnavailableScreen
      provider="Toast"
      blurb="Toast requires an approved integration partnership before any API access is possible — their process runs application, legal and security review, a signed partner agreement, then sandbox access and certification. The application has been submitted and this page becomes the integration once access is granted."
    />
  );
}