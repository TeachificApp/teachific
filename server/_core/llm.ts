/**
 * LLM abstraction layer — OpenAI.
 *
 * Required: OPENAI_API_KEY
 * Optional: OPENAI_MODEL (default: see COURSE360_DEFAULT_OPENAI_MODEL), OPENAI_BASE_URL
 */

import { resolveCourse360ChatConfiguration, course360ChatModel } from "../lib/course360AiProviderConfig";
import { getSafeAiProviderErrorCode, getAiProviderNotFoundHelp, readAiProviderChatResponse } from "../lib/course360AiProviderError";
import { resolveCourse360FileUrlParts } from "../lib/course360AiFileParts";

export type Role = "system" | "user" | "assistant" | "tool" | "function";

export type TextContent = {
  type: "text";
  text: string;
};

export type ImageContent = {
  type: "image_url";
  image_url: {
    url: string;
    detail?: "auto" | "low" | "high";
  };
};

export type FileContent = {
  type: "file_url";
  file_url: {
    url: string;
    mime_type?: "audio/mpeg" | "audio/wav" | "application/pdf" | "audio/mp4" | "video/mp4";
  };
};

export type OpenAiFileContent = {
  type: "file";
  file: { filename: string; file_data: string };
};

export type MessageContent = string | TextContent | ImageContent | FileContent;

export type Message = {
  role: Role;
  content: MessageContent | MessageContent[];
  name?: string;
  tool_call_id?: string;
};

export type Tool = {
  type: "function";
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
};

export type ToolChoicePrimitive = "none" | "auto" | "required";
export type ToolChoiceByName = { name: string };
export type ToolChoiceExplicit = {
  type: "function";
  function: {
    name: string;
  };
};

export type ToolChoice =
  | ToolChoicePrimitive
  | ToolChoiceByName
  | ToolChoiceExplicit;

export type InvokeParams = {
  messages: Message[];
  tools?: Tool[];
  toolChoice?: ToolChoice;
  tool_choice?: ToolChoice;
  maxTokens?: number;
  max_tokens?: number;
  outputSchema?: OutputSchema;
  output_schema?: OutputSchema;
  responseFormat?: ResponseFormat;
  response_format?: ResponseFormat;
};

export type ToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};

export type InvokeResult = {
  id: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: Role;
      content: string | Array<TextContent | ImageContent | FileContent>;
      tool_calls?: ToolCall[];
    };
    finish_reason: string | null;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
};

export type JsonSchema = {
  name: string;
  schema: Record<string, unknown>;
  strict?: boolean;
};

export type OutputSchema = JsonSchema;

export type ResponseFormat =
  | { type: "text" }
  | { type: "json_object" }
  | { type: "json_schema"; json_schema: JsonSchema };

// ─── Shared normalizers ───────────────────────────────────────────────────────

const ensureArray = (
  value: MessageContent | MessageContent[]
): MessageContent[] => (Array.isArray(value) ? value : [value]);

const normalizeContentPart = (
  part: MessageContent
): TextContent | ImageContent | OpenAiFileContent => {
  if (typeof part === "string") return { type: "text", text: part };
  if (part.type === "text") return part;
  if (part.type === "image_url") return part;
  if ((part as any).type === "file") return part as unknown as OpenAiFileContent;
  // Unresolved file_url parts (non-PDF) become a text note.
  if (part.type === "file_url") return { type: "text", text: `[File: ${part.file_url.url}]` };
  throw new Error("Unsupported message content part");
};

const normalizeMessage = (message: Message) => {
  const { role, name, tool_call_id } = message;
  if (role === "tool" || role === "function") {
    const content = ensureArray(message.content)
      .map(part => (typeof part === "string" ? part : JSON.stringify(part)))
      .join("\n");
    return { role, name, tool_call_id, content };
  }
  const contentParts = ensureArray(message.content).map(normalizeContentPart);
  if (contentParts.length === 1 && contentParts[0].type === "text") {
    return { role, name, content: contentParts[0].text };
  }
  return { role, name, content: contentParts };
};

const normalizeToolChoice = (
  toolChoice: ToolChoice | undefined,
  tools: Tool[] | undefined
): "none" | "auto" | ToolChoiceExplicit | undefined => {
  if (!toolChoice) return undefined;
  if (toolChoice === "none" || toolChoice === "auto") return toolChoice;
  if (toolChoice === "required") {
    if (!tools || tools.length === 0) throw new Error("tool_choice 'required' requires at least one tool");
    if (tools.length > 1) throw new Error("tool_choice 'required' needs a single tool or explicit name");
    return { type: "function", function: { name: tools[0].function.name } };
  }
  if ("name" in toolChoice) return { type: "function", function: { name: toolChoice.name } };
  return toolChoice;
};

const normalizeResponseFormat = ({
  responseFormat,
  response_format,
  outputSchema,
  output_schema,
}: {
  responseFormat?: ResponseFormat;
  response_format?: ResponseFormat;
  outputSchema?: OutputSchema;
  output_schema?: OutputSchema;
}):
  | { type: "json_schema"; json_schema: JsonSchema }
  | { type: "text" }
  | { type: "json_object" }
  | undefined => {
  const explicitFormat = responseFormat || response_format;
  if (explicitFormat) {
    if (explicitFormat.type === "json_schema" && !explicitFormat.json_schema?.schema) {
      throw new Error("responseFormat json_schema requires a defined schema object");
    }
    return explicitFormat;
  }
  const schema = outputSchema || output_schema;
  if (!schema) return undefined;
  if (!schema.name || !schema.schema) throw new Error("outputSchema requires both name and schema");
  return {
    type: "json_schema",
    json_schema: {
      name: schema.name,
      schema: schema.schema,
      ...(typeof schema.strict === "boolean" ? { strict: schema.strict } : {}),
    },
  };
};

// ─── OpenAI Backend ───────────────────────────────────────────────────────────

const MAX_RETRY_AFTER_MS = 5_000;

function retryDelayMs(response: Response) {
  const seconds = Number(response.headers.get("retry-after"));
  if (!Number.isFinite(seconds) || seconds < 0) return 500;
  return Math.min(Math.round(seconds * 1_000), MAX_RETRY_AFTER_MS);
}

function temporarilyUnavailableError() {
  return new Error("AI generation is temporarily unavailable. Please try again.");
}

async function invokeOpenAI(params: InvokeParams): Promise<InvokeResult> {
  const configuration = resolveCourse360ChatConfiguration();
  if (!configuration) {
    throw new Error("No LLM backend configured. Set OPENAI_API_KEY.");
  }
  const {
    messages, tools, toolChoice, tool_choice,
    outputSchema, output_schema, responseFormat, response_format, maxTokens, max_tokens,
  } = params;

  const resolvedMessages = await resolveCourse360FileUrlParts(messages);
  const payload: Record<string, unknown> = {
    model: course360ChatModel(),
    messages: resolvedMessages.map(normalizeMessage),
    max_completion_tokens: maxTokens ?? max_tokens ?? 16384,
  };
  if (tools && tools.length > 0) payload.tools = tools;
  const normalizedToolChoice = normalizeToolChoice(toolChoice || tool_choice, tools);
  if (normalizedToolChoice) payload.tool_choice = normalizedToolChoice;
  const normalizedResponseFormat = normalizeResponseFormat({ responseFormat, response_format, outputSchema, output_schema });
  if (normalizedResponseFormat) payload.response_format = normalizedResponseFormat;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(configuration.url, {
        method: "POST",
        redirect: "manual",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${configuration.key}`,
        },
        body: JSON.stringify(payload),
      });
    } catch (error) {
      console.warn(`[LLM] OpenAI request failed (${error instanceof Error ? error.name : "unknown error"}).`);
      throw temporarilyUnavailableError();
    }

    if (response.ok) {
      return (await readAiProviderChatResponse(response)) as InvokeResult;
    }

    if (response.status === 404) {
      const code = await getSafeAiProviderErrorCode(response);
      throw new Error(getAiProviderNotFoundHelp(code));
    }

    if (response.status === 429 && attempt === 0) {
      const delay = retryDelayMs(response);
      await response.body?.cancel().catch(() => undefined);
      console.warn("[LLM] OpenAI rate limit received; retrying once.");
      if (delay > 0) await new Promise<void>(resolve => setTimeout(resolve, delay));
      continue;
    }

    // Log only OpenAI's machine-readable error fields, never the body (it can echo prompt content).
    const detail = await response.json().catch(() => null) as { error?: { code?: unknown; param?: unknown; type?: unknown } } | null;
    console.warn(`[LLM] OpenAI request failed with status ${response.status} (code=${String(detail?.error?.code ?? "")}, param=${String(detail?.error?.param ?? "")}).`);
    if (response.status === 429) {
      throw new Error("AI generation is temporarily busy. Please try again shortly.");
    }
    throw temporarilyUnavailableError();
  }

  throw new Error("AI generation is temporarily busy. Please try again shortly.");
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function invokeLLM(params: InvokeParams): Promise<InvokeResult> {
  return invokeOpenAI(params);
}
