"use server";

import { rules } from "@/config/rules";
import {
  schoolRequestIdSchema,
  schoolRequestSchema,
  schoolRequestStatusSchema,
  type SchoolRequestInput,
} from "@/features/schools/schemas";
import {
  deleteSchoolRequest,
  purgeDeclinedSchoolRequests,
  recordSchoolRequest,
  setSchoolRequestStatus,
} from "@/features/schools/service";
import { contactRecipient, loadClubSettings } from "@/features/settings/club";
import { parseInput, runAction, type ActionResult } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { requirePermission } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { enforceRateLimit } from "@/lib/rate-limit";
import { clientAddress } from "@/lib/request";

/**
 * Programme inter-écoles. Le formulaire « Mon établissement veut participer » est public par
 * nature, limité en débit comme le contact ; la demande est enregistrée, puis part par e-mail au
 * club. Le suivi (statut, suppression) exige `contact.manage`, comme la messagerie.
 */
export async function sendSchoolRequestAction(input: SchoolRequestInput): Promise<ActionResult> {
  return runAction("schools.send", async () => {
    const data = parseInput(schoolRequestSchema, input);
    await enforceRateLimit("schools.ip", await clientAddress());
    // Champ piège rempli : un robot. On répond comme si tout allait bien, sans rien enregistrer.
    if (data.website) return undefined;
    const recipient = await loadClubSettings()
      .then(contactRecipient)
      .catch((error: unknown) => {
        logger.error("Adresse de contact du club illisible", error);
        return null;
      });
    const { website: _website, ...request } = data;
    await recordSchoolRequest(request, recipient || null);
    return undefined;
  });
}

export async function setSchoolRequestStatusAction(input: {
  id: string;
  status: string;
}): Promise<ActionResult> {
  return runAction("schools.status", async () => {
    const actor = await requirePermission("contact.manage");
    const { id, status } = parseInput(schoolRequestStatusSchema, input);
    await prisma.$transaction((tx) => setSchoolRequestStatus(id, status, actor.id, tx));
    // Ménage opportuniste des demandes sans suite trop anciennes (comme les messages traités).
    void purgeDeclinedSchoolRequests(rules["schools.declinedRetentionMonths"]).catch(
      () => undefined,
    );
    return undefined;
  });
}

export async function deleteSchoolRequestAction(input: { id: string }): Promise<ActionResult> {
  return runAction("schools.delete", async () => {
    const actor = await requirePermission("contact.manage");
    const { id } = parseInput(schoolRequestIdSchema, input);
    await prisma.$transaction((tx) => deleteSchoolRequest(id, actor.id, tx));
    return undefined;
  });
}
