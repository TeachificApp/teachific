export type Course360ChatConfiguration = { backend: "openai"; key: string; url: string };

/** Default OpenAI chat model. Override with OPENAI_MODEL in Railway. */
export const COURSE360_DEFAULT_OPENAI_MODEL = "gpt-6-luna";

export function course360ChatUrl(raw: string): string {
  const root = raw.trim().replace(/\/+$/, "");
  if (/\/v1\/chat\/completions$/.test(root)) return root;
  return `${root}${root.endsWith("/v1") ? "" : "/v1"}/chat/completions`;
}

/** OpenAI is the only AI provider. OPENAI_BASE_URL is optional (e.g. an OpenAI-compatible gateway). */
export function resolveCourse360ChatConfiguration(env: Record<string, string | undefined> = process.env): Course360ChatConfiguration | undefined {
  const key = env.OPENAI_API_KEY?.trim();
  if (!key) return undefined;
  return { backend: "openai", key, url: course360ChatUrl(env.OPENAI_BASE_URL?.trim() || env.OPENAI_API_BASE?.trim() || "https://api.openai.com") };
}

export function course360ChatModel(env: Record<string, string | undefined> = process.env): string {
  return env.OPENAI_MODEL?.trim() || COURSE360_DEFAULT_OPENAI_MODEL;
}

/** Root of the OpenAI REST API (…/v1/), for non-chat endpoints such as images and audio. */
export function course360OpenAiApiRoot(env: Record<string, string | undefined> = process.env): string {
  const chat = resolveCourse360ChatConfiguration(env)?.url ?? course360ChatUrl("https://api.openai.com");
  return chat.replace(/chat\/completions$/, "");
}
