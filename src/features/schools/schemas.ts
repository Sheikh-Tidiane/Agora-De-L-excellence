import { z } from "zod";
import { emailSchema } from "@/features/auth/schemas";
import { normalizePhone } from "@/lib/phone";

/**
 * Programme inter-écoles : demande « Mon établissement veut participer ». Même schéma dans le
 * formulaire et dans la Server Action ; sans dépendance serveur.
 */
export const schoolTypeLabels = {
  ECOLE: "École",
  COLLEGE: "Collège",
  LYCEE: "Lycée",
  AUTRE: "Autre établissement",
} as const;
export type SchoolTypeCode = keyof typeof schoolTypeLabels;
const schoolTypes = Object.keys(schoolTypeLabels) as [SchoolTypeCode, ...SchoolTypeCode[]];

export const schoolRequestStatusLabels = {
  NEW: "Nouvelle",
  CONTACTED: "Contactée",
  PARTNER: "Partenaire",
  DECLINED: "Sans suite",
} as const;
export type SchoolRequestStatus = keyof typeof schoolRequestStatusLabels;
export const schoolRequestStatuses = Object.keys(schoolRequestStatusLabels) as [
  SchoolRequestStatus,
  ...SchoolRequestStatus[],
];

const text = (missing: string, max: number) =>
  z
    .string({ error: missing })
    .trim()
    .min(2, missing)
    .max(max, `Pas plus de ${max} caractères.`)
    // Repris dans l'objet d'un e-mail : une seule ligne.
    .regex(/^[^\r\n]*$/, "Sur une seule ligne.");

const phoneMessage = "Indiquez un numéro valide, par exemple 77 123 45 67.";

export const schoolRequestSchema = z.object({
  schoolName: text("Indiquez le nom de l’établissement.", 120),
  schoolType: z.enum(schoolTypes, { error: "Choisissez le type d’établissement." }),
  city: text("Indiquez la ville ou la commune.", 80),
  contactName: text("Indiquez votre nom.", 80),
  contactRole: text("Indiquez votre fonction (directeur, professeur, surveillant…).", 80),
  phone: z
    .string({ error: phoneMessage })
    .trim()
    .max(30, phoneMessage)
    .refine((value) => normalizePhone(value) !== null, { message: phoneMessage })
    .transform((value) => normalizePhone(value)!),
  email: emailSchema,
  /** Facultatif : vide → null. */
  studentCount: z
    .union([z.string(), z.number()])
    .optional()
    .transform((value, ctx) => {
      if (value === "" || value === undefined) return null;
      const number = Number(value);
      if (!Number.isInteger(number) || number < 1 || number > 20000) {
        ctx.addIssue({ code: "custom", message: "Un nombre d’élèves entre 1 et 20 000, ou rien." });
        return z.NEVER;
      }
      return number;
    }),
  message: z
    .string()
    .trim()
    .max(2000, "Pas plus de 2 000 caractères.")
    .optional()
    .transform((value) => (value ? value : null)),
  /** Champ piège, invisible : un humain le laisse vide. */
  website: z.string().max(200).optional(),
});
export type SchoolRequestInput = z.input<typeof schoolRequestSchema>;
export type SchoolRequestData = z.output<typeof schoolRequestSchema>;

export const schoolRequestStatusSchema = z.object({
  id: z.string().min(1).max(40),
  status: z.enum(schoolRequestStatuses, { error: "Statut inconnu." }),
});
export const schoolRequestIdSchema = z.object({ id: z.string().min(1).max(40) });
