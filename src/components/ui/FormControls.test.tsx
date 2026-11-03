import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { Input } from "./Input";
import { Select } from "./Select";
import { Textarea } from "./Textarea";

describe("Input", () => {
  it("is reachable by its label", () => {
    render(<Input label="Ad Soyad" />);

    expect(screen.getByLabelText("Ad Soyad")).toBeInTheDocument();
  });

  it("marks required fields natively and shows a decorative star", () => {
    render(<Input label="E-posta" required />);

    const input = screen.getByLabelText(/E-posta/);
    expect(input).toBeRequired();
    expect(screen.getByText("*")).toHaveAttribute("aria-hidden", "true");
  });

  it("links the hint through aria-describedby", () => {
    render(<Input label="Ad" hint="Resmi adınız gerekmez." />);

    const input = screen.getByLabelText("Ad");
    expect(input).toHaveAccessibleDescription("Resmi adınız gerekmez.");
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("shows an error as invalid state plus announced text", () => {
    render(
      <Input label="E-posta" hint="Örnek: ornek@mail.com" error="Geçerli bir e-posta yazın." />,
    );

    const input = screen.getByLabelText("E-posta");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Örnek: ornek@mail.com Geçerli bir e-posta yazın.");
    expect(screen.getByRole("alert")).toHaveTextContent("Geçerli bir e-posta yazın.");
  });

  it("accepts typing and forwards native props", async () => {
    const user = userEvent.setup();
    render(<Input label="Ad" placeholder="Adınız" disabled={false} />);

    await user.type(screen.getByLabelText("Ad"), "Şahin");

    expect(screen.getByLabelText("Ad")).toHaveValue("Şahin");
    expect(screen.getByPlaceholderText("Adınız")).toBeInTheDocument();
  });

  it("can be disabled", () => {
    render(<Input label="Ad" disabled />);

    expect(screen.getByLabelText("Ad")).toBeDisabled();
  });

  it("gives every instance its own id", () => {
    render(
      <>
        <Input label="Birinci" />
        <Input label="İkinci" />
      </>,
    );

    expect(screen.getByLabelText("Birinci").id).not.toBe(screen.getByLabelText("İkinci").id);
  });
});

describe("Select", () => {
  it("renders a native combobox with options and reports errors", async () => {
    const user = userEvent.setup();
    render(
      <Select label="Konu" error="Bir konu seçin." defaultValue="">
        <option value="" disabled>
          Konu seçin
        </option>
        <option value="genel">Genel</option>
      </Select>,
    );
    const select = screen.getByRole("combobox", { name: "Konu" });

    expect(select).toHaveAttribute("aria-invalid", "true");
    expect(select).toHaveAccessibleDescription("Bir konu seçin.");
    await user.selectOptions(select, "genel");
    expect(select).toHaveValue("genel");
  });
});

describe("Textarea", () => {
  it("is labelled, invalid-aware and resizable text entry", async () => {
    const user = userEvent.setup();
    render(<Textarea label="Mesajınız" error="Çok kısa." />);
    const textarea = screen.getByRole("textbox", { name: "Mesajınız" });

    expect(textarea).toHaveAttribute("aria-invalid", "true");
    await user.type(textarea, "Merhaba");
    expect(textarea).toHaveValue("Merhaba");
  });
});
