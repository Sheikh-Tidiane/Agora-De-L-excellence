import "dotenv/config";
import { prisma } from "@/lib/prisma";

/**
 * Lancement reporté (décision du comité, 29/11/2026) : date et lieu à fixer. Le club va d'abord à
 * la rencontre des écoles, collèges et lycées ; le lancement deviendra un événement inter-écoles.
 * La migration `20261204100000_lancement_reporte` remet l'événement en brouillon
 * au déploiement ; ce script permet de vérifier l'état d'une base, et de le corriger au besoin.
 *
 *   pnpm exec tsx scripts/lancement-reporte.ts             → affiche l'état actuel, ne modifie rien
 *   pnpm exec tsx scripts/lancement-reporte.ts --appliquer  → repasse le lancement en brouillon
 *
 * Rien n'est supprimé : titre, présentation et déroulé restent, pour la future date.
 */
const SLUG = "lancement-de-l-agora";
const cible = { status: "DRAFT" as const, isTentative: true, location: null };

async function main() {
  const appliquer = process.argv.includes("--appliquer");
  const event = await prisma.event.findUnique({ where: { slug: SLUG } });
  if (!event) return console.log(`Aucun événement « ${SLUG} » : rien à faire.`);
  console.log("Actuel :", {
    status: event.status,
    isTentative: event.isTentative,
    location: event.location,
  });
  const aJour =
    event.status === cible.status &&
    event.isTentative === cible.isTentative &&
    event.location === cible.location;
  if (aJour) return console.log("Déjà en brouillon, date provisoire, lieu à confirmer.");
  if (!appliquer) return console.log("Relancer avec --appliquer pour le repasser en brouillon.");
  await prisma.event.update({ where: { slug: SLUG }, data: cible });
  console.log("Lancement repassé en brouillon : date et lieu à fixer.");
}

main().finally(() => prisma.$disconnect());
