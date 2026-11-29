import { describe, expect, it, vi } from "vitest";
import { databaseReachable, inRollback, realPrisma, uniq } from "@/test/real-db";

vi.mock("@/lib/prisma", async () => ({ prisma: (await import("@/test/real-db")).realPrisma }));
vi.mock("@/lib/mail", () => ({ sendMail: vi.fn(async () => undefined) }));

const svc = await import("@/features/scrabble/service");
const { readPublicTournament, readPalmares, readCurrentRecords, readPublicTournaments } =
  await import("@/features/scrabble/public-read");

/**
 * Tournois d'échecs contre la vraie base (transaction annulée) : forme imposée, exemption,
 * résultats 1 / ½ / 0, classement Buchholz, validation (points et badge du jeu), classement
 * mensuel, palmarès et records séparés du Scrabble, contraintes CHECK.
 */
type Tx = Parameters<Parameters<typeof realPrisma.$transaction>[0]>[0];
const reachable = await databaseReachable();

async function person(tx: Tx, firstName: string) {
  const u = uniq();
  return tx.user.create({
    data: {
      name: `${firstName} ${u}`,
      firstName,
      lastName: `Echecs${u}`,
      email: `vitest-echecs-${u}@test.localhost`,
      status: "ACTIVE",
      memberNumber: `VE-${u}`,
      isDemo: true,
    },
  });
}

const base = {
  description: null,
  rules: null,
  isInterclub: false,
  countsForMonthly: true,
  location: null,
  reward: null,
  startsAt: new Date(),
  endsAt: null,
  eventId: null,
};

describe.skipIf(!reachable)("échecs (base réelle, transaction annulée)", () => {
  it("tournoi complet : exemption, résultats, Buchholz, validation, badge, mensuel, palmarès séparés", async () => {
    await inRollback(async (tx) => {
      const actor = await person(tx, "Resp");
      const [awa, ibou, codou] = [
        await person(tx, "Awa"),
        await person(tx, "Ibou"),
        await person(tx, "Codou"),
      ];
      // Forme imposée : même demandé en équipes et en duplicate, un tournoi d'échecs est
      // individuel, en parties à deux, classé aux points.
      const { id, slug } = await svc.createTournament(
        {
          ...base,
          name: `Échecs ${uniq()}`,
          game: "ECHECS",
          format: "TEAMS",
          gameMode: "DUPLICATE",
          rankingRule: "CUMULATIVE_SCORE",
        },
        actor.id,
        tx,
      );
      expect(await tx.tournament.findUniqueOrThrow({ where: { id } })).toMatchObject({
        game: "ECHECS",
        format: "INDIVIDUAL",
        gameMode: "CLASSIC",
        rankingRule: "ECHECS_POINTS",
      });
      await svc.setTournamentStatus(id, "IN_PROGRESS", actor.id, tx);
      const add = (userId: string) =>
        svc.addParticipant(
          { tournamentId: id, userId, externalName: null, externalClub: null, teamId: null },
          tx,
        );
      const [pa, pb, pc] = [await add(awa.id), await add(ibou.id), await add(codou.id)];

      // Manche 1 : Awa (Blancs) bat Ibou ; Codou exempt (1 point d'office).
      const r1 = await svc.createRound(id, tx);
      const m1 = await svc.createMatch(
        { roundId: r1.id, participantAId: pa.id, participantBId: pb.id, tableNumber: 1 },
        tx,
      );
      await svc.createMatch(
        { roundId: r1.id, participantAId: pc.id, participantBId: null, tableNumber: null },
        tx,
      );
      // Une seule exemption par manche.
      await expect(
        svc.createMatch(
          { roundId: r1.id, participantAId: pb.id, participantBId: null, tableNumber: null },
          tx,
        ),
      ).rejects.toMatchObject({ code: "CONFLICT" });
      // Au Scrabble seulement : la saisie de scores est refusée aux échecs.
      await expect(
        svc.saveScores(
          { roundId: r1.id, entries: [{ participantId: pa.id, points: 1, isForfeit: false }] },
          actor.id,
          tx,
        ),
      ).rejects.toMatchObject({ code: "CONFLICT" });
      await svc.saveChessResult({ matchId: m1.id, result: "A_WIN" }, actor.id, tx);
      // Une manche qui a des résultats ne se supprime pas (le classement changerait sans trace).
      await expect(svc.deleteRound(r1.id, tx)).rejects.toMatchObject({ code: "CONFLICT" });

      // Manche 2 : Codou et Awa font nulle ; Ibou exempt.
      const r2 = await svc.createRound(id, tx);
      const m2 = await svc.createMatch(
        { roundId: r2.id, participantAId: pc.id, participantBId: pa.id, tableNumber: 1 },
        tx,
      );
      await svc.createMatch(
        { roundId: r2.id, participantAId: pb.id, participantBId: null, tableNumber: null },
        tx,
      );
      // Validation refusée tant qu'un résultat manque.
      await expect(svc.validateResults(id, actor.id, tx)).rejects.toMatchObject({
        code: "CONFLICT",
      });
      await svc.saveChessResult({ matchId: m2.id, result: "DRAW" }, actor.id, tx);
      expect(await tx.match.findUniqueOrThrow({ where: { id: m2.id } })).toMatchObject({
        chessResult: "DRAW",
        status: "PLAYED",
      });

      // Points : Awa 1½, Codou 1½, Ibou 1. Buchholz : Awa = Ibou (1) + Codou (1½) = 2½ ;
      // Codou = Awa (1½) = 1½ (l'exemption ne compte pas). Awa devant Codou au Buchholz.
      const result = await svc.validateResults(id, actor.id, tx);
      expect(result.winners.map((w) => w.participantId)).toEqual([pa.id]);
      const ranks = await tx.tournamentParticipant.findMany({
        where: { tournamentId: id },
        select: { id: true, finalRank: true },
      });
      expect(Object.fromEntries(ranks.map((r) => [r.id, r.finalRank]))).toEqual({
        [pa.id]: 1,
        [pc.id]: 2,
        [pb.id]: 3,
      });
      // Mêmes points que le Scrabble ; badge du jeu : « Maître de l'échiquier », pas « des lettres ».
      const lines = await tx.pointTransaction.findMany({
        where: { sourceType: "TOURNAMENT", sourceId: id },
      });
      expect(lines.map((l) => [l.userId, l.points])).toEqual([[awa.id, 50]]);
      const badges = await tx.userBadge.findMany({
        where: { userId: awa.id },
        select: { badge: { select: { code: true } } },
      });
      expect(badges.map((b) => b.badge.code)).toContain("maitre_de_l_echiquier");
      expect(badges.map((b) => b.badge.code)).not.toContain("maitre_des_lettres");

      // Publication : fiche publique (points, Buchholz), palmarès et mensuel du seul jeu échecs.
      await svc.publishResults(id, actor.id, tx);
      const page = await readPublicTournament(slug, tx);
      expect(page?.game).toBe("ECHECS");
      expect(page?.results?.standings[0]).toMatchObject({
        rank: 1,
        chess: { halfPoints: 3, buchholzHalf: 5, wins: 1 },
      });
      expect((await readPalmares("ECHECS", tx)).map((e) => e.slug)).toContain(slug);
      expect((await readPalmares("SCRABBLE", tx)).map((e) => e.slug)).not.toContain(slug);
      expect((await readPublicTournaments("SCRABBLE", tx)).map((e) => e.slug)).not.toContain(slug);
      const now = new Date();
      const chessMonth = await svc.getMonthlyScrabbleRanking(
        { now, viewerId: null, game: "ECHECS" },
        tx,
      );
      expect(chessMonth.top.find((row) => row.userId === awa.id)?.points).toBe(3);
      const scrabbleMonth = await svc.getMonthlyScrabbleRanking(
        { now, viewerId: null, game: "SCRABBLE" },
        tx,
      );
      expect(scrabbleMonth.top.some((row) => row.userId === awa.id)).toBe(false);

      // Records : un record d'échecs n'apparaît pas côté Scrabble ; il ne peut pas citer un
      // tournoi d'un autre jeu.
      const category = `Plus longue série ${uniq()}`;
      await svc.createRecord(
        {
          game: "ECHECS",
          category,
          value: "5 victoires",
          userId: null,
          holderName: "Awa",
          tournamentId: id,
          achievedAt: null,
          position: 0,
        },
        actor.id,
        tx,
      );
      const record = (await readCurrentRecords("ECHECS", tx)).find((r) => r.category === category)!;
      expect(record).toBeTruthy();
      // Un record ne change pas de jeu, même battu.
      await expect(
        svc.replaceRecord(
          record.id,
          {
            game: "SCRABBLE",
            category,
            value: "6 victoires",
            userId: null,
            holderName: "Awa",
            tournamentId: null,
            achievedAt: null,
            position: 0,
          },
          actor.id,
          tx,
        ),
      ).rejects.toMatchObject({ code: "VALIDATION" });
      expect((await readCurrentRecords("SCRABBLE", tx)).map((r) => r.category)).not.toContain(
        category,
      );
      await expect(
        svc.createRecord(
          {
            game: "SCRABBLE",
            category: `Autre ${uniq()}`,
            value: "1",
            userId: null,
            holderName: "Awa",
            tournamentId: id,
            achievedAt: null,
            position: 0,
          },
          actor.id,
          tx,
        ),
      ).rejects.toMatchObject({ code: "VALIDATION" });
    });
  });

  it("contraintes en base : échecs en équipes, règle des échecs au Scrabble", async () => {
    // Une requête refusée annule la transaction : une transaction par cas.
    for (const [game, format] of [
      ["ECHECS", "TEAMS"],
      ["SCRABBLE", "INDIVIDUAL"],
    ] as const) {
      await inRollback(async (tx) => {
        const error = await tx
          .$executeRawUnsafe(
            `INSERT INTO "Tournament" ("id","slug","name","game","format","gameMode","rankingRule","startsAt","updatedAt")
           VALUES ($1, $2, 'X', $3::"Game", $4::"TournamentFormat", 'CLASSIC', 'ECHECS_POINTS', now(), now())`,
            uniq(),
            `vt-${uniq()}`,
            game,
            format,
          )
          .catch((e: unknown) => e);
        expect(String(error)).toMatch(/Tournament_chess_shape|23514/);
      });
    }
  });
});
