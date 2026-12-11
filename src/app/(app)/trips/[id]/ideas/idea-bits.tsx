import { Icon } from "@/components/icon";
import { placeCategories, type PlaceCategory } from "@/lib/categories";
import { ideaStatuses, type IdeaStatus } from "@/lib/ideas";
import { placePhotoUrl } from "@/lib/places";

/**
 * The place's Google photo, or a category-colored block when there is none:
 * with the idea's name on it when given (S-Ideas "Idea without a photo"), else the category icon.
 */
export function IdeaPhoto({
  photoRef,
  category,
  name,
  className,
}: {
  photoRef: string | null;
  category: PlaceCategory;
  name?: string;
  className?: string;
}) {
  if (photoRef) {
    // eslint-disable-next-line @next/next/no-img-element -- served by our own photo route
    return <img src={placePhotoUrl(photoRef)} alt="" className={className} />;
  }
  const c = placeCategories[category];
  return (
    <span className={`${className ?? ""} c-${c.tone}`} data-fallback="" aria-hidden="true">
      {name ? (
        <span className="disp" data-name="">
          {name}
        </span>
      ) : (
        <Icon name={c.icon} size="xl" />
      )}
    </span>
  );
}

const statusIcons = { idea: null, planned: "calendar", booked: "check", done: "check" } as const;

/** "Idea", "Planned · Jun 14", "Booked", "Done". */
export function StatusPill({
  status,
  scheduledOn,
}: {
  status: IdeaStatus;
  scheduledOn?: string | null;
}) {
  const icon = statusIcons[status];
  const date =
    status === "planned" && scheduledOn
      ? new Date(`${scheduledOn}T12:00:00Z`).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          timeZone: "UTC",
        })
      : null;
  return (
    <span className={`st st-${status}`}>
      {icon && <Icon name={icon} size="s" />}
      {ideaStatuses[status]}
      {date && ` · ${date}`}
    </span>
  );
}
