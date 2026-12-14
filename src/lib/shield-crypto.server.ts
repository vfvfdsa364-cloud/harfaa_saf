import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

function deriveAesKey(secret: string): Buffer {
  return createHash("sha256").update(secret, "utf8").digest();
}

export function encryptShieldPayload(payload: string, key: string): string {
  const aesKey = deriveAesKey(key);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", aesKey, iv);
  const encrypted = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc$aes256gcm$v1$${iv.toString("base64url")}$${tag.toString("base64url")}$${encrypted.toString("base64url")}`;
}

export function decryptShieldPayload(envelope: string, key: string): string {
  const parts = String(envelope ?? "").split("$");
  if (parts.length !== 6 || parts[0] !== "enc" || parts[1] !== "aes256gcm" || parts[2] !== "v1") {
    throw new Error("صيغة حزمة التشفير غير صالحة.");
  }
  const iv = Buffer.from(parts[3], "base64url");
  const tag = Buffer.from(parts[4], "base64url");
  const data = Buffer.from(parts[5], "base64url");
  const aesKey = deriveAesKey(key);
  const decipher = createDecipheriv("aes-256-gcm", aesKey, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

function scryptAsync(password: string, salt: Buffer, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export async function hashSecretArgon2(secret: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scryptAsync(secret, salt, 32);
  return `scrypt$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

export async function verifySecretHash(secret: string, stored: string): Promise<boolean> {
  const parts = String(stored ?? "").split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const salt = Buffer.from(parts[1], "base64url");
  const expected = Buffer.from(parts[2], "base64url");
  const actual = await scryptAsync(secret, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
