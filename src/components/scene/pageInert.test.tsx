import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { PAGE_CONTENT_ID } from "@/config/site";

import { focusWhenPageFree, holdPageInert } from "./pageInert";

let page: HTMLElement;
let button: HTMLButtonElement;

beforeEach(() => {
  document.body.innerHTML = `<div id="${PAGE_CONTENT_ID}"><button id="gear">gear</button></div>`;
  page = document.getElementById(PAGE_CONTENT_ID) as HTMLElement;
  button = document.getElementById("gear") as HTMLButtonElement;
});

afterEach(() => {
  holdPageInert("loading", false);
  holdPageInert("settings", false);
  document.body.innerHTML = "";
});

describe("holdPageInert", () => {
  it("keeps the page inert while anyone holds it", () => {
    holdPageInert("loading", true);
    holdPageInert("settings", true);
    holdPageInert("loading", false);
    expect(page.inert).toBe(true);
    holdPageInert("settings", false);
    expect(page.inert).toBe(false);
  });
});

describe("focusWhenPageFree", () => {
  it("focuses at once when nothing holds the page", () => {
    focusWhenPageFree(button);
    expect(button).toHaveFocus();
  });

  it("waits for the page to be free, then focuses (a dialog closed under the loading screen)", () => {
    holdPageInert("loading", true);
    focusWhenPageFree(button);
    expect(button).not.toHaveFocus();

    holdPageInert("loading", false);

    expect(button).toHaveFocus();
  });

  it("does not take the focus from something that has it by then", () => {
    const other = document.createElement("input");
    document.body.append(other);
    holdPageInert("loading", true);
    focusWhenPageFree(button);
    other.focus();

    holdPageInert("loading", false);

    expect(other).toHaveFocus();
  });

  it("forgets a control that left the page", () => {
    holdPageInert("loading", true);
    focusWhenPageFree(button);
    button.remove();

    expect(() => holdPageInert("loading", false)).not.toThrow();
    expect(document.body).toHaveFocus();
  });
});
