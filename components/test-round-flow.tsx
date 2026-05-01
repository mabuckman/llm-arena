'use client';

import { startTransition, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";

import { MarkdownResponse } from "@/components/markdown-response";
import { VoteForm } from "@/components/vote-form";

type RoundState = {
  id: string;
  status: "generating" | "ready" | "voted" | "error";
  prompt: string;
  slotAResponse: string | null;
  slotBResponse: string | null;
  errorMessage: string | null;
};

type StreamEvent =
  | { type: "meta"; roundId: string }
  | { type: "chunk"; slot: "A" | "B"; text: string }
  | { type: "status"; slot: "A" | "B"; status: "complete" }
  | { type: "ready" }
  | { type: "error"; message: string };

type FlowState = {
  roundId: string | null;
  status: "idle" | "generating" | "ready" | "error";
  prompt: string;
  slotAResponse: string;
  slotBResponse: string;
  slotAComplete: boolean;
  slotBComplete: boolean;
  errorMessage: string | null;
};

type TestRoundFlowProps = {
  testId: string;
  roundNumber: number;
  initialRound: RoundState | null;
  initialErrorMessage?: string | null;
};

function createFlowState(initialRound: RoundState | null, initialErrorMessage?: string | null): FlowState {
  if (!initialRound) {
    return {
      roundId: null,
      status: "idle",
      prompt: "",
      slotAResponse: "",
      slotBResponse: "",
      slotAComplete: false,
      slotBComplete: false,
      errorMessage: initialErrorMessage ?? null,
    };
  }

  return {
    roundId: initialRound.id,
    status: initialRound.status === "voted" ? "ready" : initialRound.status,
    prompt: initialRound.prompt,
    slotAResponse: initialRound.slotAResponse ?? "",
    slotBResponse: initialRound.slotBResponse ?? "",
    slotAComplete: initialRound.status === "ready" || initialRound.status === "voted",
    slotBComplete: initialRound.status === "ready" || initialRound.status === "voted",
    errorMessage: initialRound.errorMessage ?? initialErrorMessage ?? null,
  };
}

function parseSseChunk(buffer: string) {
  const blocks = buffer.split("\n\n");
  const remainder = blocks.pop() ?? "";
  const events: StreamEvent[] = [];

  for (const block of blocks) {
    const trimmedBlock = block.trim();

    if (!trimmedBlock || trimmedBlock.startsWith(":")) {
      continue;
    }

    const lines = trimmedBlock.split("\n");
    const eventLine = lines.find((line) => line.startsWith("event:"));
    const dataLines = lines.filter((line) => line.startsWith("data:"));
    const eventName = eventLine?.slice(6).trim();
    const dataText = dataLines.map((line) => line.slice(5).trim()).join("\n");

    if (!eventName) {
      continue;
    }

    if (eventName === "ready") {
      events.push({ type: "ready" });
      continue;
    }

    if (!dataText) {
      continue;
    }

    const parsed = JSON.parse(dataText) as Record<string, unknown>;

    if (eventName === "meta" && typeof parsed.roundId === "string") {
      events.push({ type: "meta", roundId: parsed.roundId });
      continue;
    }

    if (
      eventName === "chunk" &&
      (parsed.slot === "A" || parsed.slot === "B") &&
      typeof parsed.text === "string"
    ) {
      events.push({ type: "chunk", slot: parsed.slot, text: parsed.text });
      continue;
    }

    if (
      eventName === "status" &&
      (parsed.slot === "A" || parsed.slot === "B") &&
      parsed.status === "complete"
    ) {
      events.push({ type: "status", slot: parsed.slot, status: "complete" });
      continue;
    }

    if (eventName === "error" && typeof parsed.message === "string") {
      events.push({ type: "error", message: parsed.message });
    }
  }

  return { events, remainder };
}

function ResponsePanel({
  slot,
  response,
}: {
  slot: "A" | "B";
  response: string;
}) {
  return (
    <article className="panel responsePanel stack">
      <div className="responseHeader">
        <span className={`responseBadge ${slot === "A" ? "responseBadgeA" : "responseBadgeB"}`}>{slot}</span>
        <span className="mutedText">Blind response</span>
      </div>
      <div className="responseBody">
        {response ? <MarkdownResponse content={response} /> : ""}
      </div>
    </article>
  );
}

export function TestRoundFlow({ testId, roundNumber, initialRound, initialErrorMessage }: TestRoundFlowProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [flowState, setFlowState] = useState(() => createFlowState(initialRound, initialErrorMessage));

  function handlePromptKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) {
      return;
    }

    event.preventDefault();
    formRef.current?.requestSubmit();
  }

  async function streamResponses(prompt: string) {
    try {
      const response = await fetch(`/api/tests/${testId}/round/stream`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ prompt, roundNumber }),
      });

      if (!response.ok || !response.body) {
        let message = "Unable to generate both responses.";

        try {
          const data = (await response.json()) as { error?: string };
          message = data.error ?? message;
        } catch {
          // Keep the fallback message.
        }

        setFlowState((current) => ({ ...current, status: "error", errorMessage: message }));
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });

        const parsed = parseSseChunk(buffer);
        buffer = parsed.remainder;

        for (const event of parsed.events) {
          if (event.type === "meta") {
            setFlowState((current) => ({ ...current, roundId: event.roundId }));
            continue;
          }

          if (event.type === "chunk") {
            setFlowState((current) => ({
              ...current,
              status: "generating",
              slotAResponse:
                event.slot === "A" ? `${current.slotAResponse}${event.text}` : current.slotAResponse,
              slotBResponse:
                event.slot === "B" ? `${current.slotBResponse}${event.text}` : current.slotBResponse,
            }));
            continue;
          }

          if (event.type === "status") {
            setFlowState((current) => ({
              ...current,
              slotAComplete: event.slot === "A" ? true : current.slotAComplete,
              slotBComplete: event.slot === "B" ? true : current.slotBComplete,
            }));
            continue;
          }

          if (event.type === "ready") {
            setFlowState((current) => ({ ...current, status: "ready", errorMessage: null }));
            startTransition(() => router.refresh());
            continue;
          }

          setFlowState((current) => ({
            ...current,
            status: "error",
            errorMessage: event.message,
          }));
          startTransition(() => router.refresh());
        }

        if (done) {
          if (buffer.trim()) {
            const finalParsed = parseSseChunk(`${buffer}\n\n`);

            for (const event of finalParsed.events) {
              if (event.type === "ready") {
                setFlowState((current) => ({ ...current, status: "ready", errorMessage: null }));
                startTransition(() => router.refresh());
              }
            }
          }

          return;
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to generate both responses.";
      setFlowState((current) => ({ ...current, status: "error", errorMessage: message }));
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const prompt = String(formData.get("prompt") ?? "").trim();

    if (!prompt) {
      setFlowState((current) => ({ ...current, errorMessage: "Enter a prompt before generating responses." }));
      return;
    }

    if (prompt.length > 8000) {
      setFlowState((current) => ({ ...current, errorMessage: "Keep the prompt under 8,000 characters." }));
      return;
    }

    setFlowState({
      roundId: null,
      status: "generating",
      prompt,
      slotAResponse: "",
      slotBResponse: "",
      slotAComplete: false,
      slotBComplete: false,
      errorMessage: null,
    });

    window.setTimeout(() => {
      void streamResponses(prompt);
    }, 0);
  }

  const canVote = flowState.status === "ready" && flowState.roundId;
  const showPrompt = flowState.status === "generating" || flowState.status === "ready";
  const showResponses = flowState.status === "ready";

  return (
    <div className="stackLarge">
      {(flowState.status === "idle" || flowState.status === "error") && !showPrompt ? (
        <section className="panel stackLarge">
          <h2 className="sectionTitle">
            {flowState.status === "error" ? "This round needs a retry" : "Write the prompt for this round"}
          </h2>
          <form className="stackLarge" onSubmit={handleSubmit} ref={formRef}>
            <div className="field">
              <label className="label" htmlFor="prompt">
                Prompt
              </label>
              <textarea
                className="textarea"
                defaultValue={flowState.prompt}
                id="prompt"
                name="prompt"
                onKeyDown={handlePromptKeyDown}
                placeholder="Ask both models the same thing."
                required
                rows={8}
              />
            </div>

            {flowState.errorMessage ? <p className="errorText">{flowState.errorMessage}</p> : null}

            <button className="primaryButton" type="submit">
              Generate responses
            </button>
          </form>
        </section>
      ) : null}

      {showPrompt ? (
        <>
          <section className="panel stackSmall">
            <h2 className="sectionTitle">Prompt</h2>
            <div className="contentBlock">{flowState.prompt}</div>
          </section>

          {flowState.status === "generating" ? (
            <section className="panel loadingPanel stack">
              <div className="spinner" aria-hidden="true" />
              <div className="stackSmall">
                <h2 className="sectionTitle">Generating responses</h2>
                <p className="sectionText">Waiting for both responses to finish.</p>
              </div>
            </section>
          ) : null}

          {showResponses ? (
            <section className="responseGrid">
              <ResponsePanel response={flowState.slotAResponse} slot="A" />
              <ResponsePanel response={flowState.slotBResponse} slot="B" />
            </section>
          ) : null}

          {canVote && flowState.roundId ? (
            <section className="panel stackLarge">
              <div className="stackSmall">
                <h2 className="sectionTitle">Vote on this round</h2>
                <p className="sectionText">
                  Center is a tie. Move farther from center to show stronger preference.
                </p>
              </div>
              <VoteForm roundId={flowState.roundId} testId={testId} />
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
