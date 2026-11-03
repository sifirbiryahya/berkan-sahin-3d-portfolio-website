import type { ReactNode } from "react";

import { Button } from "@/components/ui/Button";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { IconButton } from "@/components/ui/IconButton";
import { ArrowRight, FileText, House, Mail, MessageCircle, Settings } from "@/components/ui/icons";
import { Tooltip } from "@/components/ui/Tooltip";
import { ROUTES } from "@/config/routes";

import { DsSection, DsSubheading } from "./DsSection";

/** Forced visual states for the static demo; live hover/focus work on every real control. */
const FORCED = {
  primaryHover: "bg-secondary-400! shadow-glow-secondary!",
  secondaryHover: "bg-secondary/10!",
  textHover: "text-secondary-300! underline!",
  focus: "outline-2 outline-offset-2 outline-ring",
} as const;

const ICON_BUTTONS = [
  { label: "Ana Sayfa", icon: House },
  { label: "CV", icon: FileText },
  { label: "Paylaşımlar", icon: MessageCircle },
  { label: "İletişim", icon: Mail },
  { label: "Ayarlar", icon: Settings },
] as const;

function StateCell({ name, children }: { name: string; children: ReactNode }) {
  return (
    <li className="flex flex-col items-start gap-2">
      <span className="text-xs text-foreground-muted">{name}</span>
      {children}
    </li>
  );
}

export function ButtonsSection() {
  const arrow = <ArrowRight className="size-4" aria-hidden />;

  return (
    <DsSection
      id="dugmeler"
      title="Düğmeler ve UI Elemanları"
      description="Hover ve odak halkası canlıdır: üzerine gelin ya da Tab ile gezin. 'Hover' ve 'Odak' sütunları aynı görünümü sabitler."
    >
      <div className="flex flex-col gap-3">
        <DsSubheading>Ana Buton</DsSubheading>
        <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
          <StateCell name="Normal">
            <Button trailingIcon={arrow}>Ana Buton</Button>
          </StateCell>
          <StateCell name="Hover">
            <Button className={FORCED.primaryHover} trailingIcon={arrow}>
              Ana Buton
            </Button>
          </StateCell>
          <StateCell name="Odak (focus-visible)">
            <Button className={FORCED.focus} trailingIcon={arrow}>
              Ana Buton
            </Button>
          </StateCell>
          <StateCell name="Devre dışı">
            <Button disabled trailingIcon={arrow}>
              Ana Buton
            </Button>
          </StateCell>
          <StateCell name="Yükleniyor">
            <Button loading>Gönderiliyor</Button>
          </StateCell>
          <StateCell name="İkonlu (öncül)">
            <Button leadingIcon={<Mail className="size-4" aria-hidden />}>Mesaj Gönder</Button>
          </StateCell>
        </ul>
      </div>

      <div className="flex flex-col gap-3">
        <DsSubheading>İkincil Buton</DsSubheading>
        <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
          <StateCell name="Normal">
            <Button variant="secondary">İkincil Buton</Button>
          </StateCell>
          <StateCell name="Hover">
            <Button variant="secondary" className={FORCED.secondaryHover}>
              İkincil Buton
            </Button>
          </StateCell>
          <StateCell name="Odak (focus-visible)">
            <Button variant="secondary" className={FORCED.focus}>
              İkincil Buton
            </Button>
          </StateCell>
          <StateCell name="Devre dışı">
            <Button variant="secondary" disabled>
              İkincil Buton
            </Button>
          </StateCell>
          <StateCell name="Yükleniyor">
            <Button variant="secondary" loading>
              Yükleniyor
            </Button>
          </StateCell>
        </ul>
      </div>

      <div className="flex flex-col gap-3">
        <DsSubheading>Metin Buton</DsSubheading>
        <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
          <StateCell name="Normal">
            <Button variant="text" trailingIcon={arrow}>
              Metin Buton
            </Button>
          </StateCell>
          <StateCell name="Hover">
            <Button variant="text" className={FORCED.textHover} trailingIcon={arrow}>
              Metin Buton
            </Button>
          </StateCell>
          <StateCell name="Odak (focus-visible)">
            <Button variant="text" className={FORCED.focus} trailingIcon={arrow}>
              Metin Buton
            </Button>
          </StateCell>
          <StateCell name="Devre dışı">
            <Button variant="text" disabled trailingIcon={arrow}>
              Metin Buton
            </Button>
          </StateCell>
        </ul>
      </div>

      <div className="flex flex-col gap-3">
        <DsSubheading>Boyutlar ve bağlantı olarak düğme</DsSubheading>
        <div className="flex flex-wrap items-center gap-4">
          <Button size="sm">Küçük</Button>
          <Button size="md">Orta</Button>
          <Button size="lg">Büyük</Button>
          <ButtonLink href={ROUTES.square} variant="secondary">
            Meydana Dön
          </ButtonLink>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <DsSubheading>İkon düğmeleri (üzerine gelin ya da odaklanın: ipucu çıkar)</DsSubheading>
        <ul className="flex flex-wrap items-center gap-4">
          {ICON_BUTTONS.map(({ label, icon }, index) => (
            <li key={label}>
              <Tooltip content={label} align={index === 0 ? "start" : "center"}>
                <IconButton label={label} icon={icon} />
              </Tooltip>
            </li>
          ))}
          <li>
            <IconButton label="Ayarlar (devre dışı)" icon={Settings} disabled />
          </li>
          <li>
            <IconButton label="Ayarlar paneli" icon={Settings} pressed />
          </li>
        </ul>
      </div>
    </DsSection>
  );
}
