import { afterEach, describe, expect, test, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { ConnectionBanner, OnlineButtonLink, OnlineLink, SaveButton, useOnline } from "./offline";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ refresh: () => {} }),
}));

function setOnline(online: boolean) {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(online);
  act(() => {
    window.dispatchEvent(new Event(online ? "online" : "offline"));
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Status() {
  return <p>{useOnline() ? "online" : "offline"}</p>;
}

describe("useOnline", () => {
  test("follows the browser's online and offline events", () => {
    render(<Status />);
    expect(screen.getByText("online")).toBeDefined();
    setOnline(false);
    expect(screen.getByText("offline")).toBeDefined();
    setOnline(true);
    expect(screen.getByText("online")).toBeDefined();
  });
});

describe("actions that need a connection", () => {
  test("a link is followable online and dimmed, unfollowable and explained offline", () => {
    render(
      <OnlineLink href="/trips/new" className="fab">
        New trip
      </OnlineLink>,
    );
    expect(screen.getByRole("link", { name: "New trip" }).getAttribute("href")).toBe("/trips/new");

    setOnline(false);
    const link = screen.getByRole("link", { name: "New trip · needs a connection" });
    expect(link.getAttribute("href")).toBeNull();
    expect(link.getAttribute("aria-disabled")).toBe("true");
  });

  test("an icon link keeps its label and says why", () => {
    setOnline(false);
    render(
      <OnlineLink href="/trips/a/settings" className="iconbtn" aria-label="Trip settings">
        ⚙
      </OnlineLink>,
    );
    expect(screen.getByRole("link", { name: "Trip settings · needs a connection" })).toBeDefined();
  });

  test("a button link turns into the disabled button style", () => {
    setOnline(false);
    render(<OnlineButtonLink href="/trips/a/costs/new">Add a cost</OnlineButtonLink>);
    const link = screen.getByRole("link", { name: "Add a cost · needs a connection" });
    expect(link.className).toContain("dis");
  });

  test("a save button is disabled offline", () => {
    render(<SaveButton pending={false}>Save cost</SaveButton>);
    expect(screen.getByRole("button", { name: "Save cost" }).hasAttribute("disabled")).toBe(false);
    setOnline(false);
    expect(
      screen.getByRole("button", { name: "Save cost · offline" }).hasAttribute("disabled"),
    ).toBe(true);
  });
});

describe("offline banner", () => {
  test("Home says its saved trips are showing (S-Entry)", () => {
    render(<ConnectionBanner />);
    expect(screen.queryByRole("status")).toBeNull();
    setOnline(false);
    expect(screen.getByRole("status").textContent).toBe(
      "Offline · showing your saved trips. New trips need a connection.",
    );
  });
});
