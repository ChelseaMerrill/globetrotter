import { OfflineSupport } from "@/components/offline";
import styles from "./app-shell.module.css";

/**
 * Signed-in app shell. Home and years add the app header; trips add their own.
 * Also keeps upcoming trips saved for offline viewing (F30).
 */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className={styles.shell}>
      <OfflineSupport />
      {children}
    </div>
  );
}
