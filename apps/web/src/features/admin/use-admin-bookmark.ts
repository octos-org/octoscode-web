import { useEffect, useState } from "react";
import type { SettingsSectionId } from "../product-controls/types.ts";
import type { AdminState } from "./use-admin-state.ts";

function legacyAdminPath() {
  const { pathname } = window.location;
  return pathname === "/admin" || pathname.startsWith("/admin/")
    ? pathname
    : null;
}

export function stripLegacyAdminCredentials() {
  const pathname = legacyAdminPath();
  if (pathname) window.history.replaceState(window.history.state, "", pathname);
}

function bookmarkDestination(): {
  section: SettingsSectionId;
  setting?: string;
  migrated?: boolean;
} | null {
  const pathname = legacyAdminPath();
  if (!pathname) return null;
  switch (pathname.replace(/\/$/, "")) {
    case "/admin":
    case "/admin/setup":
    case "/admin/setup/welcome":
    case "/admin/setup/wizard":
      return { section: "setup" };
    case "/admin/login":
      return { section: "setup", setting: "email-sign-in" };
    case "/admin/token":
    case "/admin/setup/rotate-token":
      return { section: "setup", setting: "admin-token" };
    case "/admin/users":
      return { section: "users" };
    case "/admin/audit":
      return { section: "audit" };
    case "/admin/server":
      return { section: "metrics" };
    default:
      return { section: "setup", migrated: true };
  }
}

/** Resolve an incoming dashboard bookmark once Core has checked this identity. */
export function useAdminBookmark(
  access: AdminState["status"],
  open: boolean,
  section: SettingsSectionId,
  setOpen: (open: boolean) => void,
  setSection: (section: SettingsSectionId) => void,
  setFocus: (focus: { section: SettingsSectionId; id: string }) => void,
) {
  const [pending, setPending] = useState(bookmarkDestination);
  useEffect(() => {
    if (!pending || access === "pending") return;
    if (access === "admin") {
      setSection(pending.section);
      if (pending.setting)
        setFocus({ section: pending.section, id: pending.setting });
      setOpen(true);
    }
    setPending(null);
  }, [pending, access, setOpen, setSection, setFocus]);

  const bookmark = bookmarkDestination();
  const bookmarkedSection = bookmark?.section;
  useEffect(() => {
    if (
      !bookmarkedSection ||
      pending ||
      (open && section === bookmarkedSection)
    )
      return;
    // Keep any session address the app set after stripping the legacy URL.
    const url = new URL(window.location.href);
    url.pathname = import.meta.env.BASE_URL;
    window.history.replaceState(window.history.state, "", url);
  }, [bookmarkedSection, pending, open, section]);

  return open && section === "setup" && bookmark?.migrated === true;
}
