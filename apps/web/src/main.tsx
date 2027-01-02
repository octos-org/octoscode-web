import { isDotWindow } from "./features/connection/dot.ts";
import { lazy, StrictMode, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { DesktopFrame } from "./features/desktop/DesktopFrame.tsx";
import { ConnectionGate } from "./app/ConnectionGate.tsx";
import { FatalErrorBoundary } from "./features/error/FatalErrorBoundary.tsx";
import { PreferencesProvider } from "./features/preferences/preferences.tsx";
import { stripLegacyAdminCredentials } from "./features/admin/use-admin-bookmark.ts";
import { consumePairingLink } from "./features/connection/pairing.ts";
import { consumeInviteLink } from "./features/team/invite-link.ts";
import { consumeOAuthCallback } from "./features/connectors/connector-oauth.ts";
import { installTouchPress } from "./app/touch-press.ts";
import "./app/theme.css";
import "./app/base.css";

const OAuthCallbackPage = lazy(() =>
  import("./features/connectors/OAuthCallbackPage.tsx").then((m) => ({
    default: m.OAuthCallbackPage,
  })),
);

const GlobalTooltip = lazy(() =>
  import("./ui/GlobalTooltip.tsx").then((m) => ({ default: m.GlobalTooltip })),
);

// Discard legacy URL credentials before processing pairing and sign-in links.
stripLegacyAdminCredentials();
if (isDotWindow) document.title = "Octo · OctoSpace";

// WEB-PAIRING-CONTRACT-5100 §Client step 3: read `octos`/`pair` and rewrite the
// address before the first render. The HTML referrer policy also protects
// the resource requests made before this module runs.
consumePairingLink();
consumeInviteLink();
installTouchPress();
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
          <Suspense fallback={null}>
            <OAuthCallbackPage href={oauthCallback} />
          </Suspense>
        ) : (
          <DesktopFrame>
            <ConnectionGate />
          </DesktopFrame>
        )}
        <Suspense fallback={null}>
          <GlobalTooltip />
        </Suspense>
      </PreferencesProvider>
    </FatalErrorBoundary>
  </StrictMode>,
);
