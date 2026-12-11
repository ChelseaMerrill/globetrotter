import s from "./costs.module.css";

type View = "costs" | "balances";

/** The Costs | Balances switch before the URL is known (no links, no badge yet). */
export function SwitchPlaceholder({ current }: { current: View }) {
  return (
    <div className={`seg ${s.switch}`} aria-hidden="true">
      <span className={current === "costs" ? s.switchOn : undefined}>Costs</span>
      <span className={current === "balances" ? s.switchOn : undefined}>Balances</span>
    </div>
  );
}

function Block({ height, light }: { height: number; light?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={light ? "sk l" : "sk"}
      style={{ display: "block", width: "100%", height, borderRadius: 22 }}
    />
  );
}

/**
 * Costs and Balances while loading (S-Costs "Loading"): the switch, then the
 * summary and cards on phone; the summary, table and Balances aside on laptop.
 */
export function CostsSkeleton({ current }: { current: View }) {
  return (
    <div className={s.skeleton} aria-busy="true">
      <p className="sr-only" role="status">
        {current === "costs" ? "Loading costs…" : "Loading balances…"}
      </p>
      <SwitchPlaceholder current={current} />
      {current === "costs" ? (
        <>
          <Block height={150} />
          <div className={s.skeletonBody}>
            <div className={s.skeleton}>
              <Block height={110} light />
              <Block height={110} light />
            </div>
            <div className={s.laptopOnly}>
              <Block height={260} light />
            </div>
          </div>
        </>
      ) : (
        <>
          <Block height={220} />
          <Block height={140} light />
        </>
      )}
    </div>
  );
}
