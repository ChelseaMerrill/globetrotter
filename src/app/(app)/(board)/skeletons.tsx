import type { CSSProperties } from "react";
import styles from "../home.module.css";

/** A placeholder block (`.sk`) with the corner radius of what it stands in for. */
export function Bone({
  width,
  height,
  radius = 10,
  light,
  style,
}: {
  width: number | string;
  height: number;
  radius?: number;
  light?: boolean;
  style?: CSSProperties;
}) {
  return (
    <span
      aria-hidden="true"
      className={light ? "sk l" : "sk"}
      style={{ display: "block", width, height, borderRadius: radius, ...style }}
    />
  );
}

/** A trip card while it loads: cover, title, when · where. */
function CardBone({ cover, light }: { cover: number; light?: boolean }) {
  return (
    <div className="col" style={{ gap: 8 }}>
      <Bone width="100%" height={cover} radius={20} light={light} />
      <Bone width="65%" height={16} />
      <Bone width="45%" height={12} light />
    </div>
  );
}

/** S-Entry · Home loading: a lead card, a section label, then two columns of cards. */
export function HomeSkeleton() {
  return (
    <div className={styles.layout} aria-busy="true">
      <span className="sr-only" role="status">
        Loading your trips…
      </span>
      <div className={styles.primary} style={{ gap: 18 }}>
        <Bone width="100%" height={200} radius={22} />
        <Bone width="45%" height={18} />
        <div className="masonry">
          <div className="mcol">
            <Bone width="100%" height={220} radius={20} />
            <Bone width="60%" height={14} />
            <Bone width="100%" height={120} radius={20} light />
          </div>
          <div className="mcol">
            <Bone width="100%" height={160} radius={20} light />
            <Bone width="70%" height={14} />
            <Bone width="100%" height={200} radius={20} />
          </div>
        </div>
      </div>
      <aside className={`${styles.aside} ${styles.wideOnly}`}>
        <Bone width="100%" height={340} radius={20} light />
      </aside>
    </div>
  );
}

/** Year loading (P-Year layout): the year, a month label, then its cards. */
export function YearSkeleton() {
  return (
    <>
      <span className="sr-only" role="status">
        Loading trips…
      </span>
      <Bone width={140} height={52} style={{ marginTop: 4 }} />
      <div className="col" style={{ gap: 12 }} aria-busy="true">
        <Bone width={90} height={14} />
        <div className={styles.grid}>
          <CardBone cover={190} />
          <CardBone cover={190} light />
        </div>
      </div>
    </>
  );
}
