import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { TestRoundFlow } from "@/components/test-round-flow";
import { appConfig } from "@/src/config/app-config";
import { formatTimestamp } from "@/src/lib/format";
import { requireSessionId } from "@/src/lib/session";
import { getModelLabel, getRoundForTest, getTestForSession } from "@/src/lib/test-store";

function getPageErrorMessage(error?: string | string[]) {
  if (error === "missing-prompt") {
    return "Enter a prompt before generating responses.";
  }

  if (error === "prompt-too-long") {
    return "Keep the prompt under 8,000 characters.";
  }

  return null;
}

export default async function TestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const sessionId = await requireSessionId();
  const { id } = await params;
  const test = getTestForSession(id, sessionId);

  if (!test) {
    notFound();
  }

  if (test.status === "completed") {
    redirect(`/results/${id}`);
  }

  const currentRound = getRoundForTest(id, test.currentRound);
  const errorMessage = getPageErrorMessage((await searchParams).error);

  return (
    <main className="pageContainer stackLarge">
      <section className="panel stackLarge">
        <div className="sectionHeaderRow">
          <div className="stackSmall">
            <span className="eyebrow">Test {id.slice(0, 8)}</span>
            <h1 className="pageTitle">
              Round {test.currentRound} of {appConfig.roundsPerTest}
            </h1>
          </div>
          <Link className="secondaryLink" href="/">
            Home
          </Link>
        </div>

        <div className="progressBar" role="presentation">
          <div
            className="progressFill"
            style={{ width: `${((test.currentRound - 1) / test.totalRounds) * 100}%` }}
          />
        </div>

        <p className="sectionText">
          Enter one prompt, read the two blind answers, drag the vote slider toward A or B, and the next
          round will start automatically after you submit.
        </p>

        {errorMessage ? <p className="errorText">{errorMessage}</p> : null}
      </section>

      {currentRound?.status !== "voted" ? (
        <TestRoundFlow
          initialErrorMessage={errorMessage}
          initialRound={
            currentRound
              ? {
                  id: currentRound.id,
                  status: currentRound.status,
                  prompt: currentRound.prompt,
                  slotAResponse: currentRound.slotAResponse,
                  slotBResponse: currentRound.slotBResponse,
                  errorMessage: currentRound.errorMessage,
                }
              : null
          }
          roundNumber={test.currentRound}
          testId={id}
        />
      ) : null}

      {currentRound?.status === "voted" ? (
        <section className="panel stack">
          <h2 className="sectionTitle">Vote saved</h2>
          <p className="sectionText">This round was saved at {formatTimestamp(currentRound.votedAt) ?? "just now"}.</p>
          <p className="mutedText">
            You picked {currentRound.selectedSide === "tie" ? "a tie" : getModelLabel(currentRound.selectedModelKey)}.
          </p>
        </section>
      ) : null}
    </main>
  );
}
