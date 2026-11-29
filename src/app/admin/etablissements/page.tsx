import { Suspense } from "react";
import type { Metadata } from "next";
import { AdminListSkeleton, AdminPageHeader } from "@/components/admin/page-header";
import {
  SchoolRequestsTable,
  type SchoolRequestRow,
} from "@/features/schools/components/school-requests-table";
import { requirePageAccess } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Établissements" };

async function SchoolRequests({
  searchParams,
}: Pick<PageProps<"/admin/etablissements">, "searchParams">) {
  await requirePageAccess("contact.manage", "/admin/etablissements");
  const { open } = await searchParams;
  const requests = await prisma.schoolRequest.findMany({
    orderBy: { createdAt: "desc" },
    take: 1000,
    include: { statusChangedBy: { select: { name: true } } },
  });
  const rows: SchoolRequestRow[] = requests.map((request) => ({
    id: request.id,
    schoolName: request.schoolName,
    schoolType: request.schoolType,
    city: request.city,
    contactName: request.contactName,
    contactRole: request.contactRole,
    phone: request.phone,
    email: request.email,
    studentCount: request.studentCount,
    message: request.message,
    status: request.status,
    emailSent: request.emailSent,
    createdAt: request.createdAt,
    statusChangedAt: request.statusChangedAt,
    handlerName: request.statusChangedBy?.name ?? null,
  }));

  return (
    <>
      <AdminPageHeader title="Établissements">
        Programme inter-écoles : les écoles, collèges et lycées qui veulent participer. Recontactez
        chacun, puis suivez la demande : contactée, partenaire ou sans suite (supprimée douze mois
        plus tard).
      </AdminPageHeader>
      <SchoolRequestsTable
        rows={rows}
        initialOpenId={typeof open === "string" ? open : undefined}
      />
    </>
  );
}

export default function SchoolRequestsPage({ searchParams }: PageProps<"/admin/etablissements">) {
  return (
    <Suspense fallback={<AdminListSkeleton />}>
      <SchoolRequests searchParams={searchParams} />
    </Suspense>
  );
}
