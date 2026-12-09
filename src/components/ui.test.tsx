import { describe, expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { Icon } from "./icon";
import { Avatar, IconButton, PersonChip, Stamp, TripStatusPill } from "./ui";

describe("Icon", () => {
  test("is hidden from screen readers unless labelled", () => {
    const { container } = render(<Icon name="map" />);
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  test("is announced when it has a label", () => {
    render(<Icon name="offline" label="Offline" />);
    expect(screen.getByRole("img", { name: "Offline" })).toBeDefined();
  });
});

describe("Stamp", () => {
  test("pairs category color with an icon and a word", () => {
    const { container } = render(<Stamp kind="cost" category="accommodations" />);
    const stamp = container.querySelector(".stamp");
    expect(stamp?.className).toContain("c-lodge");
    expect(stamp?.querySelector("svg")).not.toBeNull();
    expect(stamp?.textContent).toBe("Accommodations");
  });
});

describe("people", () => {
  test("avatar shows Me for the owner and an initial for others", () => {
    render(
      <>
        <Avatar person={{ name: "Me", isMe: true }} />
        <Avatar person={{ name: "priya", colorIndex: 1 }} />
      </>,
    );
    expect(screen.getByTitle("Me").textContent).toBe("Me");
    expect(screen.getByTitle("priya").textContent).toBe("P");
  });

  test("person chip exposes its selected state", () => {
    render(<PersonChip person={{ name: "Alex" }} selected />);
    expect(screen.getByRole("button", { name: /Alex/ }).getAttribute("aria-pressed")).toBe("true");
  });
});

test("icon button is named by its label", () => {
  render(<IconButton icon="settings" label="Trip settings" />);
  expect(screen.getByRole("button", { name: "Trip settings" })).toBeDefined();
});

test("in-progress trip pill shows the day", () => {
  render(<TripStatusPill status="now" day={3} />);
  expect(screen.getByText("In progress · Day 3")).toBeDefined();
});
