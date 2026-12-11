import { Icon } from "@/components/icon";
import { placeCategories } from "@/lib/categories";
import type { MapPlace } from "@/lib/map";
import s from "./map.module.css";

/** Solid for scheduled places, dashed outline for ideas; category color and icon. */
export function MapPin({
  category,
  idea,
  selected,
}: {
  category: MapPlace["category"];
  idea?: boolean;
  selected?: boolean;
}) {
  const c = placeCategories[category];
  return (
    <span
      className={`pin ${s.pin} p-${c.tone} ${idea ? "idea" : ""} ${selected ? "sel" : ""}`}
      aria-hidden="true"
    >
      <Icon name={c.icon} size="s" />
    </span>
  );
}
