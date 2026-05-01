'use server';

import { randomUUID } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getSitePassword } from "@/src/lib/env";
import { requireSessionId, setSessionCookie } from "@/src/lib/session";
import { createTest, getRoundForTest, getTestForSession, mapVoteValue, saveVoteAndAdvance } from "@/src/lib/test-store";

function readTestId(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value : "";
}

export async function loginAction(formData: FormData) {
  const password = typeof formData.get("password") === "string" ? formData.get("password") : "";

  if (password !== getSitePassword()) {
    redirect("/login?error=invalid-password");
  }

  await setSessionCookie(randomUUID());
  redirect("/");
}

export async function startTestAction() {
  const sessionId = await requireSessionId();
  const testId = createTest(sessionId);

  revalidatePath("/");
  redirect(`/test/${testId}`);
}

export async function submitVoteAction(formData: FormData) {
  const sessionId = await requireSessionId();
  const testId = readTestId(formData.get("testId"));
  const roundId = typeof formData.get("roundId") === "string" ? formData.get("roundId") : "";
  const rawValue = Number(typeof formData.get("voteValue") === "string" ? formData.get("voteValue") : "0");

  const test = getTestForSession(testId, sessionId);

  if (!test) {
    redirect("/");
  }

  const round = getRoundForTest(testId, test.currentRound);

  if (!round || round.id !== roundId || round.status !== "ready") {
    redirect(`/test/${testId}`);
  }

  const vote = mapVoteValue(rawValue);
  const finished = saveVoteAndAdvance(testId, round, vote);

  revalidatePath(`/test/${testId}`);
  revalidatePath(`/results/${testId}`);
  revalidatePath("/");

  if (finished) {
    redirect(`/results/${testId}`);
  }

  redirect(`/test/${testId}`);
}
