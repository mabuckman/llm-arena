import Link from "next/link";

import { StartTestForm } from "@/components/start-test-form";
import { appConfig } from "@/src/config/app-config";
import { formatTimestamp } from "@/src/lib/format";
import { requireSessionId } from "@/src/lib/session";
import { listTestsForSession } from "@/src/lib/test-store";

export default async function HomePage() {
  const sessionId = await requireSessionId();
  const tests = listTestsForSession(sessionId);

  return (
    <main className="pageContainer stackLarge">
      <section className="panel heroPanel stackLarge">
        <div className="stack">
          <span className="eyebrow">LLM Blind Test</span>
          <h1 className="pageTitle">Compare two hidden models over {appConfig.roundsPerTest} rounds.</h1>
          <p className="pageSubtitle">
            Each round uses the same prompt for both models, randomizes which one becomes A or B, and
            saves your slider vote for later reveal.
          </p>
        </div>
        <StartTestForm />
      </section>

      <section className="panel stack">
        <div className="sectionHeaderRow">
          <div>
            <h2 className="sectionTitle">Recent tests</h2>
            <p className="sectionText">Resume in-progress tests or open completed results.</p>
          </div>
        </div>

        {tests.length === 0 ? (
          <p className="emptyState">No tests yet. Start one when you are ready.</p>
        ) : (
          <div className="compactList">
            {tests.map((test) => {
              const href = test.status === "completed" ? `/results/${test.id}` : `/test/${test.id}`;

              return (
                <Link className="compactRow" href={href} key={test.id}>
                  <div className="compactPrimary">
                    <strong>{test.status === "completed" ? "Completed test" : "In progress"}</strong>
                    <span className="mutedText">{formatTimestamp(test.createdAt)}</span>
                  </div>
                  <div className="compactMeta">
                    <span>
                      {test.completedRounds}/{test.totalRounds} rounds
                    </span>
                    <span className="linkText">Open</span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
