import { afterAll, describe, expect, it, vi } from "vitest";
import { databaseReachable, realPrisma as db, uniq } from "@/test/real-db";

/**
 * Suppressions définitives depuis l'administration (base réelle) : seulement ce qui n'a jamais
 * compté pour personne. Article hors ligne, brouillon de rencontre jamais publié et sans
 * inscription, brouillon de tournoi sans joueur ni manche. Le reste s'archive. Chaque suppression
 * laisse une trace au journal.
 */
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("@/test/real-db")).realPrisma }));

const { deleteArticle } = await import("@/features/articles/service");
const { deleteDraftEvent } = await import("@/features/events/service");
const { deleteDraftTournament } = await import("@/features/scrabble/tournament-service");
const reachable = await databaseReachable();

describe.skipIf(!reachable)("suppression des brouillons (base réelle)", () => {
  const tag = uniq();
  const ids: string[] = [];
  let actorId = "";
  let n = 0;

  const actor = async () => {
    if (actorId) return actorId;
    const user = await db.user.create({
      data: {
        firstName: "Fatou",
        lastName: "Brouillons",
        name: "Fatou Brouillons",
        email: `brouillons-${tag}@e2e.agora.test`,
        status: "ACTIVE",
        isDemo: true,
      },
    });
    actorId = user.id;
    return actorId;
  };
  const logged = (action: string, entityId: string) =>
    db.auditLog.count({ where: { action, entityId, actorId } });

  afterAll(async () => {
    await db.auditLog.deleteMany({ where: { entityId: { in: ids } } });
    await db.eventRegistration.deleteMany({ where: { eventId: { in: ids } } });
    await db.tournamentParticipant.deleteMany({ where: { tournamentId: { in: ids } } });
    await db.tournament.deleteMany({ where: { id: { in: ids } } });
    await db.event.deleteMany({ where: { id: { in: ids } } });
    await db.article.deleteMany({ where: { id: { in: ids } } });
    if (actorId) await db.user.delete({ where: { id: actorId } });
    await db.$disconnect();
  });

  it("article : brouillon ou archivé supprimé ; en ligne refusé", async () => {
    const me = await actor();
    const make = async (status: "DRAFT" | "ARCHIVED" | "PUBLISHED") => {
      const article = await db.article.create({
        data: {
          slug: `vt-suppr-${tag}-${++n}`,
          title: `Article ${tag} ${n}`,
          excerpt: "Test",
          content: "Test",
          category: "Test",
          status,
          publishedAt: status === "DRAFT" ? null : new Date(),
          isDemo: true,
        },
      });
      ids.push(article.id);
      return article;
    };
    for (const status of ["DRAFT", "ARCHIVED"] as const) {
      const article = await make(status);
      await deleteArticle(article.id, me);
      expect(await db.article.findUnique({ where: { id: article.id } })).toBeNull();
      expect(await logged("article.deleted", article.id)).toBe(1);
    }
    const online = await make("PUBLISHED");
    await expect(deleteArticle(online.id, me)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await db.article.findUnique({ where: { id: online.id } })).not.toBeNull();
  });

  it("rencontre : brouillon jamais publié supprimé ; publiée, déjà publiée ou avec inscription refusée", async () => {
    const me = await actor();
    const make = async (data: { status?: "DRAFT" | "PUBLISHED"; publishedAt?: Date }) => {
      const event = await db.event.create({
        data: {
          slug: `vt-suppr-${tag}-${++n}`,
          title: `Rencontre ${tag} ${n}`,
          type: "RENDEZ_VOUS_LECTURE",
          activities: ["RENDEZ_VOUS_LECTURE"],
          description: "Test",
          startsAt: new Date(Date.now() + 7 * 86_400_000),
          status: data.status ?? "DRAFT",
          publishedAt: data.publishedAt,
          isDemo: true,
        },
      });
      ids.push(event.id);
      return event;
    };
    const draft = await make({});
    await deleteDraftEvent(draft.id, me);
    expect(await db.event.findUnique({ where: { id: draft.id } })).toBeNull();
    expect(await logged("event.deleted", draft.id)).toBe(1);

    const published = await make({ status: "PUBLISHED", publishedAt: new Date() });
    const unpublished = await make({ publishedAt: new Date() });
    const withGuest = await make({});
    await db.eventRegistration.create({
      data: {
        eventId: withGuest.id,
        guestName: "Invité",
        guestEmail: `suppr-${tag}@e2e.agora.test`,
        status: "CONFIRMED",
      },
    });
    for (const event of [published, unpublished, withGuest]) {
      await expect(deleteDraftEvent(event.id, me)).rejects.toMatchObject({ code: "CONFLICT" });
      expect(await db.event.findUnique({ where: { id: event.id } })).not.toBeNull();
    }
  });

  it("tournoi : brouillon vide supprimé ; avec un joueur, ou ouvert, refusé", async () => {
    const me = await actor();
    const make = async (status: "DRAFT" | "REGISTRATION_OPEN" = "DRAFT") => {
      const tournament = await db.tournament.create({
        data: {
          slug: `vt-suppr-${tag}-${++n}`,
          name: `Tournoi ${tag} ${n}`,
          status,
          startsAt: new Date(Date.now() + 7 * 86_400_000),
          isDemo: true,
        },
      });
      ids.push(tournament.id);
      return tournament;
    };
    const empty = await make();
    await deleteDraftTournament(empty.id, me);
    expect(await db.tournament.findUnique({ where: { id: empty.id } })).toBeNull();
    expect(await logged("scrabble.tournament_deleted", empty.id)).toBe(1);

    const withPlayer = await make();
    await db.tournamentParticipant.create({
      data: { tournamentId: withPlayer.id, externalName: `Joueur ${tag}` },
    });
    const open = await make("REGISTRATION_OPEN");
    for (const tournament of [withPlayer, open]) {
      await expect(deleteDraftTournament(tournament.id, me)).rejects.toMatchObject({
        code: "CONFLICT",
      });
    }
  });
});
