# LLM Blind Test

Minimal password-protected A/B testing for LLM responses.

## Features

- Shared password gate
- Multi-round tests with stateful URLs at `/test/{id}` and `/results/{id}`
- OpenRouter backend for model calls
- SQLite persistence for tests, prompts, responses, and votes
- Per-round model randomization between blind slots `A` and `B`
- Configurable round count and curveball round overrides
- Compact accordion results view with full revealed responses

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy the environment file and fill in your secrets:

```bash
cp .env.example .env.local
```

3. Review `src/config/app-config.ts` and set:

- `roundsPerTest`
- `defaultPair`
- `roundOverrides`
- each model's OpenRouter identifier and label

4. Start the app:

```bash
npm run dev
```

## Configuring Models

Model configuration lives in `src/config/app-config.ts`.

Default pair:

```ts
defaultPair: ["claude", "gpt"] as const,
```

Curveball round override example:

```ts
roundOverrides: {
  3: ["gemini", "gpt"],
  7: ["claude", "gemini"],
},
```

Every round still randomizes which actual model is shown as `A` or `B`.

## Notes

- The SQLite database defaults to `./data/blind-test.sqlite`
- Tests are scoped to the current browser session cookie
- Results reveal the real model identities only on the results page
