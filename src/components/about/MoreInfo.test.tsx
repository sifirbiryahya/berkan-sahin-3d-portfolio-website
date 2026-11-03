import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { MoreInfo } from "./MoreInfo";

const PARAGRAPH = "Ek metin.";

function setup(placeholder = true) {
  render(<MoreInfo buttonLabel="Daha Fazla" paragraphs={[PARAGRAPH]} placeholder={placeholder} />);
  return { button: screen.getByRole("button", { name: "Daha Fazla" }) };
}

describe("MoreInfo", () => {
  it("starts collapsed, with the text still in the DOM", () => {
    const { button } = setup();

    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText(PARAGRAPH)).not.toBeVisible();
    expect(button).toHaveAttribute("aria-controls", screen.getByText(PARAGRAPH).parentElement?.id);
  });

  it("opens and closes with the keyboard", async () => {
    const user = userEvent.setup();
    const { button } = setup();

    await user.tab();
    expect(button).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(PARAGRAPH)).toBeVisible();

    await user.keyboard(" ");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText(PARAGRAPH)).not.toBeVisible();
  });

  it("labels placeholder text", async () => {
    const user = userEvent.setup();
    const { button } = setup(true);

    await user.click(button);

    expect(screen.getByText("Yer tutucu")).toBeVisible();
  });

  it("shows no badge for real content", () => {
    setup(false);

    expect(screen.queryByText("Yer tutucu")).not.toBeInTheDocument();
  });
});
