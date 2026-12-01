import { BrowserPreferencesContent } from "../preferences/PreferencesDialog.tsx";
import {
  PreferencesTransferSection,
  type PreferencesTransferProps,
} from "../preferences/PreferencesTransfer.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./ProductSettings.module.css";

export function BrowserPreferencesSettings({
  transfer,
}: {
  transfer?: PreferencesTransferProps;
} = {}) {
  const t = useUiText();
  return (
    <section
      className={styles.browserPreferencesSection}
      aria-label={t("Browser preferences")}
    >
      <h3>{t("Browser preferences")}</h3>
      <BrowserPreferencesContent />
      {transfer ? (
        <PreferencesTransferSection {...transfer} headingLevel={4} />
      ) : null}
    </section>
  );
}
