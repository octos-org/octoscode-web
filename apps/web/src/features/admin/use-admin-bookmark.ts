import { useEffect, useState } from "react";
import type { SettingsSectionId } from "../product-controls/types.ts";
import type { AdminState } from "./use-admin-state.ts";

function bookmarkSection(): SettingsSectionId | null {
  switch (window.location.pathname.replace(/\/$/, "")) {
    case "/admin/users":
      return "users";
    case "/admin/audit":
      return "audit";
    case "/admin/server":
      return "metrics";
    default:
      return null;
  }
}

/** Resolve an incoming dashboard bookmark once Core has checked this identity. */
export function useAdminBookmark(
  access: AdminState["status"],
  open: boolean,
  section: SettingsSectionId,
  setOpen: (open: boolean) => void,
  setSection: (section: SettingsSectionId) => void,
) {
  const [pending, setPending] = useState(bookmarkSection);
  useEffect(() => {
    if (!pending || access === "pending") return;
    if (access === "admin") {
      setSection(pending);
      setOpen(true);
    }
    setPending(null);
  }, [pending, access, setOpen, setSection]);

  useEffect(() => {
    const bookmark = bookmarkSection();
    if (!bookmark || pending || (open && section === bookmark)) return;
    // Leaving the bookmarked section returns to the web app's own base.
    const url = new URL(window.location.href);
    url.pathname = import.meta.env.BASE_URL;
    window.history.replaceState(window.history.state, "", url);
  }, [pending, open, section]);
}
