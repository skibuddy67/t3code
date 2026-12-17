import type { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { resolveModelShortName } from "@t3tools/client-runtime/provider-clients";

export type ModelEsque = {
  slug: string;
  name: string;
  shortName?: string | undefined;
  subProvider?: string | undefined;
  aliases?: ReadonlyArray<string> | undefined;
  isDefault?: boolean | undefined;
  badge?: "new" | undefined;
  isLegacy?: boolean | undefined;
  notice?: string | undefined;
  isUnavailable?: boolean | undefined;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripLeadingQualifier(value: string, qualifier: string | null | undefined): string {
  const trimmedQualifier = qualifier?.trim();
  if (!trimmedQualifier) {
    return value;
  }

  const pattern = new RegExp(`^${escapeRegExp(trimmedQualifier)}(?:\\s*[.:/-]\\s*|\\s+)`, "iu");
  return value.replace(pattern, "").trim() || value;
}

export function getDisplayModelName(
  model: ModelEsque,
  options?: { preferShortName?: boolean },
): string {
  const name = options?.preferShortName && model.shortName ? model.shortName : model.name;
  return stripLeadingQualifier(name, model.subProvider);
}

export function getTriggerDisplayModelName(
  model: ModelEsque,
  driverKind: ProviderDriverKind | null | undefined,
): string {
  const shortName = resolveModelShortName(model, driverKind);
  return getDisplayModelName({ ...model, shortName }, { preferShortName: true });
}

const MODEL_SOURCE_LABELS: Readonly<Record<string, string>> = {
  commandcode: "CommandCode",
  opencode: "OpenCode",
  "opencode-go": "OpenCode Go",
  openrouter: "OpenRouter",
  openai: "OpenAI",
  anthropic: "Anthropic",
  google: "Google",
  xai: "xAI",
  github: "GitHub",
  azure: "Azure",
  bedrock: "Bedrock",
  vertex: "Vertex",
  deepseek: "DeepSeek",
  mistral: "Mistral",
  groq: "Groq",
  together: "Together",
  fireworks: "Fireworks",
  perplexity: "Perplexity",
  cohere: "Cohere",
  ollama: "Ollama",
};

function titleCaseSource(value: string): string {
  return value
    .split(/[-_]+/)
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function getModelSourceLabel(modelSlug: string, providerDisplayName: string): string {
  const slash = modelSlug.indexOf("/");
  const sourceId = (slash > 0 ? modelSlug.slice(0, slash) : modelSlug).trim().toLowerCase();
  if (sourceId.length > 0) {
    const mapped = MODEL_SOURCE_LABELS[sourceId];
    if (mapped) return mapped;
    // Fall back to the slug prefix so provider-specific IDs (opencode-go, openrouter) are recognized.
    if (slash > 0) return titleCaseSource(sourceId);
  }
  const trimmedName = providerDisplayName.trim();
  return trimmedName.length > 0 ? trimmedName : modelSlug;
}
