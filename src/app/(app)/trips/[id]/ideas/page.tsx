import { Suspense } from "react";
import { Icon } from "@/components/icon";
import { OnlineButtonLink, OnlineLink } from "@/components/offline";
import { Skeleton, Stamp } from "@/components/ui";
import { listIdeas } from "@/data/ideas";
import { placePhotoUrl } from "@/lib/places";
import { SavedToast } from "../costs/saved-toast";
import styles from "../trip.module.css";
import s from "./ideas.module.css";

/** Ideas (F8). The full cards, filters and detail come with #12. */
export default function IdeasPage({ params, searchParams }: PageProps<"/trips/[id]/ideas">) {
  return (
    <main className={`page ${styles.main}`}>
      <Suspense
        fallback={
          <div className="col" style={{ gap: 10 }} aria-busy="true">
            <Skeleton width="100%" height={96} />
            <Skeleton width="100%" height={96} />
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

async function Toast({ searchParams }: Pick<PageProps<"/trips/[id]/ideas">, "searchParams">) {
  const { saved, n } = await searchParams;
  // Keyed per save: this page stays mounted between visits.
  return saved === "added" ? <SavedToast key={String(n)} message="Idea saved" /> : null;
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
        <h2 className="h2">No ideas yet</h2>
        <p className="muted" style={{ margin: 0, maxWidth: 300 }}>
          Places you might go and things you might do, saved before they’re planned.
        </p>
        <div style={{ marginTop: 6 }}>
          <OnlineButtonLink href={`/trips/${id}/ideas/new`} icon="plus">
            Add an idea
          </OnlineButtonLink>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <h2 className="h2 sp">
          {ideas.length} {ideas.length === 1 ? "idea" : "ideas"}
        </h2>
        <OnlineButtonLink
          href={`/trips/${id}/ideas/new`}
          icon="plus"
          small
          className={s.laptopOnly}
        >
          Add idea
        </OnlineButtonLink>
      </div>
      <ul className={s.list} aria-label="Ideas">
        {ideas.map((idea) => (
          <li key={idea.id} className={`card ${s.card}`}>
            {idea.photoRef ? (
              // eslint-disable-next-line @next/next/no-img-element -- served by our own photo route
              <img src={placePhotoUrl(idea.photoRef)} alt="" className={s.photo} />
            ) : (
              <span className={`${s.photo} ${s.noPhoto}`} aria-hidden="true">
                <Icon name="pin" />
              </span>
            )}
            <div className="col sp" style={{ gap: 4, minWidth: 0 }}>
              <strong style={{ fontSize: 15.5 }}>{idea.name}</strong>
              <div className="row wrap" style={{ gap: 6 }}>
                <Stamp kind="place" category={idea.category} />
                {idea.rating !== null && (
                  <span className="small muted">★ {idea.rating.toFixed(1)}</span>
                )}
              </div>
              {idea.address && <span className="small muted">{idea.address}</span>}
              {idea.notes && <p className={`hand ${s.notes}`}>{idea.notes}</p>}
            </div>
          </li>
        ))}
      </ul>
      <OnlineLink href={`/trips/${id}/ideas/new`} className={`fab ${s.fab}`}>
        <Icon name="plus" />
        Add idea
      </OnlineLink>
    </>
  );
}
