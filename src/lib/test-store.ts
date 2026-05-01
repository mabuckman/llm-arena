import { randomUUID } from "node:crypto";

import { and, asc, desc, eq } from "drizzle-orm";

import { appConfig, getModelConfig, getRoundPair, type ModelKey } from "@/src/config/app-config";
import { db } from "@/src/lib/db";
import { rounds, tests, type RoundRecord } from "@/src/lib/schema";

export type TestSummary = {
  id: string;
  status: "in_progress" | "completed";
  totalRounds: number;
  completedRounds: number;
  createdAt: string;
};

export type VoteSelection = {
  selectedSide: "A" | "B" | "tie";
  strength: number;
};

export function createTest(sessionId: string) {
  const id = randomUUID();
  const createdAt = new Date().toISOString();

  db.insert(tests)
    .values({
      id,
      sessionId,
      totalRounds: appConfig.roundsPerTest,
      currentRound: 1,
      status: "in_progress",
      createdAt,
      completedAt: null,
    })
    .run();

  return id;
}

export function listTestsForSession(sessionId: string) {
  const records = db
    .select()
    .from(tests)
    .where(eq(tests.sessionId, sessionId))
    .orderBy(desc(tests.createdAt))
    .all();

  return records.map((record) => ({
    id: record.id,
    status: record.status,
    totalRounds: record.totalRounds,
    completedRounds:
      record.status === "completed" ? record.totalRounds : Math.max(record.currentRound - 1, 0),
    createdAt: record.createdAt,
  })) satisfies TestSummary[];
}

export function getTestForSession(testId: string, sessionId: string) {
  return (
    db
      .select()
      .from(tests)
      .where(and(eq(tests.id, testId), eq(tests.sessionId, sessionId)))
      .get() ?? null
  );
}

export function getRoundForTest(testId: string, roundNumber: number) {
  return (
    db
      .select()
      .from(rounds)
      .where(and(eq(rounds.testId, testId), eq(rounds.roundNumber, roundNumber)))
      .get() ?? null
  );
}

export function getRoundsForTest(testId: string) {
  return db
    .select()
    .from(rounds)
    .where(eq(rounds.testId, testId))
    .orderBy(asc(rounds.roundNumber))
    .all();
}

export function getResolvedModels(roundNumber: number) {
  const [firstKey, secondKey] = getRoundPair(roundNumber);

  return [
    { key: firstKey, ...getModelConfig(firstKey) },
    { key: secondKey, ...getModelConfig(secondKey) },
  ] as const;
}

export function randomizeSlots(roundNumber: number) {
  const resolved = getResolvedModels(roundNumber);
  const randomized = Math.random() < 0.5 ? resolved : [resolved[1], resolved[0]];

  return {
    slotA: randomized[0],
    slotB: randomized[1],
  };
}

export function upsertGeneratingRound(params: {
  testId: string;
  roundNumber: number;
  prompt: string;
  slotAModelKey: ModelKey;
  slotBModelKey: ModelKey;
}) {
  const existingRound = getRoundForTest(params.testId, params.roundNumber);
  const now = new Date().toISOString();

  if (existingRound) {
    db.update(rounds)
      .set({
        status: "generating",
        prompt: params.prompt,
        slotAModelKey: params.slotAModelKey,
        slotBModelKey: params.slotBModelKey,
        slotAResponse: null,
        slotBResponse: null,
        selectedSide: null,
        strength: null,
        selectedModelKey: null,
        errorMessage: null,
        votedAt: null,
      })
      .where(eq(rounds.id, existingRound.id))
      .run();

    return existingRound.id;
  }

  const id = randomUUID();

  db.insert(rounds)
    .values({
      id,
      testId: params.testId,
      roundNumber: params.roundNumber,
      status: "generating",
      prompt: params.prompt,
      slotAModelKey: params.slotAModelKey,
      slotBModelKey: params.slotBModelKey,
      slotAResponse: null,
      slotBResponse: null,
      selectedSide: null,
      strength: null,
      selectedModelKey: null,
      errorMessage: null,
      createdAt: now,
      votedAt: null,
    })
    .run();

  return id;
}

export function markRoundReady(roundId: string, slotAResponse: string, slotBResponse: string) {
  db.update(rounds)
    .set({
      status: "ready",
      slotAResponse,
      slotBResponse,
      errorMessage: null,
    })
    .where(eq(rounds.id, roundId))
    .run();
}

export function updateRoundResponses(roundId: string, slotAResponse: string | null, slotBResponse: string | null) {
  db.update(rounds)
    .set({
      ...(slotAResponse !== null ? { slotAResponse } : {}),
      ...(slotBResponse !== null ? { slotBResponse } : {}),
    })
    .where(eq(rounds.id, roundId))
    .run();
}

export function markRoundError(roundId: string, message: string) {
  db.update(rounds)
    .set({
      status: "error",
      errorMessage: message,
      slotAResponse: null,
      slotBResponse: null,
    })
    .where(eq(rounds.id, roundId))
    .run();
}

export function mapVoteValue(rawValue: number) {
  const clamped = Math.max(-100, Math.min(100, Math.round(rawValue)));

  if (Math.abs(clamped) <= appConfig.vote.tieSnapThreshold) {
    return {
      selectedSide: "tie",
      strength: 0,
    } satisfies VoteSelection;
  }

  return {
    selectedSide: clamped < 0 ? "A" : "B",
    strength: Math.abs(clamped),
  } satisfies VoteSelection;
}

export function selectedModelKeyForVote(round: RoundRecord, vote: VoteSelection) {
  if (vote.selectedSide === "tie") {
    return null;
  }

  return vote.selectedSide === "A" ? round.slotAModelKey : round.slotBModelKey;
}

export function saveVoteAndAdvance(testId: string, round: RoundRecord, vote: VoteSelection) {
  const test = db.select().from(tests).where(eq(tests.id, testId)).get();

  if (!test) {
    throw new Error("Test not found.");
  }

  const now = new Date().toISOString();

  db.transaction((tx) => {
    tx.update(rounds)
      .set({
        status: "voted",
        selectedSide: vote.selectedSide,
        strength: vote.strength,
        selectedModelKey: selectedModelKeyForVote(round, vote),
        votedAt: now,
      })
      .where(eq(rounds.id, round.id))
      .run();

    if (round.roundNumber >= test.totalRounds) {
      tx.update(tests)
        .set({
          status: "completed",
          currentRound: test.totalRounds,
          completedAt: now,
        })
        .where(eq(tests.id, testId))
        .run();
      return;
    }

    tx.update(tests)
      .set({
        currentRound: round.roundNumber + 1,
      })
      .where(eq(tests.id, testId))
      .run();
  });

  return round.roundNumber >= test.totalRounds;
}

export function getModelLabel(modelKey?: string | null) {
  if (!modelKey) {
    return null;
  }

  return appConfig.models[modelKey as ModelKey]?.label ?? modelKey;
}
