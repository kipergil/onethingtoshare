import { PageHeader } from "@/components/page-header";
import { PageNav } from "@/components/page-nav";
import { ProjectGrid } from "@/components/our-projects";
import { PROMO, promoContent } from "@shared/promo";

export default function OurProjectsPage() {
  const visible = promoContent(PROMO) !== null;
  return (
    <div className="container py-10 sm:py-14">
      <PageNav />
      <PageHeader
        eyebrow="Diğer projelerimiz"
        title={PROMO.title}
        description={<p>{PROMO.intro}</p>}
      />
      <div className="mt-10">
        {visible ? (
          <ProjectGrid where="projects_page" />
        ) : (
          <p className="text-muted-foreground">
            Şu an gösterilecek bir proje yok.
          </p>
        )}
      </div>
    </div>
  );
}
