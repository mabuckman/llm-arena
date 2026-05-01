'use client';

import { startTestAction } from "@/app/actions";

import { SubmitButton } from "@/components/submit-button";

export function StartTestForm() {
  return (
    <form action={startTestAction}>
      <SubmitButton className="primaryButton" idleLabel="Start test" pendingLabel="Creating test…" />
    </form>
  );
}
