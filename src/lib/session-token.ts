import { createHmac, timingSafeEqual } from "node:crypto";

import { getSessionSecret } from "@/src/lib/env";

export const SESSION_COOKIE_NAME = "blind-test-session";

function signSessionId(sessionId: string) {
  return createHmac("sha256", getSessionSecret()).update(sessionId).digest("base64url");
}

export function createSessionToken(sessionId: string) {
  return `${sessionId}.${signSessionId(sessionId)}`;
}

export function verifySessionToken(token?: string | null) {
  if (!token) {
    return null;
  }

  const lastSeparator = token.lastIndexOf(".");

  if (lastSeparator <= 0) {
    return null;
  }

  const sessionId = token.slice(0, lastSeparator);
  const signature = token.slice(lastSeparator + 1);
  const expectedSignature = signSessionId(sessionId);

  const actualBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (actualBuffer.length !== expectedBuffer.length) {
    return null;
  }

  if (!timingSafeEqual(actualBuffer, expectedBuffer)) {
    return null;
  }

  return sessionId;
}
