import "server-only";
import { cookies } from "next/headers";
import { signToken, verifyToken, type SessionPayload } from "./token";
import { SESSION_COOKIE, SESSION_TTL_SECONDS } from "./rbac";

export async function createSession(payload: SessionPayload) {
  const token = await signToken(payload);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function getSession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  return verifyToken(jar.get(SESSION_COOKIE)?.value);
}
