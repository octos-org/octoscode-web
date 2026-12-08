import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { DesktopFrame } from "./features/desktop/DesktopFrame.tsx";
import { ConnectionGate } from "./app/ConnectionGate.tsx";
import { FatalErrorBoundary } from "./features/error/FatalErrorBoundary.tsx";
import { PreferencesProvider } from "./features/preferences/preferences.tsx";
import { consumePairingLink } from "./features/connection/pairing.ts";
import { consumeInviteLink } from "./features/team/invite-link.ts";
import { consumeOAuthCallback } from "./features/connectors/connector-oauth.ts";
import { OAuthCallbackPage } from "./features/connectors/OAuthCallbackPage.tsx";
import { installTouchPress } from "./app/touch-press.ts";
import { noteWhatsNewAtStartup } from "./features/whats-new/whats-new-seen.ts";
import "./app/theme.css";
import "./app/base.css";

// Discard URL credentials on /admin paths before processing pairing and sign-in links.
if (
  window.location.pathname === "/admin" ||
  window.location.pathname.startsWith("/admin/")
) {
  window.history.replaceState(
    window.history.state,
    "",
    window.location.pathname,
  );
}

// WEB-PAIRING-CONTRACT-5100 §Client step 3: read `octos`/`pair` and rewrite the
// address before the first render. The HTML referrer policy also protects
// the resource requests made before this module runs.
consumePairingLink();
consumeInviteLink();
installTouchPress();
// N74: whether this browser used the app before, read before connecting
// writes anything, so a first visit is not told about "new" features.
noteWhatsNewAtStartup();
// A connector sign-in returning here: take its address off the page before the
// first render, the same way as a pairing link.
const oauthCallback = consumeOAuthCallback(window.location, window.history);

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root mount point");

createRoot(root).render(
  <StrictMode>
    <FatalErrorBoundary>
      <PreferencesProvider>
        {oauthCallback ? (
          <OAuthCallbackPage href={oauthCallback} />
        ) : (
          <DesktopFrame>
            <ConnectionGate />
          </DesktopFrame>
        )}
      </PreferencesProvider>
    </FatalErrorBoundary>
  </StrictMode>,
);
