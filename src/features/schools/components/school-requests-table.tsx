"use client";

import { useState } from "react";
import { Mail, Phone } from "lucide-react";
import { DataTable, type Column } from "@/components/admin/data-table";
import { StatusPill } from "@/components/admin/page-header";
import { PanelRow, SidePanel } from "@/components/admin/side-panel";
import { useAdminAction } from "@/components/admin/use-admin-action";
import { EmptyState } from "@/components/shared/states";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  deleteSchoolRequestAction,
  setSchoolRequestStatusAction,
} from "@/features/schools/actions";
import {
  schoolRequestStatusLabels,
  schoolRequestStatuses,
  schoolTypeLabels,
  type SchoolRequestStatus,
  type SchoolTypeCode,
} from "@/features/schools/schemas";
import { formatDateTime, formatShortDate } from "@/lib/dates";
import { formatPhone } from "@/lib/phone";
import { cn } from "@/lib/utils";

export type SchoolRequestRow = {
  id: string;
  schoolName: string;
  schoolType: SchoolTypeCode;
  city: string;
  contactName: string;
  contactRole: string;
  phone: string;
  email: string;
  studentCount: number | null;
  message: string | null;
  status: SchoolRequestStatus;
  emailSent: boolean;
  createdAt: Date;
  statusChangedAt: Date | null;
  handlerName: string | null;
};

const tones = {
  NEW: "accent",
  CONTACTED: "alerte",
  PARTNER: "succes",
  DECLINED: "neutre",
} as const;

const Status = ({ status }: { status: SchoolRequestStatus }) => (
  <StatusPill tone={tones[status]}>{schoolRequestStatusLabels[status]}</StatusPill>
);

const columns: Column<SchoolRequestRow>[] = [
  {
    key: "schoolName",
    header: "Établissement",
    cell: (row) => (
      <span className={cn(row.status === "NEW" && "font-semibold")}>{row.schoolName}</span>
    ),
    sort: (row) => row.schoolName,
  },
  {
    key: "type",
    header: "Type",
    cell: (row) => schoolTypeLabels[row.schoolType],
    sort: (row) => row.schoolType,
    className: "max-lg:hidden",
  },
  { key: "city", header: "Ville", cell: (row) => row.city, sort: (row) => row.city },
  {
    key: "students",
    header: "Élèves",
    cell: (row) => <span className="tabular-nums">{row.studentCount ?? "—"}</span>,
    sort: (row) => row.studentCount ?? 0,
    align: "right",
    className: "max-xl:hidden",
  },
  {
    key: "createdAt",
    header: "Reçue le",
    cell: (row) => <span className="tabular-nums">{formatShortDate(row.createdAt)}</span>,
    sort: (row) => row.createdAt.getTime(),
  },
  {
    key: "status",
    header: "Statut",
    cell: (row) => <Status status={row.status} />,
    sort: (row) => schoolRequestStatuses.indexOf(row.status),
  },
];

/**
 * Programme inter-écoles : demandes des établissements, triables et filtrables ; suivi dans un
 * panneau (statut : nouvelle, contactée, partenaire, sans suite). Même principe que la messagerie.
 */
export function SchoolRequestsTable({
  rows,
  initialOpenId,
}: {
  rows: SchoolRequestRow[];
  initialOpenId?: string;
}) {
  const { run, pending, toast } = useAdminAction();
  const [openId, setOpenId] = useState<string | null>(initialOpenId ?? null);
  const open = rows.find((row) => row.id === openId) ?? null;

  const setStatus = (id: string, status: SchoolRequestStatus) =>
    run(() => setSchoolRequestStatusAction({ id, status }), {
      success: `Statut : ${schoolRequestStatusLabels[status].toLowerCase()}.`,
    });

  const remove = (row: SchoolRequestRow) => {
    if (
      !window.confirm(
        `Supprimer définitivement la demande de ${row.schoolName} ? Cette action est irréversible.`,
      )
    ) {
      return;
    }
    void run(() => deleteSchoolRequestAction({ id: row.id }), {
      success: "Demande supprimée.",
      onSuccess: () => setOpenId(null),
    });
  };

  return (
    <>
      <DataTable
        label="Demandes des établissements"
        rows={rows}
        columns={columns}
        getId={(row) => row.id}
        searchText={(row) => `${row.schoolName} ${row.city} ${row.contactName} ${row.email}`}
        searchPlaceholder="Établissement, ville, contact…"
        filters={[
          {
            key: "status",
            label: "Statut",
            initial: "",
            get: (row) => row.status,
            options: schoolRequestStatuses.map((value) => ({
              value,
              label: schoolRequestStatusLabels[value],
            })),
          },
          {
            key: "type",
            label: "Type",
            get: (row) => row.schoolType,
            options: Object.entries(schoolTypeLabels).map(([value, label]) => ({ value, label })),
          },
        ]}
        defaultSort={{ key: "createdAt", direction: "desc" }}
        onOpen={(row) => setOpenId(row.id)}
        card={(row) => (
          <>
            <span className="flex items-center justify-between gap-3">
              <span className={cn("min-w-0 truncate", row.status === "NEW" && "font-semibold")}>
                {row.schoolName}
              </span>
              <Status status={row.status} />
            </span>
            <span className="petit mt-1 block text-gris">
              {schoolTypeLabels[row.schoolType]} · {row.city} · reçue le{" "}
              {formatShortDate(row.createdAt)}
            </span>
          </>
        )}
        empty={
          <EmptyState title="Aucune demande ici">
            Les établissements qui remplissent « Mon établissement veut participer », sur la page
            Programme inter-écoles, arrivent dans cette liste.
          </EmptyState>
        }
      />

      <SidePanel
        open={open !== null}
        onClose={() => setOpenId(null)}
        surtitre="Programme inter-écoles"
        title={open?.schoolName ?? ""}
        wide
        footer={
          open ? (
            <div className="flex flex-wrap gap-2">
              <a
                href={`mailto:${open.email}?subject=${encodeURIComponent(`Programme inter-écoles · ${open.schoolName}`)}`}
                className={cn(
                  buttonVariants({ variant: "action" }),
                  "flex-1 gap-2 max-sm:basis-full",
                )}
              >
                <Mail aria-hidden className="size-4" />
                Écrire au contact
              </a>
              <a
                href={`tel:${open.phone}`}
                className={cn(buttonVariants({ variant: "contour" }), "gap-2 max-sm:flex-1")}
              >
                <Phone aria-hidden className="size-4" />
                Appeler
              </a>
              <Button
                variant="danger"
                className="max-sm:flex-1"
                disabled={pending}
                onClick={() => remove(open)}
              >
                Supprimer
              </Button>
            </div>
          ) : undefined
        }
      >
        {open ? (
          <>
            <div
              role="radiogroup"
              aria-label="Statut de la demande"
              className="mb-5 flex flex-wrap gap-1.5"
            >
              {schoolRequestStatuses.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={open.status === value}
                  disabled={pending}
                  onClick={() => {
                    if (open.status !== value) void setStatus(open.id, value);
                  }}
                  className={cn(
                    "inline-flex min-h-11 items-center rounded-full border px-4 text-[0.9375rem] font-semibold transition-colors lg:min-h-9",
                    open.status === value
                      ? "border-indigo bg-indigo text-ivoire"
                      : "border-indigo/20 hover:border-indigo",
                  )}
                >
                  {schoolRequestStatusLabels[value]}
                </button>
              ))}
            </div>
            <dl className="border-t border-trait">
              <PanelRow label="Type">{schoolTypeLabels[open.schoolType]}</PanelRow>
              <PanelRow label="Ville ou commune">{open.city}</PanelRow>
              <PanelRow label="Élèves intéressés">
                {open.studentCount ? `Environ ${open.studentCount}` : "Non précisé"}
              </PanelRow>
              <PanelRow label="Contact">
                {open.contactName}, {open.contactRole}
              </PanelRow>
              <PanelRow label="Téléphone">
                <a href={`tel:${open.phone}`} className="lien">
                  {formatPhone(open.phone) || open.phone}
                </a>
              </PanelRow>
              <PanelRow label="E-mail">
                <a href={`mailto:${open.email}`} className="lien break-all">
                  {open.email}
                </a>
              </PanelRow>
              <PanelRow label="Reçue le">{formatDateTime(open.createdAt)}</PanelRow>
              <PanelRow label="Statut changé">
                {open.statusChangedAt
                  ? `${formatDateTime(open.statusChangedAt)}${open.handlerName ? `, par ${open.handlerName}` : ""}`
                  : null}
              </PanelRow>
            </dl>
            {open.message ? (
              <div className="mt-6">
                <p className="surtitre">Message</p>
                <p className="mt-3 max-w-[65ch] text-[1.0625rem] leading-relaxed whitespace-pre-line">
                  {open.message}
                </p>
              </div>
            ) : null}
            {!open.emailSent ? (
              <p className="petit mt-6 rounded-champ bg-sable px-4 py-3">
                L’e-mail de notification au club n’est pas parti pour cette demande : elle n’est
                consultable qu’ici.
              </p>
            ) : null}
            {open.status === "DECLINED" ? (
              <p className="petit mt-6 text-gris">
                Les demandes sans suite sont supprimées douze mois après ce statut.
              </p>
            ) : null}
          </>
        ) : null}
      </SidePanel>
      {toast}
    </>
  );
}
