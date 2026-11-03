import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";

import { DsSection, DsSubheading } from "./DsSection";

export function FormsSection() {
  return (
    <DsSection
      id="form"
      title="Form Alanları"
      description="Her alanın görünür bir etiketi var; hata durumu yalnızca renkle değil, simge ve metinle de belirtilir (aria-invalid + aria-describedby)."
    >
      <div className="grid gap-10 md:grid-cols-2">
        <div className="flex flex-col gap-5">
          <DsSubheading>Normal</DsSubheading>
          <Input
            label="Ad Soyad"
            required
            placeholder="Adınız ve soyadınız"
            autoComplete="name"
            hint="Resmi adınızı yazmanız gerekmez."
          />
          <Input
            label="E-posta"
            type="email"
            required
            placeholder="ornek@mail.com"
            autoComplete="email"
          />
          <Select label="Konu" required defaultValue="">
            <option value="" disabled>
              Konu seçin
            </option>
            <option value="genel">Genel</option>
            <option value="is">İş teklifi</option>
            <option value="isbirligi">İşbirliği</option>
            <option value="diger">Diğer</option>
          </Select>
          <Textarea label="Mesajınız" required placeholder="Mesajınızı yazın..." />
        </div>

        <div className="flex flex-col gap-5">
          <DsSubheading>Hata</DsSubheading>
          <Input
            label="Ad Soyad"
            required
            defaultValue=""
            error="Lütfen adınızı ve soyadınızı yazın."
          />
          <Input
            label="E-posta"
            type="email"
            required
            defaultValue="ornek@mail"
            error="Geçerli bir e-posta adresi yazın, örneğin ornek@mail.com."
          />
          <Select label="Konu" required defaultValue="" error="Bir konu seçin.">
            <option value="" disabled>
              Konu seçin
            </option>
            <option value="genel">Genel</option>
          </Select>
          <Textarea
            label="Mesajınız"
            required
            defaultValue="Merhaba"
            error="Mesajınız en az 20 karakter olmalı."
          />
          <DsSubheading>Devre dışı</DsSubheading>
          <Input label="Ad Soyad" disabled defaultValue="Berkan Şahin" />
        </div>
      </div>
    </DsSection>
  );
}
