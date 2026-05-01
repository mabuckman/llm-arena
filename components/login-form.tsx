'use client';

import { loginAction } from "@/app/actions";

import { SubmitButton } from "@/components/submit-button";

type LoginFormProps = {
  errorMessage?: string | null;
};

export function LoginForm({ errorMessage }: LoginFormProps) {
  return (
    <form action={loginAction} className="stack">
      <div className="field">
        <label className="label" htmlFor="password">
          Site password
        </label>
        <input className="input" id="password" name="password" type="password" required />
      </div>
      {errorMessage ? <p className="errorText">{errorMessage}</p> : null}
      <SubmitButton className="primaryButton" idleLabel="Enter site" pendingLabel="Checking…" />
    </form>
  );
}
