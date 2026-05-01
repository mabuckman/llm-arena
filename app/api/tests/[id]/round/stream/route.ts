import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { streamModelResponse } from "@/src/lib/openrouter";
import { getSessionId } from "@/src/lib/session";
import {
  getTestForSession,
  markRoundError,
  markRoundReady,
  randomizeSlots,
  updateRoundResponses,
  upsertGeneratingRound,
} from "@/src/lib/test-store";

type RequestPayload = {
  prompt?: string;
  roundNumber?: number;
};

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function encodeSseBlock(event: string, data?: unknown) {
  if (typeof data === "undefined") {
    return new TextEncoder().encode(`event: ${event}\n\n`);
  }

  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const sessionId = await getSessionId();

  if (!sessionId) {
    return jsonError("Unauthorized.", 401);
  }

  const { id } = await context.params;
  const body = (await request.json()) as RequestPayload;
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  const roundNumber = Number(body.roundNumber);

  if (!prompt) {
    return jsonError("Enter a prompt before generating responses.", 400);
  }

  if (!Number.isInteger(roundNumber) || roundNumber < 1) {
    return jsonError("Round number is invalid.", 400);
  }

  if (prompt.length > 8000) {
    return jsonError("Keep the prompt under 8,000 characters.", 400);
  }

  const test = getTestForSession(id, sessionId);

  if (!test) {
    return jsonError("Test not found.", 404);
  }

  if (test.status === "completed") {
    return jsonError("This test is already complete.", 409);
  }

  if (test.currentRound !== roundNumber) {
    return jsonError("This test is on a different round now.", 409);
  }

  const { slotA, slotB } = randomizeSlots(roundNumber);
  const roundId = upsertGeneratingRound({
    testId: id,
    roundNumber,
    prompt,
    slotAModelKey: slotA.key,
    slotBModelKey: slotB.key,
  });

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let slotAResponse = "";
      let slotBResponse = "";

      const writeEvent = (event: string, data?: unknown) => {
        controller.enqueue(encodeSseBlock(event, data));
      };

      // Force an early flush so the browser sees the stream immediately.
      controller.enqueue(new TextEncoder().encode(`: ${" ".repeat(2048)}\n\n`));
      writeEvent("meta", { roundId });

      const streamSlot = async (slot: "A" | "B") => {
        const model = slot === "A" ? slotA : slotB;

        await streamModelResponse(
          {
            model: model.openrouterModel,
            prompt,
            temperature: model.temperature,
            maxTokens: model.maxTokens,
          },
          (text) => {
            if (slot === "A") {
              slotAResponse += text;
              updateRoundResponses(roundId, slotAResponse, null);
            } else {
              slotBResponse += text;
              updateRoundResponses(roundId, null, slotBResponse);
            }

            writeEvent("chunk", { slot, text });
          },
        );

        writeEvent("status", { slot, status: "complete" });
      };

      void Promise.allSettled([streamSlot("A"), streamSlot("B")])
        .then((results) => {
          const rejection = results.find(
            (result): result is PromiseRejectedResult => result.status === "rejected",
          );

          if (rejection) {
            const message = rejection.reason instanceof Error
              ? rejection.reason.message
              : "Unable to generate both responses.";

            markRoundError(roundId, message);
            revalidatePath(`/test/${id}`);
            writeEvent("error", { message });
            controller.close();
            return;
          }

          markRoundReady(roundId, slotAResponse, slotBResponse);
          revalidatePath(`/test/${id}`);
          writeEvent("ready");
          controller.close();
        })
        .catch((error) => {
          const message = error instanceof Error ? error.message : "Unable to generate both responses.";
          markRoundError(roundId, message);
          revalidatePath(`/test/${id}`);
          writeEvent("error", { message });
          controller.close();
        });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
