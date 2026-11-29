"use client";

import { useAdminAction } from "@/components/admin/use-admin-action";
import { saveChessResultAction } from "@/features/scrabble/actions";
import { chessResultLabels } from "@/features/scrabble/components/labels";
import type { ChessResultCode } from "@/features/scrabble/chess-ranking";
import { cn } from "@/lib/utils";

export type ChessEntryMatch = {
  id: string;
  label: string;
  white: string;
  /** `null` : exemption. */
  black: string | null;
  result: ChessResultCode | null;
};

type Choice = Exclude<ChessResultCode, "BYE">;
const choices: { value: Choice; label: string; short: string }[] = [
  { value: "A_WIN", label: "Victoire des Blancs", short: "1 – 0" },
  { value: "DRAW", label: "Partie nulle", short: "½ – ½" },
  { value: "B_WIN", label: "Victoire des Noirs", short: "0 – 1" },
  { value: "A_FORFEIT", label: "Forfait des Blancs", short: "Forf. Bl." },
  { value: "B_FORFEIT", label: "Forfait des Noirs", short: "Forf. N." },
  { value: "DOUBLE_FORFEIT", label: "Double forfait", short: "2 forf." },
];

/**
 * Saisie des résultats d'une manche d'échecs, pensée pour le téléphone : une partie par bloc, le
 * résultat d'un geste (boutons radio, utilisables au clavier), enregistré aussitôt. Toucher le
 * résultat choisi l'efface. L'exemption est affichée, sans saisie (un point d'office).
 */
export function ChessEntry({ matches, locked }: { matches: ChessEntryMatch[]; locked: boolean }) {
  const { run, pending, toast } = useAdminAction();
  const save = (match: ChessEntryMatch, result: Choice | null) =>
    run(() => saveChessResultAction({ matchId: match.id, result }), {
      success: result
        ? `${match.label} : ${chessResultLabels[result]}.`
        : `${match.label} : résultat effacé.`,
    });

  return (
    <div className="space-y-5">
      {matches.map((match) => (
        <fieldset
          key={match.id}
          className="rounded-champ border border-indigo/15 bg-blanc p-4"
          disabled={locked || pending}
        >
          <legend className="sr-only">
            {match.label} : {match.white} contre {match.black ?? "personne (exempt)"}
          </legend>
          <p className="surtitre">{match.label}</p>
          <p className="mt-2 text-[1.0625rem]">
            <span className="font-semibold">{match.white}</span>
            <span className="text-gris"> (Blancs)</span>
            {match.black ? (
              <>
                {" "}
                contre <span className="font-semibold">{match.black}</span>
                <span className="text-gris"> (Noirs)</span>
              </>
            ) : (
              <span className="text-gris"> · exempt : 1 point</span>
            )}
          </p>
          {match.black ? (
            <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Résultat">
              {choices.map((choice) => {
                const checked = match.result === choice.value;
                return (
                  <button
                    key={choice.value}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    aria-label={choice.label}
                    onClick={() => void save(match, checked ? null : choice.value)}
                    className={cn(
                      "min-h-12 rounded-champ border px-2 text-[0.9375rem] font-semibold tabular-nums transition-colors disabled:opacity-50",
                      checked
                        ? "border-indigo bg-indigo text-ivoire"
                        : "border-indigo/25 hover:border-indigo",
                    )}
                  >
                    {choice.short}
                  </button>
                );
              })}
            </div>
          ) : null}
        </fieldset>
      ))}
      {locked ? (
        <p className="petit text-gris">
          Résultats validés : dévalidez-les (avec un motif) avant toute correction.
        </p>
      ) : null}
      {toast}
    </div>
  );
}
