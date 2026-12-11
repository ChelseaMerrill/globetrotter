import { Skeleton } from "@/components/ui";

/** The board while it loads (S-Ideas "Loading"): a row of filter chips and two columns of cards. */
export function BoardSkeleton() {
  return (
    <div className="col" style={{ gap: 14 }} aria-busy="true">
      <div className="row">
        <Skeleton width={80} height={40} round />
        <Skeleton width={80} height={40} round light />
        <Skeleton width={80} height={40} round light />
      </div>
      <div className="masonry">
        <div className="mcol">
          <Skeleton width="100%" height={220} />
          <Skeleton width="60%" height={14} />
          <Skeleton width="100%" height={120} light />
        </div>
        <div className="mcol">
          <Skeleton width="100%" height={160} light />
          <Skeleton width="70%" height={14} />
          <Skeleton width="100%" height={200} />
        </div>
      </div>
    </div>
  );
}
