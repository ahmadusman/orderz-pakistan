import React from "react";
import POSUnavailableScreen from "@/components/pos/POSUnavailableScreen";

export default function CloverPOSIntegration() {
  return (
    <POSUnavailableScreen
      provider="Clover"
      blurb="A Clover integration is planned for a future version. Nothing to configure yet — this page becomes the integration when it ships."
    />
  );
}