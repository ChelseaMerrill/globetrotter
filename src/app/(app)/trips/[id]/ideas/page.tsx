import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { OnlineButtonLink } from "@/components/offline";
import { Skeleton } from "@/components/ui";
import { listIdeas } from "@/data/ideas";
import { SavedToast } from "../costs/saved-toast";
import styles from "../trip.module.css";
import { IdeasBoard } from "./ideas-board";

/** Ideas (F8, F9): the board of pinned ideas, filterable by category and status. */
export default function IdeasPage({ params, searchParams }: PageProps<"/trips/[id]/ideas">) {
  return (
    <main className={`page ${styles.main}`}>
      <Suspense
        fallback={
          <div className="col" style={{ gap: 12 }} aria-busy="true">
            <Skeleton width="60%" height={32} />
            <div className="row" style={{ gap: 12, alignItems: "flex-start" }}>
              <Skeleton width="50%" height={220} />
              <Skeleton width="50%" height={160} />
            </div>
          </div>
        }
      >
        <Ideas params={params} />
      </Suspense>
      <Suspense>
        <Toast searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const messages = {
  added: "Idea saved",
  deleted: "Idea deleted",
} as const;

async function Toast({ searchParams }: Pick<PageProps<"/trips/[id]/ideas">, "searchParams">) {
  const { saved, n } = await searchParams;
  const message =
    typeof saved === "string" && saved in messages
      ? messages[saved as keyof typeof messages]
      : null;
  // Keyed per save: this page stays mounted between visits.
  return message ? <SavedToast key={String(n)} message={message} /> : null;
}

async function Ideas({ params }: Pick<PageProps<"/trips/[id]/ideas">, "params">) {
  const { id } = await params;
  const ideas = await listIdeas(id);

  if (!ideas.length) {
    return (
      <div className={styles.placeholder}>
        <div className={styles.badge}>
          <Icon name="ideas" size="xl" />
        </div>
        <h2 className="h2">Pin some ideas</h2>
        <p className="muted" style={{ margin: 0, maxWidth: 300 }}>
          Search restaurants, sights and tours. Google fills in photos, hours and ratings for you.
        </p>
        <div style={{ marginTop: 6 }}>
          <OnlineButtonLink href={`/trips/${id}/ideas/new`} icon="plus">
            Add an idea
          </OnlineButtonLink>
        </div>
      </div>
    );
  }
  return <IdeasBoard tripId={id} ideas={ideas} />;
}
