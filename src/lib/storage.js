import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const UPLOAD_ROOT = path.resolve(process.cwd(), "storage", "uploads");
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

function getSigningSecret() {
  return process.env.AUTH_SECRET || "dev-fallback-secret-change-me-32chars";
}

/**
 * Validate uploaded binary using magic bytes rather than trusting file extension or MIME header.
 */
export function detectAndValidateFileType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 8) {
    return { valid: false, error: "File kosong atau rusak." };
  }

  if (buffer.length > MAX_UPLOAD_BYTES) {
    return { valid: false, error: "Ukuran file melebihi batas maksimal 10 MB." };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, mimeType: "image/jpeg", ext: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { valid: true, mimeType: "image/png", ext: "png" };
  }

  // PDF: %PDF-
  if (buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return { valid: true, mimeType: "application/pdf", ext: "pdf" };
  }

  return {
    valid: false,
    error: "Format file tidak didukung. Hanya menerima JPG, PNG, atau PDF asli."
  };
}

export function computeSha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export async function saveUploadedFile({ buffer, tenantId, submissionId, ext }) {
  const safeTenant = String(tenantId).replace(/[^a-zA-Z0-9_-]/g, "");
  const safeSubmission = String(submissionId).replace(/[^a-zA-Z0-9_-]/g, "");
  const filename = `${crypto.randomUUID()}.${ext}`;
  const relativeKey = `${safeTenant}/${safeSubmission}/${filename}`;
  const targetPath = path.resolve(UPLOAD_ROOT, relativeKey);

  if (!targetPath.startsWith(UPLOAD_ROOT)) {
    throw new Error("Invalid storage path");
  }

  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, buffer);
  return relativeKey;
}

export async function readStoredFile(storageKey) {
  const normalized = String(storageKey || "").replace(/\\/g, "/");
  const resolved = path.resolve(UPLOAD_ROOT, normalized);
  if (!resolved.startsWith(UPLOAD_ROOT)) {
    throw new Error("Path traversal blocked");
  }
  return fs.readFile(resolved);
}

export function createSignedPreviewToken(storageKey, expiresInSeconds = 900) {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const payload = Buffer.from(JSON.stringify({ key: storageKey, exp })).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

export function verifySignedPreviewToken(token) {
  try {
    const [payload, sig] = String(token || "").split(".");
    if (!payload || !sig) return null;

    const expected = crypto
      .createHmac("sha256", getSigningSecret())
      .update(payload)
      .digest("base64url");

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed?.key || !parsed?.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed.key;
  } catch {
    return null;
  }
}

