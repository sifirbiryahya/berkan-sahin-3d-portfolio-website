import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ParchmentPanel } from "@/components/ui/ParchmentPanel";
import { Select } from "@/components/ui/Select";
import { Textarea } from "@/components/ui/Textarea";
import { CONTACT_SUBJECTS } from "@/config/contact";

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
            {CONTACT_SUBJECTS.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.label}
              </option>
            ))}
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

      <div className="mt-10">
        <DsSubheading>Parşömen (açık zemin, tone=&quot;parchment&quot;)</DsSubheading>
        <ParchmentPanel className="mt-4 grid max-w-xl gap-5">
          <Input
            label="Ad Soyad"
            tone="parchment"
            required
            placeholder="Adınız ve soyadınız"
            hint="Resmi adınızı yazmanız gerekmez."
          />
          <Input
            label="E-posta"
            tone="parchment"
            type="email"
            required
            defaultValue="ornek@mail"
            error="Geçerli bir e-posta adresi girin."
          />
          <Select label="Konu" tone="parchment" required defaultValue="">
            <option value="" disabled>
              Konu seçin
            </option>
            {CONTACT_SUBJECTS.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.label}
              </option>
            ))}
          </Select>
          <Textarea label="Mesajınız" tone="parchment" required placeholder="Mesajınızı yazın..." />
          <Button variant="ink">Gönder</Button>
        </ParchmentPanel>
      </div>
    </DsSection>
  );
}
