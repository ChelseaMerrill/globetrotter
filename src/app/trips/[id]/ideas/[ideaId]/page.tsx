import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { getIdea, ideaSchedule } from "@/data/ideas";
import { getItinerary } from "@/data/itinerary";
import { getTrip } from "@/data/trips";
import { todayIn } from "@/lib/home";
import { scheduleDays } from "@/lib/schedule";
import { IdeaDetail } from "./idea-detail";

export const metadata: Metadata = { title: "Idea · Globetrotter" };

/** Idea detail (F16, P-IdeaDetail): Google data, notes, status, edit, delete, Navigate. */
export default function IdeaPage({ params }: PageProps<"/trips/[id]/ideas/[ideaId]">) {
  return (
    <Suspense
      fallback={
        <div className="col" style={{ gap: 14, maxWidth: 640, margin: "0 auto" }} aria-busy="true">
          <Skeleton width="100%" height={230} />
          <div className="col" style={{ gap: 12, padding: "0 16px" }}>
            <Skeleton width="40%" height={24} />
            <Skeleton width="80%" height={36} />
            <Skeleton width="100%" height={44} />
          </div>
        </div>
      }
    >
      <Idea params={params} />
    </Suspense>
  );
}

async function Idea({ params }: Pick<PageProps<"/trips/[id]/ideas/[ideaId]">, "params">) {
  const { id, ideaId } = await params;
  const [idea, trip, schedule, { items }] = await Promise.all([
    getIdea(id, ideaId),
    getTrip(id),
    ideaSchedule(id, ideaId),
    getItinerary(id),
  ]);
  if (!idea || !trip) notFound();
  const days = trip.startDate
    ? scheduleDays(items, trip.startDate, trip.endDate ?? trip.startDate, trip.timeZone)
    : [];
  return (
    <IdeaDetail
      tripId={id}
      idea={idea}
      schedule={schedule}
      days={days}
      items={items}
      today={todayIn(trip.timeZone, new Date())}
      tripZone={trip.timeZone}
    />
  );
}
