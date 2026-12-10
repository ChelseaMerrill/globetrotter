import styles from "./app-shell.module.css";

/** Signed-in app shell. Home and years add the app header; trips add their own. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <div className={styles.shell}>{children}</div>;
}
