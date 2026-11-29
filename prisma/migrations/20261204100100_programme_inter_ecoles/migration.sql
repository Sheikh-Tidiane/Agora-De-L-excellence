-- Programme inter-écoles : demandes « Mon établissement veut participer », suivies par le club.
-- Nombre d'élèves facultatif, positif et raisonnable (contrainte SchoolRequest_studentCount_check).
-- CreateEnum
CREATE TYPE "SchoolType" AS ENUM ('ECOLE', 'COLLEGE', 'LYCEE', 'AUTRE');

-- CreateEnum
CREATE TYPE "SchoolRequestStatus" AS ENUM ('NEW', 'CONTACTED', 'PARTNER', 'DECLINED');

-- CreateTable
CREATE TABLE "SchoolRequest" (
    "id" TEXT NOT NULL,
    "schoolName" TEXT NOT NULL,
    "schoolType" "SchoolType" NOT NULL,
    "city" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "contactRole" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "studentCount" INTEGER,
    "message" TEXT,
    "status" "SchoolRequestStatus" NOT NULL DEFAULT 'NEW',
    "emailSent" BOOLEAN NOT NULL DEFAULT false,
    "statusChangedAt" TIMESTAMP(3),
    "statusChangedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SchoolRequest_status_createdAt_idx" ON "SchoolRequest"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "SchoolRequest" ADD CONSTRAINT "SchoolRequest_statusChangedById_fkey" FOREIGN KEY ("statusChangedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Nombre approximatif d'élèves : entre 1 et 20 000, ou rien.
ALTER TABLE "SchoolRequest" ADD CONSTRAINT "SchoolRequest_studentCount_check" CHECK (
  "studentCount" IS NULL OR ("studentCount" BETWEEN 1 AND 20000)
);
