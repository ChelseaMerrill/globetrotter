import { Icon, type IconName } from "@/components/icon";
import styles from "./trip.module.css";

/** Stand-in for a section that later issues build out. */
export function SectionPlaceholder({
  icon,
  title,
  text,
}: {
  icon: IconName;
  title: string;
  text: string;
}) {
  return (
    <main className={`page ${styles.main}`}>
      <div className={styles.placeholder}>
        <div className={styles.badge}>
          <Icon name={icon} size="xl" />
        </div>
        <h2 className="h2">{title}</h2>
        <p className="muted" style={{ margin: 0, maxWidth: 300 }}>
          {text}
        </p>
      </div>
    </main>
  );
}
