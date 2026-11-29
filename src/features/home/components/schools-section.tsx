import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { LetterTile } from "@/components/shared/letter-tile";
import { buttonVariants } from "@/components/ui/button";
import { schoolProgramSteps } from "@/features/schools/content";
import { cn } from "@/lib/utils";

/**
 * Accueil : le programme inter-écoles, à la place du lancement (reporté). Les quatre temps de la
 * démarche, puis le lien vers la page et son formulaire « Mon établissement veut participer ».
 */
export function SchoolsSection() {
  return (
    <section aria-labelledby="inter-ecoles-titre" className="sur-indigo bg-indigo text-ivoire">
      <div className="page py-14 lg:grid lg:grid-cols-12 lg:gap-8 lg:py-28">
        <div className="lg:col-span-5">
          <p className="surtitre">Programme inter-écoles</p>
          <h2 id="inter-ecoles-titre" className="titre-1 mt-4">
            L’Agora va à la rencontre des écoles.
          </h2>
          <p className="chapo mt-5 text-ivoire/80">
            Écoles, collèges et lycées : des équipes par établissement, des activités préparatoires,
            puis une grande finale inter-écoles de Génie en herbe, qui lancera officiellement le
            club.
          </p>
          <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
            <Link
              href="/programme-inter-ecoles"
              className={cn(buttonVariants({ variant: "clair", size: "lg" }), "max-sm:w-full")}
            >
              Découvrir le programme
              <ArrowRight aria-hidden="true" />
            </Link>
            <Link
              href="/programme-inter-ecoles#participer"
              className="lien inline-flex min-h-11 items-center text-terracotta-clair max-sm:justify-center"
            >
              Mon établissement veut participer
            </Link>
          </div>
        </div>
        <ol className="mt-10 border-b border-ivoire/20 lg:col-span-6 lg:col-start-7 lg:mt-0">
          {schoolProgramSteps.map((step, index) => (
            <li key={step.title} className="flex items-center gap-4 border-t border-ivoire/20 py-4">
              <LetterTile
                letter={String(index + 1)}
                value={null}
                tone={index === schoolProgramSteps.length - 1 ? "clair" : "ivoire"}
                className="text-[32px] lg:text-[40px]"
              />
              <span className="font-serif text-[1.125rem] leading-snug lg:text-[1.375rem]">
                {step.title}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
