import { SectionPlaceholder } from "../section-placeholder";

/** The trip map (#24) needs Google Places coordinates. */
export default function MapPage() {
  return (
    <SectionPlaceholder
      icon="map"
      title="Map"
      text="Every stop on the trip, pinned. Arrives once places can be looked up."
    />
  );
}
