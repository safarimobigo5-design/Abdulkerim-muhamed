import crypto from 'node:crypto';

export const EXCLUSIVE_ADMIN_EMAIL = (
  process.env.EXCLUSIVE_ADMIN_EMAIL || 'abuanes0935@gmail.com'
)
  .trim()
  .toLowerCase();

export function isExclusiveAdminEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === EXCLUSIVE_ADMIN_EMAIL;
}

export function isRecoveryKeyConfigured(): boolean {
  return Boolean((process.env.ADMIN_RECOVERY_KEY ?? '').trim());
}

export function verifyAdminRecoveryKey(candidate?: string | null): boolean {
  const configured = (process.env.ADMIN_RECOVERY_KEY ?? '').trim();
  const provided = (candidate ?? '').trim();
  if (!configured || !provided) return false;
  const expectedHash = crypto.createHash('sha256').update(configured, 'utf8').digest();
  const actualHash = crypto.createHash('sha256').update(provided, 'utf8').digest();
  return crypto.timingSafeEqual(expectedHash, actualHash);
}
