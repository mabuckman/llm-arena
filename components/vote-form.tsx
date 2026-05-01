'use client';

import { useState, type CSSProperties } from "react";

import { submitVoteAction } from "@/app/actions";
import { appConfig } from "@/src/config/app-config";

import { SubmitButton } from "@/components/submit-button";

type VoteFormProps = {
  testId: string;
  roundId: string;
};

function normalizeValue(value: number) {
  return Math.abs(value) <= appConfig.vote.tieSnapThreshold ? 0 : value;
}

export function VoteForm({ testId, roundId }: VoteFormProps) {
  const [value, setValue] = useState(0);
  const normalized = normalizeValue(value);
  const side = normalized < 0 ? "A" : normalized > 0 ? "B" : "tie";
  const strength = Math.abs(normalized);
  const aScore = side === "A" ? strength : 0;
  const bScore = side === "B" ? strength : 0;
  const summary = side === "tie" ? "Tie" : `${side}: ${strength}`;
  const color = side === "A" ? "#2f9e44" : side === "B" ? "#1c7ed6" : "#8f9aae";
  const width = `${strength / 2}%`;
  const fillStyle =
    side === "A"
      ? { left: `calc(50% - ${width})`, width, background: color }
      : side === "B"
        ? { left: "50%", width, background: color }
        : { left: "50%", width: "0%", background: color };

  return (
    <form action={submitVoteAction} className="stackLarge">
      <input name="testId" type="hidden" value={testId} />
      <input name="roundId" type="hidden" value={roundId} />
      <input name="voteValue" type="hidden" value={String(normalized)} />

      <div className="voteReadout">
        <div className="voteReadoutSide voteReadoutSideA">
          <span className="voteSlotLabel">A</span>
          <strong>{aScore}</strong>
        </div>
        <div className="voteSummary">{summary}</div>
        <div className="voteReadoutSide voteReadoutSideB">
          <span className="voteSlotLabel">B</span>
          <strong>{bScore}</strong>
        </div>
      </div>

      <div className="voteControl">
        <div className="voteTrackBase" />
        <div className="voteTrackFill" style={fillStyle} />
        <input
          aria-label="Vote for A, tie, or B"
          className="voteSlider"
          max={100}
          min={-100}
          name="visibleVoteValue"
          onChange={(event) => setValue(normalizeValue(Number(event.target.value)))}
          step={1}
          style={{ "--vote-color": color } as CSSProperties}
          type="range"
          value={value}
        />
      </div>

      <div className="voteLabels">
        <span>A</span>
        <span>Tie</span>
        <span>B</span>
      </div>

      <SubmitButton className="primaryButton" idleLabel="Submit vote" pendingLabel="Saving vote…" />
    </form>
  );
}
