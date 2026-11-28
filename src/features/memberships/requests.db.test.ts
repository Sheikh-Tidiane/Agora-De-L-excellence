import { afterAll, describe, expect, it, vi } from "vitest";
import { databaseReachable, realPrisma as db, uniq } from "@/test/real-db";

/**
 * Suppression d'une demande d'adhésion (base réelle) : en attente ou refusée, effacée avec une
 * trace au journal sans nom ni adresse ; jamais une demande acceptée.
 */
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("@/test/real-db")).realPrisma }));

const { deleteMembershipRequest } = await import("@/features/memberships/service");
const reachable = await databaseReachable();

describe.skipIf(!reachable)("suppression d'une demande d'adhésion (base réelle)", () => {
  const tag = uniq();
  const created: string[] = [];
  let actorId = "";

  const request = async (status: "PENDING" | "REJECTED" | "APPROVED") => {
    const row = await db.membershipRequest.create({
      data: {
        firstName: "Awa",
        lastName: `Demande${tag}`,
        email: `demande-${status.toLowerCase()}-${tag}@e2e.agora.test`,
        ageRange: "FROM_18_TO_25",
        occupation: "STUDENT",
        interests: [],
        consentAt: new Date(),
        status,
        isDemo: true,
      },
    });
    created.push(row.id);
    return row;
  };

  afterAll(async () => {
    await db.auditLog.deleteMany({ where: { entityId: { in: created } } });
    await db.membershipRequest.deleteMany({ where: { id: { in: created } } });
    if (actorId) await db.user.delete({ where: { id: actorId } });
    await db.$disconnect();
  });

  it("en attente ou refusée : supprimée, journal sans donnée personnelle ; acceptée : refusée", async () => {
    const actor = await db.user.create({
      data: {
        firstName: "Fatou",
        lastName: "Responsable",
        name: "Fatou Responsable",
        email: `demande-resp-${tag}@e2e.agora.test`,
        status: "ACTIVE",
        isDemo: true,
      },
    });
    actorId = actor.id;

    for (const status of ["PENDING", "REJECTED"] as const) {
      const row = await request(status);
      await deleteMembershipRequest(row.id, actor.id);
      expect(await db.membershipRequest.findUnique({ where: { id: row.id } })).toBeNull();
      const entry = await db.auditLog.findFirstOrThrow({
        where: { action: "membership.request_deleted", entityId: row.id },
      });
      expect(entry.metadata).toEqual({ status });
      expect(JSON.stringify(entry)).not.toContain(row.email);
    }

    const approved = await request("APPROVED");
    await expect(deleteMembershipRequest(approved.id, actor.id)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await db.membershipRequest.findUnique({ where: { id: approved.id } })).not.toBeNull();
    await expect(deleteMembershipRequest("inexistante", actor.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});
