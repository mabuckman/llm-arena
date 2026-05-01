import Link from "next/link";
import { notFound } from "next/navigation";

import { MarkdownResponse } from "@/components/markdown-response";
import { formatTimestamp, truncateText } from "@/src/lib/format";
import { requireSessionId } from "@/src/lib/session";
import { getModelLabel, getRoundsForTest, getTestForSession } from "@/src/lib/test-store";

function summarizeVote(selectedSide?: string | null, strength?: number | null, selectedModelKey?: string | null) {
  if (!selectedSide) {
    return "No vote recorded yet";
  }

  if (selectedSide === "tie") {
    return "Tie";
  }

  return `Voted for ${getModelLabel(selectedModelKey)} (${strength ?? 0})`;
}

function summarizeModelVotes(
  rounds: Array<{
    slotAModelKey: string;
    slotBModelKey: string;
    selectedModelKey: string | null;
  }>,
) {
  const uniqueModelKeys = new Set<string>();
  const voteCounts = new Map<string, number>();

  for (const round of rounds) {
    uniqueModelKeys.add(round.slotAModelKey);
    uniqueModelKeys.add(round.slotBModelKey);

    if (round.selectedModelKey) {
      voteCounts.set(round.selectedModelKey, (voteCounts.get(round.selectedModelKey) ?? 0) + 1);
    }
  }

  return Array.from(uniqueModelKeys)
    .map((modelKey) => ({
      modelKey,
      label: getModelLabel(modelKey) ?? modelKey,
      votes: voteCounts.get(modelKey) ?? 0,
    }))
    .sort((left, right) => right.votes - left.votes || left.label.localeCompare(right.label));
}

export default async function ResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const sessionId = await requireSessionId();
  const { id } = await params;
  const test = getTestForSession(id, sessionId);

  if (!test) {
    notFound();
  }

  const rounds = getRoundsForTest(id);
  const modelSummaries = summarizeModelVotes(rounds);

  return (
    <main className="pageContainer stackLarge">
      <section className="panel stackLarge">
        <div className="sectionHeaderRow">
          <div className="stackSmall">
            <span className="eyebrow">Results</span>
            <h1 className="pageTitle">Test {id.slice(0, 8)}</h1>
            <p className="pageSubtitle">
              {test.status === "completed"
                ? `Completed ${formatTimestamp(test.completedAt) ?? "recently"}.`
                : `Still in progress: ${Math.max(test.currentRound - 1, 0)} of ${test.totalRounds} rounds voted.`}
            </p>
          </div>
          <div className="actionsRow">
            {test.status !== "completed" ? (
              <Link className="secondaryLink" href={`/test/${id}`}>
                Continue test
              </Link>
            ) : null}
            <Link className="secondaryLink" href="/">
              Back home
            </Link>
          </div>
        </div>
      </section>

      {modelSummaries.length > 0 ? (
        <section className="panel stack">
          <h2 className="sectionTitle">Vote summary</h2>
          <div className="summaryGrid">
            {modelSummaries.map((summary) => (
              <div className="metaCard" key={summary.modelKey}>
                <span className="metaLabel">Model</span>
                <strong>{summary.label}</strong>
                <span className="mutedText">{summary.votes} votes</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="stack">
        {rounds.length === 0 ? (
          <section className="panel">
            <p className="emptyState">No rounds have been generated yet.</p>
          </section>
        ) : (
          rounds.map((round) => (
            <details className="accordionItem" key={round.id}>
              <summary className="accordionSummary">
                <div className="accordionHeading">
                  <strong>Round {round.roundNumber}</strong>
                  <span className="mutedText">{truncateText(round.prompt, 100)}</span>
                </div>
                <div className="accordionMeta">
                  <span>{summarizeVote(round.selectedSide, round.strength, round.selectedModelKey)}</span>
                  <span className="mutedText">{formatTimestamp(round.createdAt)}</span>
                </div>
              </summary>

              <div className="accordionBody stackLarge">
                <section className="stackSmall">
                  <h2 className="sectionTitle">Prompt</h2>
                  <div className="contentBlock">{round.prompt}</div>
                </section>

                <section className="responseGrid">
                  <article className="panel responsePanel stack">
                    <div className="responseHeader">
                      <span className="responseBadge responseBadgeA">A</span>
                      <span className="mutedText">{getModelLabel(round.slotAModelKey)}</span>
                    </div>
                    <div className="responseBody">
                      <MarkdownResponse content={round.slotAResponse ?? "No response saved."} />
                    </div>
                  </article>

                  <article className="panel responsePanel stack">
                    <div className="responseHeader">
                      <span className="responseBadge responseBadgeB">B</span>
                      <span className="mutedText">{getModelLabel(round.slotBModelKey)}</span>
                    </div>
                    <div className="responseBody">
                      <MarkdownResponse content={round.slotBResponse ?? "No response saved."} />
                    </div>
                  </article>
                </section>

                <section className="resultsMetaGrid">
                  <div className="metaCard">
                    <span className="metaLabel">Vote</span>
                    <strong>{round.selectedSide === "tie" ? "Tie" : round.selectedSide ?? "Pending"}</strong>
                  </div>
                  <div className="metaCard">
                    <span className="metaLabel">Strength</span>
                    <strong>{round.strength ?? 0}</strong>
                  </div>
                  <div className="metaCard">
                    <span className="metaLabel">Selected model</span>
                    <strong>{getModelLabel(round.selectedModelKey) ?? "Tie / none"}</strong>
                  </div>
                </section>
              </div>
            </details>
          ))
        )}
      </section>
    </main>
  );
}
