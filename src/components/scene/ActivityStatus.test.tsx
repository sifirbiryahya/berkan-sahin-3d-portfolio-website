import { describe, expect, it } from "vitest";

import { STAND_UP_TEXT } from "@/config/usables";

import { activityAnnouncement } from "./ActivityStatus";

const seesaw = { id: "seesaw:1", label: "Tahterevalli", startText: "Tahterevalliye binildi." };
const bench = { id: "park-bench:swings", label: "Bank", startText: "Banka oturuldu." };
const none = { active: null, completed: null };

describe("what the activity status says (docs/adr/0019, 12C)", () => {
  it("says a seat taken, also when the character goes straight from one seat to another", () => {
    expect(activityAnnouncement({ active: seesaw, completed: null }, none)).toBe(seesaw.startText);
    expect(
      activityAnnouncement({ active: bench, completed: null }, { active: seesaw, completed: null }),
    ).toBe(bench.startText);
    expect(
      activityAnnouncement(
        { active: seesaw, completed: null },
        { active: seesaw, completed: null },
      ),
    ).toBeNull();
  });

  it("says the end of a route rather than standing up when both change at once", () => {
    const slide = { id: "slide", label: "Kaydırak", startText: "Kaydırağa çıkılıyor." };
    const done = { id: "slide", doneText: "Kaydıraktan kayıldı.", count: 1 };
    expect(
      activityAnnouncement({ active: null, completed: done }, { active: slide, completed: null }),
    ).toBe(done.doneText);
    expect(activityAnnouncement(none, { active: seesaw, completed: null })).toBe(STAND_UP_TEXT);
  });
});
