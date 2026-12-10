import { Skeleton } from "@/components/ui";

export function FormSkeleton() {
  return (
    <div className="col" style={{ gap: 18, padding: "64px 16px" }} aria-busy="true">
      <Skeleton width="100%" height={72} />
      <Skeleton width="100%" height={72} />
      <Skeleton width="100%" height={120} />
    </div>
  );
}
