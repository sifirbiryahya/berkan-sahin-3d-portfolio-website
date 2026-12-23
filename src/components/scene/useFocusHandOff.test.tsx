import { fireEvent, render } from "@testing-library/react";
import { useRef } from "react";
import { describe, expect, it } from "vitest";

import { useFocusHandOff } from "./useFocusHandOff";

function Harness({ present }: { present: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useFocusHandOff(present, box, () => document.getElementById("fallback"));
  return (
    <>
      <button id="fallback" type="button">
        Aletler
      </button>
      <button id="other" type="button">
        Başka
      </button>
      <div ref={box}>{present ? <button type="button">Kalk</button> : null}</div>
    </>
  );
}

describe("useFocusHandOff (docs/adr/0019, 12C)", () => {
  it("hands the focus on when the control goes away while it has it", () => {
    const { getByText, rerender } = render(<Harness present />);
    getByText("Kalk").focus();
    rerender(<Harness present={false} />);
    expect(document.activeElement?.id).toBe("fallback");
  });

  it("leaves the focus alone when a press on the scene has taken it away", () => {
    const { getByText, rerender } = render(<Harness present />);
    getByText("Kalk").focus();
    fireEvent.mouseDown(document.body);
    getByText("Kalk").blur();
    rerender(<Harness present={false} />);
    expect(document.activeElement).toBe(document.body);
  });

  it("still hands the focus on after a finger dragged the scene, which moves no focus", () => {
    const { getByText, rerender } = render(<Harness present />);
    getByText("Kalk").focus();
    fireEvent.pointerDown(document.body, { pointerType: "touch" });
    rerender(<Harness present={false} />);
    expect(document.activeElement?.id).toBe("fallback");
  });

  it("leaves the focus alone when it was elsewhere", () => {
    const { getByText, rerender } = render(<Harness present />);
    getByText("Kalk").focus();
    getByText("Başka").focus();
    rerender(<Harness present={false} />);
    expect(document.activeElement?.id).toBe("other");
  });
});
