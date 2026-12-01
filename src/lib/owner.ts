import { prisma } from "./db";
import { hashPassword, verifyPassword } from "./passwords";
import { safeEqual } from "./session";
import type { Access } from "./access";

export const OWNER_ID = "owner";

export async function readOwner() {
  return prisma.ownerAccount.findUnique({ where: { id: OWNER_ID } });
}

export async function ownerPasswordMatches(password: string) {
  if (!password) return false;
  const owner = await readOwner();
  if (owner?.passwordHash) return verifyPassword(password, owner.passwordHash);
  const fallback = process.env.APP_PASSWORD;
  return Boolean(fallback && safeEqual(password, fallback));
}

export async function assertNotOwnerPassword(password: string) {
  if (await ownerPasswordMatches(password)) {
    throw new Error("Choose a password that is different from the owner password.");
  }
}

export async function matchOwnerLogin(password: string) {
  const owner = await readOwner();
  const version = owner?.sessionVersion ?? 1;
  if (owner?.passwordHash) {
    if (!(await verifyPassword(password, owner.passwordHash))) return null;
    return { role: "owner" as const, version };
  }
  const fallback = process.env.APP_PASSWORD;
  if (!fallback || !safeEqual(password, fallback)) return null;
  return { role: "owner" as const, version };
}

export async function changeOwnerPassword(actor: Access, current: string, password: string, confirm: string) {
  if (actor.role !== "owner") throw new Error("Only the Owner can change this password.");
  if (!(await ownerPasswordMatches(current))) throw new Error("The current password does not match.");
  if (password.length < 1) throw new Error("Enter a password.");
  if (password !== confirm) throw new Error("Type the same password in both fields.");
  if (await ownerPasswordMatches(password)) throw new Error("Choose a different password.");
  const stores = await prisma.store.findMany({ where: { passwordHash: { not: null } } });
  for (const store of stores) {
    if (store.passwordHash && (await verifyPassword(password, store.passwordHash))) {
      throw new Error("Choose a password that is different from every restaurant password.");
    }
  }
  const passwordHash = await hashPassword(password);
  const saved = await prisma.ownerAccount.upsert({
    where: { id: OWNER_ID },
    create: { id: OWNER_ID, passwordHash, sessionVersion: 2 },
    update: { passwordHash, sessionVersion: { increment: 1 } },
  });
  return saved.sessionVersion;
}
