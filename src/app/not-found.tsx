import { ButtonLink } from "@/components/ui";
import { Icon } from "@/components/icon";

export default function NotFound() {
  return (
    <main
      className="col"
      style={{ alignItems: "center", textAlign: "center", gap: 12, padding: "64px 20px" }}
    >
      <Icon name="map" size="xl" />
      <h1 className="h2">Off the map</h1>
      <p className="muted" style={{ margin: 0, maxWidth: 300 }}>
        There’s nothing at this address. It may have moved or been deleted.
      </p>
      <ButtonLink href="/" variant="sec" icon="home">
        Back to Home
      </ButtonLink>
    </main>
  );
}
