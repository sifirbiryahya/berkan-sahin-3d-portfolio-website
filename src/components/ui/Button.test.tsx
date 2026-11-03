import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { Button } from "./Button";
import { ButtonLink } from "./ButtonLink";

describe("Button", () => {
  it("is a non-submitting button by default", () => {
    render(<Button>Gönder</Button>);

    expect(screen.getByRole("button", { name: "Gönder" })).toHaveAttribute("type", "button");
  });

  it("calls onClick when enabled", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Gönder</Button>);

    await user.click(screen.getByRole("button", { name: "Gönder" }));

    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("does not call onClick when disabled", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Gönder
      </Button>,
    );

    await user.click(screen.getByRole("button", { name: "Gönder" }));

    expect(onClick).not.toHaveBeenCalled();
  });

  describe("loading", () => {
    it("announces busy state, blocks clicks and stays focusable", async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(
        <Button loading onClick={onClick}>
          Gönderiliyor
        </Button>,
      );
      const button = screen.getByRole("button", { name: /Gönderiliyor/ });

      expect(button).toHaveAttribute("aria-busy", "true");
      expect(button).toHaveAttribute("aria-disabled", "true");
      expect(button).toBeEnabled();
      await user.click(button);
      expect(onClick).not.toHaveBeenCalled();
      expect(button).toHaveFocus();
    });

    it("adds Turkish screen-reader text and replaces the leading icon with a spinner", () => {
      render(
        <Button loading leadingIcon={<span data-testid="lead" />}>
          Kaydet
        </Button>,
      );

      expect(screen.getByRole("button")).toHaveTextContent("Kaydet, yükleniyor");
      expect(screen.queryByTestId("lead")).not.toBeInTheDocument();
    });
  });

  it("renders leading and trailing icons around the label", () => {
    render(
      <Button leadingIcon={<i data-testid="lead" />} trailingIcon={<i data-testid="trail" />}>
        Ana Buton
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Ana Buton" });
    expect(button.firstElementChild).toBe(screen.getByTestId("lead"));
    expect(button.lastElementChild).toBe(screen.getByTestId("trail"));
  });

  it("applies the variant styles", () => {
    render(<Button variant="secondary">İkincil</Button>);

    expect(screen.getByRole("button", { name: "İkincil" })).toHaveClass("border-secondary");
  });
});

describe("ButtonLink", () => {
  it("renders an anchor with button styles", () => {
    render(<ButtonLink href="/cv">CV</ButtonLink>);

    const link = screen.getByRole("link", { name: "CV" });
    expect(link).toHaveAttribute("href", "/cv");
    expect(link).toHaveClass("bg-secondary");
  });
});
