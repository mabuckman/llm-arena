import { getOpenRouterApiKey, getAppUrl } from "@/src/lib/env";

const SYSTEM_PROMPT = `When asked to generate code, you should *only* return the source code in markdown format`;

type OpenRouterRequest = {
  model: string;
  prompt: string;
  temperature?: number;
  maxTokens?: number;
};

type StreamChunk = {
  choices?: Array<{
    delta?: {
      content?: string | OpenRouterContentPart[];
    };
  }>;
  error?: {
    message?: string;
  };
};

type OpenRouterContentPart = {
  type?: string;
  text?: string;
};

type OpenRouterResponse = {
  choices?: Array<{
    message?: {
      content?: string | OpenRouterContentPart[];
    };
  }>;
  error?: {
    message?: string;
  };
};

function extractContent(content?: string | OpenRouterContentPart[]) {
  if (typeof content === "string") {
    return content.trim();
  }

  if (!Array.isArray(content)) {
    return "";
  }

  return content
    .map((part) => {
      if (typeof part === "string") {
        return part;
      }

      if (part.type === "text" && part.text) {
        return part.text;
      }

      return "";
    })
    .join("\n")
    .trim();
}

function extractChunkContent(content?: string | OpenRouterContentPart[]) {
  if (typeof content === "string") {
    return content;
  }

  if (!Array.isArray(content)) {
    return "";
  }

  return content
    .map((part) => {
      if (typeof part === "string") {
        return part;
      }

      if (part.type === "text" && part.text) {
        return part.text;
      }

      return "";
    })
    .join("");
}

function buildRequestBody({ model, prompt, temperature, maxTokens }: OpenRouterRequest, stream: boolean) {
  return JSON.stringify({
    model,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: prompt },
    ],
    stream,
    ...(typeof temperature === "number" ? { temperature } : {}),
    ...(typeof maxTokens === "number" ? { max_tokens: maxTokens } : {}),
  });
}

function createOpenRouterRequest(body: string) {
  return fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${getOpenRouterApiKey()}`,
      "Content-Type": "application/json",
      ...(getAppUrl() ? { "HTTP-Referer": getAppUrl() as string } : {}),
      "X-Title": "LLM Blind Test",
    },
    body,
    cache: "no-store",
  });
}

export async function generateModelResponse({
  model,
  prompt,
  temperature,
  maxTokens,
}: OpenRouterRequest) {
  const response = await createOpenRouterRequest(
    buildRequestBody({ model, prompt, temperature, maxTokens }, false),
  );

  const data = (await response.json()) as OpenRouterResponse;

  if (!response.ok) {
    throw new Error(data.error?.message ?? "OpenRouter request failed.");
  }

  const content = extractContent(data.choices?.[0]?.message?.content);

  if (!content) {
    throw new Error("The model returned an empty response.");
  }

  return content;
}

export async function streamModelResponse(
  { model, prompt, temperature, maxTokens }: OpenRouterRequest,
  onChunk: (text: string) => void,
) {
  const response = await createOpenRouterRequest(
    buildRequestBody({ model, prompt, temperature, maxTokens }, true),
  );

  if (!response.ok) {
    const data = (await response.json()) as OpenRouterResponse;
    throw new Error(data.error?.message ?? "OpenRouter request failed.");
  }

  if (!response.body) {
    throw new Error("Streaming response body was missing.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  const flushLine = (line: string) => {
    const trimmed = line.trim();

    if (!trimmed.startsWith("data:")) {
      return false;
    }

    const data = trimmed.slice(5).trim();

    if (!data) {
      return false;
    }

    if (data === "[DONE]") {
      return true;
    }

    const chunk = JSON.parse(data) as StreamChunk;

    if (chunk.error?.message) {
      throw new Error(chunk.error.message);
    }

    const text = extractChunkContent(chunk.choices?.[0]?.delta?.content);

    if (text) {
      onChunk(text);
    }

    return false;
  };

  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });

    let newlineIndex = buffer.indexOf("\n");

    while (newlineIndex >= 0) {
      const line = buffer.slice(0, newlineIndex);
      buffer = buffer.slice(newlineIndex + 1);

      if (flushLine(line)) {
        return;
      }

      newlineIndex = buffer.indexOf("\n");
    }

    if (done) {
      if (buffer.trim()) {
        flushLine(buffer);
      }

      return;
    }
  }
}
