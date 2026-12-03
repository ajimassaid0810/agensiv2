import crypto from "node:crypto";

/**
 * Normalize Indonesian phone numbers to international 628... format.
 */
export function normalizeIndonesianPhone(raw) {
  let digits = String(raw || "").replace(/[^0-9]/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith("8")) {
    digits = `62${digits}`;
  }
  return digits;
}

export function generateSubmissionCode() {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `SUB-${ym}-${rand}`;
}

export function generateReuploadToken() {
  return crypto.randomBytes(32).toString("hex");
}

const rateBuckets = new Map();

/**
 * Sliding-window in-memory rate limiter for public upload endpoints.
 */
export function checkPublicRateLimit(ipKey, limit = 20, windowMs = 60_000) {
  const now = Date.now();
  const key = String(ipKey || "unknown");
  const entry = rateBuckets.get(key) || [];
  const fresh = entry.filter((ts) => now - ts < windowMs);
  if (fresh.length >= limit) {
    rateBuckets.set(key, fresh);
    return { allowed: false, remaining: 0 };
  }
  fresh.push(now);
  rateBuckets.set(key, fresh);
  return { allowed: true, remaining: limit - fresh.length };
}

