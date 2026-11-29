import "server-only";
import { audit } from "@/lib/audit";
import { addMonths } from "@/lib/dates";
import { AppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { sendMail } from "@/lib/mail";
import { schoolRequestEmail } from "@/lib/mail/club-templates";
import { prisma, type Db } from "@/lib/prisma";
import type { SchoolRequestData, SchoolRequestStatus } from "@/features/schools/schemas";

/**
 * Programme inter-écoles : demandes des établissements. Même principe que la messagerie de
 * contact (src/features/contact/service.ts) : enregistrée quoi qu'il arrive à l'e-mail au club,
 * suivie dans l'administration (nouvelle, contactée, partenaire, sans suite), chaque changement
 * tracé au journal. Une demande « sans suite » est supprimée 12 mois après ce statut.
 */
export async function recordSchoolRequest(
  input: Omit<SchoolRequestData, "website">,
  recipient: string | null,
  db: Db = prisma,
): Promise<{ id: string; emailSent: boolean }> {
  const saved = await db.schoolRequest.create({
    data: {
      schoolName: input.schoolName,
      schoolType: input.schoolType,
      city: input.city,
      contactName: input.contactName,
      contactRole: input.contactRole,
      phone: input.phone,
      email: input.email,
      studentCount: input.studentCount,
      message: input.message,
    },
    select: { id: true },
  });
  if (!recipient) {
    logger.warn("Demande d’établissement enregistrée sans adresse du club pour le prévenir", {
      requestId: saved.id,
    });
    return { id: saved.id, emailSent: false };
  }
  try {
    await sendMail(schoolRequestEmail({ to: recipient, ...input }));
  } catch (error) {
    logger.error("Demande d’établissement enregistrée, mais e-mail au club non envoyé", error, {
      requestId: saved.id,
    });
    return { id: saved.id, emailSent: false };
  }
  await db.schoolRequest.update({ where: { id: saved.id }, data: { emailSent: true } });
  return { id: saved.id, emailSent: true };
}

/** Change le statut d'une demande ; chaque changement est tracé (jamais le contenu). */
export async function setSchoolRequestStatus(
  id: string,
  status: SchoolRequestStatus,
  actorId: string,
  db: Db = prisma,
  now = new Date(),
): Promise<void> {
  const current = await db.schoolRequest.findUnique({ where: { id }, select: { status: true } });
  if (!current) throw new AppError("NOT_FOUND", "Cette demande n’existe plus.");
  if (current.status === status) return;
  await db.schoolRequest.update({
    where: { id },
    data: { status, statusChangedAt: now, statusChangedById: actorId },
  });
  await audit(
    {
      actorId,
      action: "school_request.status_changed",
      entityType: "SchoolRequest",
      entityId: id,
      metadata: { from: current.status, to: status },
    },
    db,
  );
}

/** Suppression définitive (indésirable, doublon, demande d'effacement) : le journal garde le geste. */
export async function deleteSchoolRequest(id: string, actorId: string, db: Db = prisma) {
  const current = await db.schoolRequest.findUnique({ where: { id }, select: { status: true } });
  if (!current) throw new AppError("NOT_FOUND", "Cette demande n’existe plus.");
  await db.schoolRequest.delete({ where: { id } });
  await audit(
    {
      actorId,
      action: "school_request.deleted",
      entityType: "SchoolRequest",
      entityId: id,
      metadata: { status: current.status },
    },
    db,
  );
}

/** Demandes « sans suite » depuis plus de `months` mois : supprimées (données personnelles). */
export async function purgeDeclinedSchoolRequests(
  months: number,
  now = new Date(),
  db: Db = prisma,
): Promise<number> {
  const { count } = await db.schoolRequest.deleteMany({
    where: { status: "DECLINED", statusChangedAt: { lt: addMonths(now, -months) } },
  });
  return count;
}

export function countNewSchoolRequests(db: Db = prisma): Promise<number> {
  return db.schoolRequest.count({ where: { status: "NEW" } });
}
