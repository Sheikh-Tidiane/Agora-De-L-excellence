/**
 * Identité du club. Seul endroit du code où le nom est écrit.
 * À partir de la phase 2, ces valeurs servent de défaut à la table `Setting`.
 */
export const site = {
  name: "L’Agora de l’Excellence",
  shortName: "L’Agora",
  /** Formule de présentation, sans la ville (titres : « … à Dakar »). */
  baseline: "Le club de la lecture et des jeux de l’esprit",
  /** Formule complète, avec la ville : pied de page, en-têtes, e-mails. */
  tagline: "Le club de la lecture et des jeux de l’esprit, à Dakar",
  slogan: "Le savoir comme flamme, l’excellence comme ambition",
  city: "Dakar",
  since: 2026,
  description:
    "Le club de la lecture et des jeux de l’esprit, à Dakar : rendez-vous lecture, tournois de Scrabble et d’échecs, éloquence, débats d’idées, quiz et ciné.",
  locale: "fr_SN",
  themeColor: "#1F2A55",
  backgroundColor: "#F7F4ED",
} as const;

export type Site = typeof site;
