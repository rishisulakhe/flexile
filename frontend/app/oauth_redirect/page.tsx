"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

export default function OauthRedirect() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState("Processing authorization...");

  useEffect(() => {
    const code = searchParams.get("code");
    const state = searchParams.get("state");

    if (!window.opener) {
      setStatus("No parent window found. Please close this window and try again.");
      return;
    }

    // If we have a code, this is a GitHub OAuth callback from settings
    if (code) {
      try {
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- window.opener is not typed correctly
        (window.opener as WindowProxy).postMessage({ type: "oauth-callback", code, state }, window.location.origin);
        setStatus("Authorization successful! This window should close automatically...");
        // Close the window after a short delay
        setTimeout(() => window.close(), 1000);
      } catch {
        setStatus("Failed to communicate with parent window. Please close this window.");
      }
    } else {
      // This is the standard OAuth complete message (for NextAuth)
      try {
        // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- window.opener is not typed correctly
        (window.opener as WindowProxy).postMessage("oauth-complete");
        setTimeout(() => window.close(), 1000);
      } catch {
        setStatus("Failed to communicate with parent window.");
      }
    }
  }, [searchParams]);

  return (
    <div className="flex min-h-screen items-center justify-center">
      <p className="text-muted-foreground">{status}</p>
    </div>
  );
}
