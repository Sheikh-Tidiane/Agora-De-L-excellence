import { describe, expect, it } from "vitest";
import {
  chessHalfPoints,
  computeChessRanking,
  formatChessPoints,
  type ChessMatch,
  type ChessResultCode,
} from "@/features/scrabble/chess-ranking";
import { winnersOf } from "@/features/scrabble/ranking";

/** Classement des échecs : points, puis Buchholz, puis victoires (docs/REGLES-METIER.md). */
let n = 0;
const m = (
  round: string,
  a: string,
  b: string | null,
  result: ChessResultCode | null,
): ChessMatch => ({
  id: `m${++n}`,
  roundId: round,
  participantAId: a,
  participantBId: b,
  chessResult: result,
});
const players = (...ids: string[]) => ids.map((id) => ({ id, withdrawn: false, sortKey: id }));
const row = (result: ReturnType<typeof computeChessRanking>, id: string) =>
  result.standings.find((s) => s.participantId === id)!;

describe("barème", () => {
  it("victoire 1, nulle ½, défaite 0 ; forfaits ; exemption 1", () => {
    expect(chessHalfPoints("A_WIN")).toEqual([2, 0]);
    expect(chessHalfPoints("B_WIN")).toEqual([0, 2]);
    expect(chessHalfPoints("DRAW")).toEqual([1, 1]);
    expect(chessHalfPoints("A_FORFEIT")).toEqual([0, 2]);
    expect(chessHalfPoints("B_FORFEIT")).toEqual([2, 0]);
    expect(chessHalfPoints("DOUBLE_FORFEIT")).toEqual([0, 0]);
    expect(chessHalfPoints("BYE")).toEqual([2, 0]);
  });

  it("affichage des demi-points", () => {
    expect([0, 1, 2, 3, 5, 6].map(formatChessPoints)).toEqual(["0", "½", "1", "1½", "2½", "3"]);
  });
});

describe("classement", () => {
  it("aux points d'abord", () => {
    const r = computeChessRanking({
      participants: players("A", "B", "C", "D"),
      matches: [m("r1", "A", "B", "A_WIN"), m("r1", "C", "D", "DRAW")],
    });
    expect(r.standings.map((s) => [s.participantId, s.rank, s.chess.halfPoints])).toEqual([
      ["A", 1, 2],
      ["C", 2, 1],
      ["D", 2, 1],
      ["B", 4, 0],
    ]);
    expect(row(r, "C").chess.buchholzHalf).toBe(1);
  });

  it("à égalité de points : Buchholz, puis victoires", () => {
    // Manche 1 : A bat B, C bat D, E fait nulle avec F.
    // Manche 2 : A perd contre C, B bat E, D bat F.
    // Points : A 1, B 1, C 2, D 1, E ½, F ½.
    const r = computeChessRanking({
      participants: players("A", "B", "C", "D", "E", "F"),
      matches: [
        m("r1", "A", "B", "A_WIN"),
        m("r1", "C", "D", "A_WIN"),
        m("r1", "E", "F", "DRAW"),
        m("r2", "A", "C", "B_WIN"),
        m("r2", "B", "E", "A_WIN"),
        m("r2", "D", "F", "A_WIN"),
      ],
    });
    // Buchholz : A = B(1) + C(2) = 3 ; B = A(1) + E(½) = 1½ ; D = C(2) + F(½) = 2½.
    expect(row(r, "A").chess.buchholzHalf).toBe(6);
    expect(row(r, "B").chess.buchholzHalf).toBe(3);
    expect(row(r, "D").chess.buchholzHalf).toBe(5);
    expect(r.standings.map((s) => s.participantId).slice(0, 4)).toEqual(["C", "A", "D", "B"]);
    expect(r.standings.slice(0, 4).map((s) => s.rank)).toEqual([1, 2, 3, 4]);
  });

  it("même points et même Buchholz : le nombre de victoires départage", () => {
    // A : victoire + défaite (1 pt) ; B : deux nulles (1 pt). Adversaires de même total.
    // X et Y (1 pt chacun) servent d'adversaires : Buchholz identique pour A et B.
    const r = computeChessRanking({
      participants: players("A", "B", "X", "Y"),
      matches: [
        m("r1", "A", "X", "A_WIN"),
        m("r1", "B", "Y", "DRAW"),
        m("r2", "A", "Y", "B_WIN"),
        m("r2", "B", "X", "DRAW"),
      ],
    });
    // A : 2 demi-points, Buchholz = X + Y ; B : 2 demi-points, Buchholz = Y + X.
    expect(row(r, "A").chess.halfPoints).toBe(row(r, "B").chess.halfPoints);
    expect(row(r, "A").chess.buchholzHalf).toBe(row(r, "B").chess.buchholzHalf);
    expect(row(r, "A").chess.wins).toBe(1);
    expect(row(r, "B").chess.wins).toBe(0);
    expect(row(r, "A").rank).toBeLessThan(row(r, "B").rank!);
  });

  it("égalité parfaite sur les trois critères : rang partagé (1, 1, 3)", () => {
    const r = computeChessRanking({
      participants: players("A", "B", "C", "D"),
      matches: [m("r1", "A", "C", "A_WIN"), m("r1", "B", "D", "A_WIN")],
    });
    expect(r.standings.map((s) => s.rank)).toEqual([1, 1, 3, 3]);
    // Deux premiers ex aequo : tous deux vainqueurs.
    expect(winnersOf(r, { teams: false }).sort()).toEqual(["A", "B"]);
  });

  it("exemption : 1 point, sans victoire ni Buchholz pour personne", () => {
    const r = computeChessRanking({
      participants: players("A", "B", "C"),
      matches: [m("r1", "A", "B", "DRAW"), m("r1", "C", null, "BYE")],
    });
    const c = row(r, "C");
    expect(c.chess).toMatchObject({ halfPoints: 2, byes: 1, wins: 0, buchholzHalf: 0, played: 1 });
    expect(c.rank).toBe(1);
    expect(row(r, "A").chess.buchholzHalf).toBe(1);
  });

  it("forfaits : le présent gagne ; double forfait, deux défaites ; jamais dans le Buchholz", () => {
    const r = computeChessRanking({
      participants: players("A", "B", "C", "D"),
      matches: [m("r1", "A", "B", "B_FORFEIT"), m("r1", "C", "D", "DOUBLE_FORFEIT")],
    });
    expect(row(r, "A").chess).toMatchObject({ halfPoints: 2, wins: 1, buchholzHalf: 0 });
    expect(row(r, "B").chess).toMatchObject({ halfPoints: 0, losses: 1, forfeits: 1 });
    expect(row(r, "C").chess).toMatchObject({ halfPoints: 0, losses: 1, forfeits: 1 });
    expect(row(r, "D").chess).toMatchObject({ halfPoints: 0, losses: 1, forfeits: 1 });
  });

  it("partie sans résultat ignorée ; joueur sans partie terminée non classé", () => {
    const r = computeChessRanking({
      participants: players("A", "B", "C", "D"),
      matches: [m("r1", "A", "B", "A_WIN"), m("r1", "C", "D", null)],
    });
    expect(row(r, "C").rank).toBeNull();
    expect(row(r, "D").rank).toBeNull();
    expect(r.standings.map((s) => s.participantId)).toEqual(["A", "B", "C", "D"]);
  });

  it("joueur retiré : classé après les autres, ses points comptent dans le Buchholz adverse", () => {
    const r = computeChessRanking({
      participants: [
        { id: "A", withdrawn: true, sortKey: "A" },
        { id: "B", withdrawn: false, sortKey: "B" },
        { id: "C", withdrawn: false, sortKey: "C" },
      ],
      matches: [m("r1", "A", "B", "A_WIN"), m("r2", "A", "C", "A_WIN"), m("r3", "B", "C", "DRAW")],
    });
    expect(r.standings.map((s) => s.participantId)).toEqual(["B", "C", "A"]);
    expect(row(r, "A")).toMatchObject({ withdrawn: true, rank: 3 });
    // B : adversaires A (2 pts = 4) et C (½ = 1).
    expect(row(r, "B").chess.buchholzHalf).toBe(5);
    expect(winnersOf(r, { teams: false }).sort()).toEqual(["B", "C"]);
  });
});
