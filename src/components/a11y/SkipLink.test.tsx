import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { MAIN_CONTENT_ID } from "@/config/site";

import { SkipLink } from "./SkipLink";

describe("SkipLink", () => {
  it("renders a Turkish link that targets the main landmark", () => {
    render(<SkipLink />);

    const link = screen.getByRole("link", { name: "İçeriğe geç" });
    expect(link).toHaveAttribute("href", `#${MAIN_CONTENT_ID}`);
  });

  it("is the first element reached with the keyboard", async () => {
    const user = userEvent.setup();
    render(
      <>
        <SkipLink />
        <button type="button">Sonraki</button>
      </>,
    );

    await user.tab();

    expect(screen.getByRole("link", { name: "İçeriğe geç" })).toHaveFocus();
  });
});
