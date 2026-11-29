import { afterEach, describe, expect, it, vi } from "vitest";
import { setMailService, type MailMessage } from "@/lib/mail";
import { databaseReachable, inRollback, realPrisma, uniq } from "@/test/real-db";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("@/test/real-db")).realPrisma }));

const {
  countNewSchoolRequests,
  deleteSchoolRequest,
  purgeDeclinedSchoolRequests,
  recordSchoolRequest,
  setSchoolRequestStatus,
} = await import("@/features/schools/service");

/**
 * Programme inter-écoles (base réelle, transaction annulée) : demande enregistrée même si l'e-mail
 * au club échoue, statuts tracés sans contenu, suppression, purge des demandes sans suite.
 */
type Tx = Parameters<Parameters<typeof realPrisma.$transaction>[0]>[0];
const reachable = await databaseReachable();

const sent: MailMessage[] = [];
afterEach(() => {
  setMailService(undefined);
  sent.length = 0;
});

const sample = () => ({
  schoolName: `Collège ${uniq()}`,
  schoolType: "COLLEGE" as const,
  city: "Thiaroye",
  contactName: "Fatou Ndiaye",
  contactRole: "Principale",
  phone: "+221771234567",
  email: `vitest-ecole-${uniq()}@test.localhost`,
  studentCount: 60,
  message: "Nous avons déjà un club de lecture.",
});

async function responsable(tx: Tx) {
  const u = uniq();
  return tx.user.create({
    data: {
      name: `Responsable ${u}`,
      firstName: "Responsable",
      lastName: u,
      email: `vitest-ecole-resp-${u}@test.localhost`,
      status: "ACTIVE",
      isDemo: true,
    },
  });
}

describe.skipIf(!reachable)("programme inter-écoles (base réelle, transaction annulée)", () => {
  it("enregistre la demande, prévient le club (réponse au contact) ; garde la demande si l'e-mail échoue", async () => {
    setMailService({ send: async (message) => void sent.push(message) });
    await inRollback(async (tx) => {
      const input = sample();
      const before = await countNewSchoolRequests(tx);
      const { id, emailSent } = await recordSchoolRequest(input, "club@test.localhost", tx);
      expect(emailSent).toBe(true);
      expect(await tx.schoolRequest.findUniqueOrThrow({ where: { id } })).toMatchObject({
        ...input,
        status: "NEW",
        emailSent: true,
      });
      expect(await countNewSchoolRequests(tx)).toBe(before + 1);
      expect(sent[0]).toMatchObject({ to: "club@test.localhost", replyTo: input.email });
      expect(sent[0]!.subject).toContain(input.schoolName);
      expect(sent[0]!.text).toContain("environ 60");

      setMailService({
        send: async () => {
          throw new Error("SMTP injoignable");
        },
      });
      const failed = await recordSchoolRequest(sample(), "club@test.localhost", tx);
      expect(failed.emailSent).toBe(false);
      expect(await tx.schoolRequest.count({ where: { id: failed.id } })).toBe(1);
      const noRecipient = await recordSchoolRequest(sample(), null, tx);
      expect(noRecipient.emailSent).toBe(false);
    });
  });

  it("statuts : contactée, partenaire, sans suite ; chaque changement tracé sans contenu", async () => {
    await inRollback(async (tx) => {
      const actor = await responsable(tx);
      const input = sample();
      const { id } = await recordSchoolRequest(input, null, tx);
      for (const status of ["CONTACTED", "PARTNER", "DECLINED"] as const) {
        await setSchoolRequestStatus(id, status, actor.id, tx);
      }
      // Même statut : rien de plus.
      await setSchoolRequestStatus(id, "DECLINED", actor.id, tx);
      const saved = await tx.schoolRequest.findUniqueOrThrow({ where: { id } });
      expect(saved).toMatchObject({ status: "DECLINED", statusChangedById: actor.id });
      const entries = await tx.auditLog.findMany({
        where: { action: "school_request.status_changed", entityId: id },
        orderBy: { createdAt: "asc" },
      });
      expect(entries.map((e) => e.metadata)).toEqual([
        { from: "NEW", to: "CONTACTED" },
        { from: "CONTACTED", to: "PARTNER" },
        { from: "PARTNER", to: "DECLINED" },
      ]);
      expect(JSON.stringify(entries)).not.toContain(input.email);
      await expect(
        setSchoolRequestStatus("inexistante", "PARTNER", actor.id, tx),
      ).rejects.toMatchObject({ code: "NOT_FOUND" });

      await deleteSchoolRequest(id, actor.id, tx);
      expect(await tx.schoolRequest.findUnique({ where: { id } })).toBeNull();
      expect(
        await tx.auditLog.count({ where: { action: "school_request.deleted", entityId: id } }),
      ).toBe(1);
    });
  });

  it("purge : seules les demandes sans suite depuis plus de 12 mois sont supprimées", async () => {
    await inRollback(async (tx) => {
      const now = new Date("2031-06-01T10:00:00Z");
      const make = async (status: "DECLINED" | "PARTNER", monthsAgo: number) => {
        const { id } = await recordSchoolRequest(sample(), null, tx);
        const at = new Date(now);
        at.setUTCMonth(at.getUTCMonth() - monthsAgo);
        await tx.schoolRequest.update({ where: { id }, data: { status, statusChangedAt: at } });
        return id;
      };
      const old = await make("DECLINED", 13);
      const recent = await make("DECLINED", 6);
      const partner = await make("PARTNER", 24);
      expect(await purgeDeclinedSchoolRequests(12, now, tx)).toBeGreaterThanOrEqual(1);
      expect(await tx.schoolRequest.findUnique({ where: { id: old } })).toBeNull();
      expect(await tx.schoolRequest.findUnique({ where: { id: recent } })).not.toBeNull();
      expect(await tx.schoolRequest.findUnique({ where: { id: partner } })).not.toBeNull();
    });
  });
});
