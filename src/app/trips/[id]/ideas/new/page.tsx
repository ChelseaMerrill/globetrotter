import type { Metadata } from "next";
import { Suspense } from "react";
import { AddIdea } from "./add-idea";

export const metadata: Metadata = { title: "Add idea · Globetrotter" };

/** Add idea (F8): Google Places search, then notes. */
export default function NewIdeaPage({ params }: PageProps<"/trips/[id]/ideas/new">) {
  return (
    <Suspense>
      <Screen params={params} />
    </Suspense>
  );
}

async function Screen({ params }: Pick<PageProps<"/trips/[id]/ideas/new">, "params">) {
  const { id } = await params;
  return <AddIdea tripId={id} />;
}
