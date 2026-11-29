import { LetterTile } from "@/components/shared/letter-tile";
import { signed, winsLabel } from "@/features/scrabble/components/labels";
import { formatChessPoints, type ChessStats } from "@/features/scrabble/chess-ranking";
import { cn } from "@/lib/utils";

export type StandingLine = {
  key: string;
  rank: number | null;
  name: string;
  detail?: string | null;
  withdrawn: boolean;
  played: number;
  wins: number;
  losses: number;
  forfeits: number;
  totalScore: number;
  spread: number;
  /** Échecs : points, Buchholz, victoires, exemptions. */
  chess?: ChessStats | null;
};

function ChessTable({ lines, caption }: { lines: StandingLine[]; caption: string }) {
  return (
    <table className="w-full text-left text-[0.9375rem]">
      <caption className="sr-only">{caption}</caption>
      <thead className="border-b border-indigo/25 text-gris">
        <tr>
          <th scope="col" className="w-14 py-2 font-semibold">
            Rang
          </th>
          <th scope="col" className="py-2 font-semibold">
            Joueur
          </th>
          <th scope="col" className="py-2 text-right font-semibold">
            Points
          </th>
          <th scope="col" className="py-2 text-right font-semibold">
            <abbr title="Somme des points des adversaires rencontrés">Buchholz</abbr>
          </th>
          <th scope="col" className="py-2 text-right font-semibold max-sm:hidden">
            Victoires
          </th>
          <th scope="col" className="py-2 text-right font-semibold max-sm:hidden">
            Parties
          </th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => {
          const c = line.chess;
          return (
            <tr
              key={line.key}
              className={cn("border-b border-indigo/10", line.withdrawn && "text-gris")}
            >
              <td className="py-2.5">
                <Rank rank={line.rank} />
              </td>
              <td className="py-2.5">
                <Name line={line} />
              </td>
              <td className="py-2.5 text-right font-serif text-lg tabular-nums">
                {c ? formatChessPoints(c.halfPoints) : "—"}
              </td>
              <td className="py-2.5 text-right tabular-nums">
                {c ? formatChessPoints(c.buchholzHalf) : "—"}
              </td>
              <td className="py-2.5 text-right tabular-nums max-sm:hidden">{c?.wins ?? 0}</td>
              <td className="py-2.5 text-right tabular-nums max-sm:hidden">
                {line.played}
                {c && c.byes > 0 ? <span className="text-gris"> ({c.byes} exempt)</span> : null}
                {line.forfeits > 0 ? (
                  <span className="text-gris"> ({line.forfeits} f.)</span>
                ) : null}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Rank({ rank }: { rank: number | null }) {
  return rank ? (
    <LetterTile
      letter={String(rank)}
      value={null}
      tone={rank <= 3 ? "terracotta" : "sable"}
      label={`Rang ${rank}`}
      className="text-[34px]"
    />
  ) : (
    <span className="text-gris">—</span>
  );
}

function Name({ line }: { line: StandingLine }) {
  return (
    <>
      <span className="font-semibold">{line.name}</span>
      {line.detail || line.withdrawn ? (
        <span className="petit block text-gris">
          {[line.detail, line.withdrawn ? "Retiré" : null].filter(Boolean).join(" · ")}
        </span>
      ) : null}
    </>
  );
}

/**
 * Classement d'un tournoi : rangs en tuiles (podium terracotta), colonnes selon la règle.
 * Sous 640 px, seules les colonnes décisives restent (rang, nom, victoires ou total).
 */
export function StandingsTable({
  lines,
  classic,
  chess = false,
  caption,
}: {
  lines: StandingLine[];
  classic: boolean;
  /** Échecs : points, Buchholz, victoires. */
  chess?: boolean;
  caption: string;
}) {
  if (chess) return <ChessTable lines={lines} caption={caption} />;
  return (
    <table className="w-full text-left text-[0.9375rem]">
      <caption className="sr-only">{caption}</caption>
      <thead className="border-b border-indigo/25 text-gris">
        <tr>
          <th scope="col" className="w-14 py-2 font-semibold">
            Rang
          </th>
          <th scope="col" className="py-2 font-semibold">
            Joueur
          </th>
          {classic ? (
            <th scope="col" className="py-2 text-right font-semibold">
              Victoires
            </th>
          ) : null}
          <th scope="col" className="py-2 text-right font-semibold">
            Total
          </th>
          {classic ? (
            <th scope="col" className="py-2 text-right font-semibold max-sm:hidden">
              Différentiel
            </th>
          ) : null}
          <th scope="col" className="py-2 text-right font-semibold max-sm:hidden">
            Manches
          </th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr
            key={line.key}
            className={cn("border-b border-indigo/10", line.withdrawn && "text-gris")}
          >
            <td className="py-2.5">
              <Rank rank={line.rank} />
            </td>
            <td className="py-2.5">
              <Name line={line} />
            </td>
            {classic ? (
              <td className="py-2.5 text-right font-serif text-lg tabular-nums">
                {winsLabel(line.wins)}
              </td>
            ) : null}
            <td
              className={cn("py-2.5 text-right tabular-nums", classic ? "" : "font-serif text-lg")}
            >
              {line.totalScore.toLocaleString("fr-FR")}
            </td>
            {classic ? (
              <td className="py-2.5 text-right tabular-nums max-sm:hidden">
                {signed(line.spread)}
              </td>
            ) : null}
            <td className="py-2.5 text-right tabular-nums max-sm:hidden">
              {line.played}
              {line.forfeits > 0 ? <span className="text-gris"> ({line.forfeits} f.)</span> : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
