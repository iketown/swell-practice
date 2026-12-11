import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

// Password gate for /venues. The password lives in VENUE_ACCESS_PASSWORD so it
// can be changed in Vercel; changing it signs everyone out, because the cookie
// signature includes the password.

const cookieName = "swell-venue-access";
const sessionSeconds = 90 * 24 * 60 * 60;

function settings() {
  const password = process.env.VENUE_ACCESS_PASSWORD;
  const secret = process.env.VENUE_SESSION_SECRET || process.env.BAND_SESSION_SECRET;
  return password && secret ? { password, secret } : null;
}

function sign(expiry: string, password: string, secret: string) {
  return createHmac("sha256", secret).update(JSON.stringify(["venues", expiry, password])).digest();
}

export async function hasVenueAccess() {
  const config = settings();
  if (!config) return false;
  const value = (await cookies()).get(cookieName)?.value ?? "";
  const session = /^(\d{10})\.([\w-]{43})$/.exec(value);
  if (!session || Number(session[1]) <= Math.floor(Date.now() / 1000)) return false;
  return timingSafeEqual(Buffer.from(session[2], "base64url"), sign(session[1], config.password, config.secret));
}

export async function openVenueSession(attempt: unknown) {
  const config = settings();
  if (!config) return "Venue access is not configured yet.";
  const digest = (value: string) => createHash("sha256").update(value).digest();
  if (typeof attempt !== "string" || !timingSafeEqual(digest(attempt), digest(config.password))) {
    return "Incorrect password.";
  }
  const expiry = String(Math.floor(Date.now() / 1000) + sessionSeconds);
  (await cookies()).set(cookieName, `${expiry}.${sign(expiry, config.password, config.secret).toString("base64url")}`, {
    httpOnly: true,
    maxAge: sessionSeconds,
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return null;
}
