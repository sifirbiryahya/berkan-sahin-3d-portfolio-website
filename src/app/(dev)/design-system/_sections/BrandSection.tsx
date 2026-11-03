import { BrandLockup } from "@/components/brand/BrandLockup";
import { CompassLogo } from "@/components/brand/CompassLogo";

import { DsSection, DsSubheading } from "./DsSection";

export function BrandSection() {
  return (
    <DsSection
      id="marka"
      title="Pusula Logosu ve Lockup"
      description="Logo tek renkli SVG'dir ve rengini üst öğenin metin renginden alır (currentColor)."
    >
      <div className="flex flex-col gap-3">
        <DsSubheading>Lockup</DsSubheading>
        <div className="flex flex-wrap items-center gap-10">
          <BrandLockup />
          <BrandLockup showTagline={false} />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <DsSubheading>CompassLogo: renk ve boyut (currentColor)</DsSubheading>
        <div className="flex flex-wrap items-end gap-8">
          <CompassLogo className="size-8 text-secondary" title="Pusula, 32 piksel" />
          <CompassLogo className="size-16 text-secondary" title="Pusula, 64 piksel" />
          <CompassLogo className="size-24 text-foreground" title="Pusula, açık renk" />
          <CompassLogo className="size-24 text-link" title="Pusula, mavi ton" />
          <span className="rounded-lg bg-secondary p-4 text-on-secondary">
            <CompassLogo className="size-16" title="Pusula, amber zeminde koyu" />
          </span>
        </div>
      </div>
    </DsSection>
  );
}
