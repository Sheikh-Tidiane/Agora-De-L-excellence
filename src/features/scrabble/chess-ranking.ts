import type { RankingResult, Standing } from "@/features/scrabble/ranking";

/**
 * Classement d'un tournoi d'échecs : calcul PUR, sans base ni React (`chess-ranking.test.ts`).
 * Règles (docs/REGLES-METIER.md, « Tournois de l'esprit », et docs/DECISIONS.md) :
 * - victoire 1, nulle ½, défaite 0 ; forfait : 0 pour l'absent, 1 pour le présent ; double
 *   forfait : 0 et 0 ; exemption (joueur sans adversaire) : 1 ;
 * - ordre : points, puis Buchholz, puis nombre de victoires ; égalité parfaite sur les trois :
 *   même rang partagé (1, 1, 3) ;
 * - Buchholz : somme des points finaux des adversaires rencontrés sur l'échiquier (une
 *   exemption ou un forfait n'apporte rien : simplification de la règle FIDE) ;
 * - victoires : gagnées sur l'échiquier ou par forfait de l'adversaire (pas l'exemption) ;
 * - une partie sans résultat est en attente et ne compte pas ;
 * - un joueur retiré garde ses parties (ses points comptent dans le Buchholz de ses
 *   adversaires) et est classé après tous les autres ; sans partie terminée : non classé.
 * Les points sont tenus en demi-points entiers (×2) : jamais d'arrondi flottant.
 */
export type ChessResultCode =
  "A_WIN" | "DRAW" | "B_WIN" | "A_FORFEIT" | "B_FORFEIT" | "DOUBLE_FORFEIT" | "BYE";

export type ChessMatch = {
  id: string;
  roundId: string;
  participantAId: string;
  /** `null` : exemption (le joueur A n'a pas d'adversaire dans cette manche). */
  participantBId: string | null;
  /** `null` : partie pas encore jouée. */
  chessResult: ChessResultCode | null;
};

export type ChessParticipant = {
  id: string;
  withdrawn: boolean;
  sortKey?: string;
};

export type ChessStats = {
  played: number;
  /** Points ×2 (une nulle = 1). */
  halfPoints: number;
  /** Buchholz ×2. */
  buchholzHalf: number;
  wins: number;
  draws: number;
  losses: number;
  forfeits: number;
  byes: number;
};

export type ChessStanding = Standing & { chess: ChessStats };

/** Demi-points marqués par A et par B pour un résultat. */
export function chessHalfPoints(result: ChessResultCode): [number, number] {
  switch (result) {
    case "A_WIN":
    case "B_FORFEIT":
    case "BYE":
      return [2, 0];
    case "B_WIN":
    case "A_FORFEIT":
      return [0, 2];
    case "DRAW":
      return [1, 1];
    case "DOUBLE_FORFEIT":
      return [0, 0];
  }
}

/** « 2½ », « ½ », « 3 » : affichage des demi-points. */
export function formatChessPoints(halfPoints: number): string {
  const whole = Math.floor(halfPoints / 2);
  const half = halfPoints % 2 === 1;
  if (!half) return String(whole);
  return whole === 0 ? "½" : `${whole}½`;
}

/** Résultat joué sur l'échiquier (et non par forfait ou exemption) : compte pour le Buchholz. */
const overTheBoard = (result: ChessResultCode) =>
  result === "A_WIN" || result === "DRAW" || result === "B_WIN";

const empty = (): ChessStats => ({
  played: 0,
  halfPoints: 0,
  buchholzHalf: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  forfeits: 0,
  byes: 0,
});

/** Négatif si `a` passe devant `b` ; 0 en cas d'égalité parfaite (rang partagé). */
export function compareChess(a: ChessStats, b: ChessStats): number {
  return b.halfPoints - a.halfPoints || b.buchholzHalf - a.buchholzHalf || b.wins - a.wins;
}

export function computeChessRanking(input: {
  participants: readonly ChessParticipant[];
  matches: readonly ChessMatch[];
}): Omit<RankingResult, "standings"> & { standings: ChessStanding[] } {
  const stats = new Map(input.participants.map((p) => [p.id, empty()]));
  const opponents = new Map(input.participants.map((p) => [p.id, [] as string[]]));

  for (const match of input.matches) {
    const result = match.chessResult;
    if (!result) continue;
    const a = stats.get(match.participantAId);
    if (!a) continue;
    if (result === "BYE" || match.participantBId === null) {
      // Exemption : un point, sans adversaire ni victoire.
      if (result !== "BYE") continue;
      a.played += 1;
      a.halfPoints += 2;
      a.byes += 1;
      continue;
    }
    const b = stats.get(match.participantBId);
    if (!b) continue;
    const [ha, hb] = chessHalfPoints(result);
    a.played += 1;
    b.played += 1;
    a.halfPoints += ha;
    b.halfPoints += hb;
    if (result === "DRAW") {
      a.draws += 1;
      b.draws += 1;
    } else if (result === "DOUBLE_FORFEIT") {
      a.losses += 1;
      b.losses += 1;
      a.forfeits += 1;
      b.forfeits += 1;
    } else {
      const aWins = result === "A_WIN" || result === "B_FORFEIT";
      (aWins ? a : b).wins += 1;
      (aWins ? b : a).losses += 1;
      if (result === "A_FORFEIT") a.forfeits += 1;
      if (result === "B_FORFEIT") b.forfeits += 1;
    }
    if (overTheBoard(result)) {
      opponents.get(match.participantAId)!.push(match.participantBId);
      opponents.get(match.participantBId)!.push(match.participantAId);
    }
  }
  // Buchholz : points FINAUX des adversaires, une fois tous les résultats comptés.
  for (const [id, list] of opponents) {
    stats.get(id)!.buchholzHalf = list.reduce((sum, o) => sum + (stats.get(o)?.halfPoints ?? 0), 0);
  }

  const rows = input.participants.map((p) => ({
    id: p.id,
    sortKey: p.sortKey ?? "",
    group: p.withdrawn ? 1 : 0,
    stats: stats.get(p.id)!,
  }));
  const byName = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
    a.sortKey.localeCompare(b.sortKey, "fr") || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const ranked = rows
    .filter((row) => row.stats.played > 0)
    .sort((a, b) => a.group - b.group || compareChess(a.stats, b.stats) || byName(a, b));
  const ranks = new Map<string, number>();
  ranked.forEach((row, index) => {
    const previous = ranked[index - 1];
    const tied =
      previous && previous.group === row.group && compareChess(previous.stats, row.stats) === 0;
    ranks.set(row.id, tied ? ranks.get(previous.id)! : index + 1);
  });
  const unranked = rows.filter((row) => row.stats.played === 0).sort(byName);

  const standings: ChessStanding[] = [...ranked, ...unranked].map((row) => {
    const s = row.stats;
    return {
      participantId: row.id,
      teamId: null,
      withdrawn: row.group === 1,
      rank: ranks.get(row.id) ?? null,
      played: s.played,
      // Champs communs au Scrabble : victoires pondérées comme au classement (nulle = ½).
      wins: s.halfPoints / 2,
      losses: s.losses,
      draws: s.draws,
      forfeits: s.forfeits,
      totalScore: s.halfPoints,
      spread: s.buchholzHalf,
      chess: s,
    };
  });
  return { standings, teams: [], incompleteMatches: [] };
}
