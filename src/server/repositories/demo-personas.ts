import { asc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { ownerProfiles, tenantProfiles, users } from "@/server/db/schema";

const personaSelection = {
  id: users.id,
  displayName: users.displayName,
  email: users.email,
  phone: users.phone,
  role: users.role,
  createdAt: users.createdAt,
  tenantDateOfBirth: tenantProfiles.dateOfBirth,
  tenantSchoolName: tenantProfiles.schoolName,
  tenantGuardianUserId: tenantProfiles.guardianUserId,
  ownerVerificationStatus: ownerProfiles.verificationStatus,
  ownerBankAccountName: ownerProfiles.bankAccountName,
  ownerBankName: ownerProfiles.bankName,
} as const;

export async function listPersonaRows() {
  return getDb()
    .select(personaSelection)
    .from(users)
    .leftJoin(tenantProfiles, eq(tenantProfiles.userId, users.id))
    .leftJoin(ownerProfiles, eq(ownerProfiles.userId, users.id))
    .orderBy(asc(users.role), asc(users.displayName));
}

export type PersonaRow = Awaited<ReturnType<typeof listPersonaRows>>[number];

export async function findPersonaRowById(id: string): Promise<PersonaRow | null> {
  const rows = await getDb()
    .select(personaSelection)
    .from(users)
    .leftJoin(tenantProfiles, eq(tenantProfiles.userId, users.id))
    .leftJoin(ownerProfiles, eq(ownerProfiles.userId, users.id))
    .where(eq(users.id, id))
    .limit(1);

  return rows[0] ?? null;
}
