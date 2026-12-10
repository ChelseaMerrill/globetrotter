import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { Skeleton } from "@/components/ui";
import { requireOwner } from "@/lib/auth-guard";
import { parseYear } from "@/lib/years";

async function YearContent({ params }: { params: PageProps<"/year/[year]">["params"] }) {
  await requireOwner();
  const year = parseYear((await params).year);
  if (year === null) notFound();

  // Placeholder until the Year view (#8): trip cards, Someday group and summary.
  return (
    <>
      <h1 className="h1">{year}</h1>
      <div
        className="col"
        style={{ alignItems: "center", textAlign: "center", gap: 12, padding: "40px 20px" }}
      >
        <Icon name="calendar" size="xl" />
        <h2 className="h2">No trips in {year} yet</h2>
        <p className="muted" style={{ margin: 0, maxWidth: 290 }}>
          Trips you plan for {year} will show up here.
        </p>
      </div>
    </>
  );
}

export default function YearPage({ params }: PageProps<"/year/[year]">) {
  return (
    <main className="page">
      <Suspense fallback={<Skeleton width={120} height={34} />}>
        <YearContent params={params} />
      </Suspense>
    </main>
  );
}
