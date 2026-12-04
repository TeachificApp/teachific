import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

function secret(): string {
  const value = process.env.JWT_SECRET;
  if (!value?.trim()) throw new Error("JWT_SECRET is required for school SMTP.com credentials.");
  return value;
}
const aad = (orgId: number) => Buffer.from(`course360:org-email:smtp_com:v1:${orgId}`);

/** Versioned AEAD, random per-record salt and nonce, bound to the owning school. */
export function encryptSmtpComKey(plain: string, orgId: number): string {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", scryptSync(secret(), salt, 32), iv);
  cipher.setAAD(aad(orgId));
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["smtp-com", "v1", salt.toString("hex"), iv.toString("hex"), cipher.getAuthTag().toString("hex"), ciphertext.toString("hex")].join(":");
}

export function decryptSmtpComKey(encrypted: string, orgId: number): string {
  const actualSecret = secret();
  try {
    const [prefix, version, salt, iv, tag, ciphertext, extra] = encrypted.split(":");
    if (prefix !== "smtp-com" || version !== "v1" || extra !== undefined || !/^[a-f0-9]{32}$/.test(salt ?? "") || !/^[a-f0-9]{24}$/.test(iv ?? "") || !/^[a-f0-9]{32}$/.test(tag ?? "") || !/^(?:[a-f0-9]{2})+$/.test(ciphertext ?? "")) throw new Error("format");
    const decipher = createDecipheriv("aes-256-gcm", scryptSync(actualSecret, Buffer.from(salt, "hex"), 32), Buffer.from(iv, "hex"));
    decipher.setAAD(aad(orgId));
    decipher.setAuthTag(Buffer.from(tag, "hex"));
    return Buffer.concat([decipher.update(Buffer.from(ciphertext, "hex")), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("Unable to decrypt school SMTP.com credentials.");
  }
}
