import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { tabbableElements, trapTab } from "./focusTrap";

function tab(root: HTMLElement, shiftKey = false) {
  const preventDefault = vi.fn();
  const moved = trapTab({ key: "Tab", shiftKey, preventDefault }, root);
  return { moved, preventDefault };
}

function renderDialog() {
  return render(
    <div data-testid="root" tabIndex={-1}>
      <button type="button">first</button>
      <input type="radio" name="g" value="a" aria-label="a" />
      <input type="radio" name="g" value="b" aria-label="b" defaultChecked />
      <input type="radio" name="g" value="c" aria-label="c" />
      <button type="button" disabled>
        off
      </button>
      <a href="#x">link</a>
      <span tabIndex={-1}>not a stop</span>
      <div hidden>
        <button type="button">hidden</button>
      </div>
      <button type="button">last</button>
    </div>,
  );
}

describe("tabbableElements", () => {
  it("lists the Tab stops in order: one radio per group, no disabled, hidden or tabindex -1", () => {
    renderDialog();

    const names = tabbableElements(screen.getByTestId("root")).map(
      (element) => element.getAttribute("aria-label") ?? element.textContent,
    );

    expect(names).toEqual(["first", "b", "link", "last"]);
  });

  it("takes the first radio of a group when none is checked", () => {
    render(
      <div data-testid="root">
        <input type="radio" name="g" aria-label="a" />
        <input type="radio" name="g" aria-label="b" />
      </div>,
    );

    expect(
      tabbableElements(screen.getByTestId("root")).map((element) =>
        element.getAttribute("aria-label"),
      ),
    ).toEqual(["a"]);
  });

  it("treats radios without a name as stops", () => {
    render(
      <div data-testid="root">
        <input type="radio" aria-label="a" />
        <input type="radio" aria-label="b" />
      </div>,
    );

    expect(tabbableElements(screen.getByTestId("root"))).toHaveLength(2);
  });

  it("skips what is inside an inert subtree", () => {
    render(
      <div data-testid="root">
        <div inert>
          <button type="button">x</button>
        </div>
        <button type="button">y</button>
      </div>,
    );

    expect(tabbableElements(screen.getByTestId("root")).map((e) => e.textContent)).toEqual(["y"]);
  });
});

describe("trapTab", () => {
  it("ignores keys other than Tab", () => {
    renderDialog();
    const preventDefault = vi.fn();

    expect(trapTab({ key: "a", shiftKey: false, preventDefault }, screen.getByTestId("root"))).toBe(
      false,
    );
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it("leaves a Tab that stays inside to the browser", () => {
    renderDialog();
    screen.getByRole("button", { name: "first" }).focus();

    expect(tab(screen.getByTestId("root")).moved).toBe(false);
  });

  it("wraps Tab from the last element to the first", () => {
    renderDialog();
    screen.getByRole("button", { name: "last" }).focus();

    const result = tab(screen.getByTestId("root"));

    expect(result.moved).toBe(true);
    expect(result.preventDefault).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "first" })).toHaveFocus();
  });

  it("wraps Shift+Tab from the first element to the last", () => {
    renderDialog();
    screen.getByRole("button", { name: "first" }).focus();

    tab(screen.getByTestId("root"), true);

    expect(screen.getByRole("button", { name: "last" })).toHaveFocus();
  });

  it("brings the focus in when it is on the container or outside", () => {
    renderDialog();
    const root = screen.getByTestId("root");
    root.focus();
    tab(root);
    expect(screen.getByRole("button", { name: "first" })).toHaveFocus();

    document.body.focus();
    tab(root, true);
    expect(screen.getByRole("button", { name: "last" })).toHaveFocus();
  });

  it("keeps the focus on the container when there is nothing to focus", () => {
    render(<div data-testid="root" tabIndex={-1} />);
    const root = screen.getByTestId("root");

    const result = tab(root);

    expect(result.moved).toBe(true);
    expect(root).toHaveFocus();
  });
});
