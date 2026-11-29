import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminListSkeleton, AdminPageHeader } from "@/components/admin/page-header";
import { gameLabels } from "@/features/scrabble/components/labels";
import { RecordsEditor } from "@/features/scrabble/components/records-editor";
import { getAdminRecords, getAdminTournaments } from "@/features/scrabble/queries";
import { gameCodes, gameSlugs, parseGame } from "@/features/scrabble/rules";
import { requirePageAccess } from "@/lib/permissions";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Records du club" };

type Props = PageProps<"/admin/scrabble/records">;

/** Records tenus par jeu : un onglet par jeu (`?jeu=scrabble`, `?jeu=echecs`). */
async function Records({ searchParams }: Pick<Props, "searchParams">) {
  await requirePageAccess("tournaments.manage", "/admin/scrabble/records");
  const game = parseGame((await searchParams).jeu);
  const [records, tournaments] = await Promise.all([getAdminRecords(), getAdminTournaments()]);
  return (
    <>
      <AdminPageHeader title="Records du club">
        Les records à suivre se décident en comité, pour chaque jeu. Ils paraissent sur la page des
        Tournois de l’esprit dès qu’il en existe un.
      </AdminPageHeader>
      <nav aria-label="Jeu" className="mb-8">
        <ul className="flex gap-2">
          {gameCodes.map((code) => (
            <li key={code}>
              <Link
                href={`/admin/scrabble/records?jeu=${gameSlugs[code]}`}
                aria-current={code === game ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-full border px-5 font-semibold",
                  code === game
                    ? "border-indigo bg-indigo text-ivoire"
                    : "border-indigo/25 hover:border-indigo",
                )}
              >
                {gameLabels[code]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <RecordsEditor
        key={game}
        game={game}
        records={records.filter((r) => r.game === game)}
        tournaments={tournaments
          .filter((t) => t.game === game)
          .map((t) => ({ id: t.id, name: t.name }))}
      />
    </>
  );
}

export default function RecordsAdminPage({ searchParams }: Props) {
  return (
    <Suspense fallback={<AdminListSkeleton />}>
      <Records searchParams={searchParams} />
    </Suspense>
  );
}
