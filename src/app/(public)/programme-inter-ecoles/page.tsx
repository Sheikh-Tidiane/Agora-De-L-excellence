import type { Metadata } from "next";
import { PageIntro } from "@/components/layout/page-intro";
import { LetterTile } from "@/components/shared/letter-tile";
import { SchoolForm } from "@/features/schools/components/school-form";
import { schoolProgramSteps } from "@/features/schools/content";

export const metadata: Metadata = {
  title: "Programme inter-écoles",
  description:
    "L’Agora de l’Excellence va à la rencontre des écoles, collèges et lycées de Dakar : partenariats, équipes par établissement, activités préparatoires de lecture et de jeux de l’esprit, puis une grande finale inter-écoles de Génie en herbe.",
  alternates: { canonical: "/programme-inter-ecoles" },
};

/**
 * Programme inter-écoles (docs/CONTENUS-CLUB.md, § 8 ter) : la démarche, puis le formulaire
 * « Mon établissement veut participer ». Le format des équipes et de la compétition n'est pas
 * encore arrêté : rien n'en est annoncé ici.
 */
export default function SchoolProgramPage() {
  return (
    <>
      <PageIntro
        surtitre="Programme inter-écoles"
        letter="E"
        arc="a"
        title="L’Agora va à la rencontre des écoles."
      >
        Avant son lancement, le club part à la rencontre des écoles, collèges et lycées : des
        partenariats, une équipe par établissement, des activités préparatoires, et pour finir une
        grande finale inter-écoles de Génie en herbe.
      </PageIntro>

      <section
        aria-labelledby="demarche-titre"
        className="sur-indigo bg-indigo py-16 text-ivoire lg:py-28"
      >
        <div className="page lg:grid lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-4">
            <p className="surtitre">La démarche</p>
            <h2 id="demarche-titre" className="titre-1 mt-3">
              Quatre temps.
            </h2>
            <p className="mt-4 max-w-[22rem] text-ivoire/80">
              La lecture et les jeux de l’esprit pour cultiver l’excellence, d’un établissement à
              l’autre. Le format des équipes et des épreuves sera précisé avec les établissements
              partenaires.
            </p>
          </div>
          <ol className="mt-10 lg:col-span-7 lg:col-start-6 lg:mt-0">
            {schoolProgramSteps.map((step, index) => (
              <li
                key={step.title}
                className="flex gap-5 border-t border-ivoire/20 py-6 last:border-b lg:gap-7 lg:py-8"
              >
                <LetterTile
                  letter={String(index + 1)}
                  value={null}
                  tone={index === schoolProgramSteps.length - 1 ? "clair" : "ivoire"}
                  className="text-[44px] lg:text-[56px]"
                />
                <div>
                  <h3 className="font-serif text-[1.375rem] leading-snug lg:text-[1.75rem]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-ivoire/80">{step.text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div
        id="participer"
        className="page scroll-mt-28 py-12 lg:grid lg:grid-cols-12 lg:gap-8 lg:py-24"
      >
        <div className="lg:col-span-4">
          <p className="surtitre">Pour les établissements</p>
          <h2 className="titre-2 mt-3">Mon établissement veut participer</h2>
          <p className="mt-4 max-w-[24rem] text-gris">
            Chef d’établissement, professeur, surveillant ou responsable d’un club scolaire :
            laissez vos coordonnées, le club vous recontacte pour en parler.
          </p>
        </div>
        <div className="mt-8 lg:col-span-7 lg:col-start-6 lg:mt-0">
          <SchoolForm />
        </div>
      </div>
    </>
  );
}
