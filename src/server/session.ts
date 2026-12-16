import { redirect } from "next/navigation";
import { readDemoPersonaId } from "@/server/demo-session";
import { findPersonaRowById, type PersonaRow } from "@/server/repositories/demo-personas";
import type { UserRole } from "@/server/db/schema";

export type ActiveActor = {
  id: string;
  displayName: string;
  email: string | null;
  role: UserRole;
  tenant: {
    dateOfBirth: string;
    schoolName: string | null;
    guardianUserId: string | null;
  } | null;
  owner: {
    verificationStatus: PersonaRow["ownerVerificationStatus"] & string;
    bankAccountName: string;
    bankName: string | null;
  } | null;
};

// Single source of actor truth: the demo cookie only carries a persona id, and
// every request re-resolves the row from PostgreSQL so role/id can never be spoofed.
export async function getActiveActor(): Promise<ActiveActor | null> {
  const personaId = await readDemoPersonaId();
  if (!personaId) {
    return null;
  }
  const row = await findPersonaRowById(personaId);
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    displayName: row.displayName,
    email: row.email,
    role: row.role,
    tenant:
      row.role === "TENANT" && row.tenantDateOfBirth
        ? {
            dateOfBirth: row.tenantDateOfBirth,
            schoolName: row.tenantSchoolName,
            guardianUserId: row.tenantGuardianUserId,
          }
        : null,
    owner:
      row.role === "OWNER" && row.ownerBankAccountName
        ? {
            verificationStatus: row.ownerVerificationStatus ?? "UNVERIFIED",
            bankAccountName: row.ownerBankAccountName,
            bankName: row.ownerBankName,
          }
        : null,
  };
}

/**
 * Page-level guard. Missing persona goes to /demo (with return path); wrong role goes to /forbidden.
 */
export async function requirePageActor(allowedRoles: readonly UserRole[], nextPath: string): Promise<ActiveActor> {
  const actor = await getActiveActor();
  if (!actor) {
    redirect(`/demo?next=${encodeURIComponent(nextPath)}`);
  }
  if (!allowedRoles.includes(actor.role)) {
    redirect(`/forbidden?role=${actor.role}`);
  }
  return actor;
}
