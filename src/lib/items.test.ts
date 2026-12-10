import { describe, expect, test } from "vitest";
import {
  attachmentInfo,
  checkAttachment,
  navigateUrl,
  parseItemInput,
  parseLinks,
  safeFileName,
  slotTimes,
  type ItemInput,
} from "./items";

const raw = (more: Partial<ItemInput> = {}): ItemInput => ({
  title: "Belém Tower",
  category: "sight",
  startDate: "2027-06-14",
  endDate: "",
  allDay: false,
  startTime: "10:00",
  endTime: "11:30",
  timeZone: "Europe/Lisbon",
  endTimeZone: "",
  notes: "",
  ideaId: "",
  ...more,
});

const errors = (more: Partial<ItemInput>) => {
  const r = parseItemInput(raw(more));
  return r.ok ? {} : r.errors;
};

describe("parseItemInput", () => {
  test("a timed item; end date defaults to the start", () => {
    expect(parseItemInput(raw())).toEqual({
      ok: true,
      value: {
        title: "Belém Tower",
        category: "sight",
        startDate: "2027-06-14",
        endDate: "2027-06-14",
        allDay: false,
        startTime: "10:00",
        endTime: "11:30",
        timeZone: "Europe/Lisbon",
        endTimeZone: null,
        notes: null,
        ideaId: null,
      },
    });
  });

  test("needs a title and a start time unless all day", () => {
    expect(errors({ title: "  " }).title).toMatch(/Give it a name/);
    expect(errors({ startTime: "" }).startTime).toMatch(/All day/);
    const allDay = parseItemInput(raw({ allDay: true, startTime: "", endTime: "" }));
    expect(allDay.ok && allDay.value).toMatchObject({ startTime: null, endTime: null });
  });

  test("an end before the start is caught on the same day in one zone", () => {
    expect(errors({ startTime: "14:00", endTime: "13:00" }).endTime).toMatch(/overnight/);
    expect(errors({ startTime: "14:00", endTime: "14:00" }).endTime).toBeDefined();
    // Overnight, or ending at midnight, is fine.
    expect(errors({ startTime: "22:00", endTime: "07:00", endDate: "2027-06-15" })).toEqual({});
    expect(errors({ startTime: "22:00", endTime: "00:00" })).toEqual({});
    expect(errors({ endDate: "2027-06-13" }).endDate).toBe("Ends before it starts.");
  });

  test("a flight lands in another zone", () => {
    const r = parseItemInput(
      raw({
        startDate: "2027-06-12",
        endDate: "2027-06-13",
        startTime: "19:40",
        endTime: "07:35",
        timeZone: "America/New_York",
        endTimeZone: "Europe/Lisbon",
      }),
    );
    expect(r.ok && r.value.endTimeZone).toBe("Europe/Lisbon");
    // A same-zone "end zone" is dropped.
    const same = parseItemInput(raw({ endTimeZone: "Europe/Lisbon" }));
    expect(same.ok && same.value.endTimeZone).toBeNull();
    expect(errors({ timeZone: "Mars/Olympus" }).timeZone).toBeDefined();
  });

  test("tidies text, ignores bad categories and idea ids", () => {
    const r = parseItemInput(
      raw({ title: "  Time   Out ", category: "nope", notes: "  ", ideaId: "x" }),
    );
    expect(r.ok && r.value).toMatchObject({
      title: "Time Out",
      category: "other",
      notes: null,
      ideaId: null,
    });
    expect(errors({ notes: "x".repeat(2001) }).notes).toBeDefined();
  });
});

describe("slotTimes", () => {
  test("rounds down to the half hour, an hour long", () => {
    expect(slotTimes(10 * 60 + 47)).toEqual({ start: "10:30", end: "11:30" });
    expect(slotTimes(0)).toEqual({ start: "00:00", end: "01:00" });
    expect(slotTimes(23 * 60 + 50)).toEqual({ start: "23:30", end: "00:00" });
  });
});

describe("booking details", () => {
  test("links: https added, labels default to the site, blanks skipped", () => {
    expect(
      parseLinks(
        ["Manage booking", "", ""],
        ["getyourguide.com/b/88213", "https://www.tap.pt/x", ""],
      ),
    ).toEqual({
      ok: true,
      value: [
        { label: "Manage booking", url: "https://getyourguide.com/b/88213" },
        { label: "tap.pt", url: "https://www.tap.pt/x" },
      ],
    });
    expect(parseLinks(["Tickets"], [""])).toEqual({
      ok: false,
      error: "Add the web address for “Tickets”.",
    });
    expect(parseLinks([""], ["javascript:alert(1)"]).ok).toBe(false);
    expect(parseLinks([""], ["http://exa mple"]).ok).toBe(false);
  });

  test("navigate by coordinates, else by name", () => {
    expect(navigateUrl({ lat: 38.69, lng: -9.21, query: "Belém Tower" })).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=38.69%2C-9.21",
    );
    expect(navigateUrl({ query: "Belém Tower, Lisbon" })).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=Bel%C3%A9m%20Tower%2C%20Lisbon",
    );
  });

  test("attachments: PDFs and photos up to 4 MB", () => {
    expect(checkAttachment({ type: "application/pdf", size: 240 * 1024 })).toBeNull();
    expect(checkAttachment({ type: "text/html", size: 10 })).toMatch(/PDF or a photo/);
    expect(checkAttachment({ type: "image/png", size: 5 * 1024 * 1024 })).toMatch(/too large/);
    expect(attachmentInfo("application/pdf", 240 * 1024)).toBe("PDF · 240 KB");
    expect(attachmentInfo("image/jpeg", 2.5 * 1024 * 1024)).toBe("JPEG · 2.5 MB");
    expect(safeFileName("Sintra tickets (1).pdf")).toBe("Sintra-tickets-1.pdf");
    expect(safeFileName("../../etc/passwd")).toBe("etcpasswd");
    expect(safeFileName("票.pdf")).toBe("pdf");
  });
});
