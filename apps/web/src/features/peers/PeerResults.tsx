import styles from "./PeerResults.module.css";
import { useSyncExternalStore } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import type { LazyPeerManager } from "./lazy-peer-manager.ts";
import { peerStatusLabel, type PeerRosterEntry } from "./peer-roster.ts";

export function PeerResults({
  manager,
  onOpen,
}: {
  manager: LazyPeerManager;
  onOpen: (peer: PeerRosterEntry) => void;
}) {
  const t = useUiText();
  const { peers } = useSyncExternalStore(
    manager.subscribe,
    manager.getSnapshot,
  );
  const landed = peers.filter((peer) => peer.activity === "done");
  if (!landed.length) return null;
  return (
    <section className={styles.results}>
      <h3>{t("Collaborator results")}</h3>
      <ul aria-label={t("Collaborator results")}>
        {landed.map((peer) => (
          <li key={peer.identity}>
            <button type="button" onClick={() => onOpen(peer)}>
              {peer.slug}
            </button>
            {" · "}
            {t(peerStatusLabel(peer))}
            {peer.answer || peer.error ? (
              <p>{peer.error || peer.answer}</p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
