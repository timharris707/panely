export type AIProvider = "anthropic" | "openai" | "google" | "xai";
export type LocalCli = "claude" | "codex" | "gemini" | "grok";

export interface ProviderModel {
  id: string;
  name: string;
  provider: AIProvider;
  model: string;
  costTier: "low" | "medium" | "high";
  default?: boolean;
  routedModel?: string;
  localCli?: LocalCli;
  selectionMode?: "floating" | "pinned";
  requestedSelector?: string;
  defaultThinkingLevel?: "low" | "medium" | "high" | "xhigh" | "max";
  intent?: string;
  thinkingLevels?: Array<"minimal" | "low" | "medium" | "high" | "xhigh" | "max">;
  intendedUse?: string;
}

export const DEFAULT_PROVIDER_MODEL_ID = "claude-frontier";

export const PROVIDERS: ProviderModel[] = [
  {
    id: "claude-frontier",
    name: "Claude Frontier (opus)",
    provider: "anthropic",
    model: "opus",
    requestedSelector: "opus",
    selectionMode: "floating",
    costTier: "high",
    default: true,
    localCli: "claude",
    defaultThinkingLevel: "high",
    intent: "Anthropic's provider-maintained best Opus selector.",
    thinkingLevels: ["low", "medium", "high", "xhigh", "max"],
    intendedUse: "Deep strategy, synthesis, judgment, and high-stakes critique.",
  },
  {
    id: "codex-auto",
    name: "Codex Frontier (auto)",
    provider: "openai",
    model: "auto",
    requestedSelector: "auto",
    selectionMode: "floating",
    costTier: "high",
    localCli: "codex",
    defaultThinkingLevel: "high",
    intent: "OpenAI Codex's runtime-recommended frontier model.",
    thinkingLevels: ["low", "medium", "high", "xhigh"],
    intendedUse: "Software review, product architecture, implementation planning, and broad reasoning.",
  },
  {
    id: "gemini-frontier",
    name: "Gemini Frontier (pro)",
    provider: "google",
    model: "pro",
    requestedSelector: "pro",
    selectionMode: "floating",
    costTier: "high",
    localCli: "gemini",
    defaultThinkingLevel: "high",
    intent: "Google's provider-maintained best Pro selector.",
    thinkingLevels: ["low", "medium", "high"],
    intendedUse: "Large source packets, repository review, and long-context comparison.",
  },
  {
    id: "grok-frontier",
    name: "Grok Frontier (grok-build)",
    provider: "xai",
    model: "grok-build",
    requestedSelector: "grok-build",
    selectionMode: "floating",
    costTier: "high",
    localCli: "grok",
    defaultThinkingLevel: "high",
    intent: "xAI's provider-maintained Grok Build frontier selector.",
    thinkingLevels: ["high"],
    intendedUse: "Adversarial challenge, coding, research synthesis, and independent review.",
  },
  {
    id: "claude-opus",
    name: "Claude Code 4.8",
    provider: "anthropic",
    model: "claude-opus-4-8",
    costTier: "high",
    routedModel: "anthropic/claude-opus-4-8",
    localCli: "claude",
    selectionMode: "pinned",
    intent: "Most capable Claude option for hard reasoning and agentic work.",
    thinkingLevels: ["low", "medium", "high", "max"],
    intendedUse: "Deep strategy, synthesis, judgment, and high-stakes critique.",
  },
  {
    id: "claude-sonnet",
    name: "Claude Sonnet 4.6",
    provider: "anthropic",
    model: "claude-sonnet-4-6",
    costTier: "medium",
    routedModel: "anthropic/claude-sonnet-4-6",
    localCli: "claude",
    selectionMode: "pinned",
    intent: "Deep reasoning, synthesis, and careful critique.",
    thinkingLevels: ["low", "medium", "high", "max"],
    intendedUse: "Balanced analysis, critique, and live moderation.",
  },
  {
    id: "gemini-pro",
    name: "Gemini 3.1 Pro Preview",
    provider: "google",
    model: "gemini-3.1-pro-preview",
    costTier: "medium",
    routedModel: "google/gemini-3.1-pro-preview",
    localCli: "gemini",
    selectionMode: "pinned",
    intent: "Google flagship for long-context analysis, forecasting, and data-heavy review.",
    thinkingLevels: [],
    intendedUse: "Large source packets, repository review, and long-context comparison.",
  },
  {
    id: "gemini-flash",
    name: "Gemini 3.5 Flash",
    provider: "google",
    model: "gemini-3.5-flash",
    costTier: "medium",
    routedModel: "google/gemini-3.5-flash",
    localCli: "gemini",
    selectionMode: "pinned",
    intent: "Google's current Flash frontier model for agentic and coding work.",
    thinkingLevels: [],
    intendedUse: "Large-context coding, agentic loops, repository review, and fast high-quality comparison passes.",
  },
  {
    id: "codex-frontier",
    name: "GPT-5.5",
    provider: "openai",
    model: "gpt-5.5",
    costTier: "high",
    routedModel: "openai/gpt-5.5",
    localCli: "codex",
    selectionMode: "pinned",
    intent: "Coding, product strategy, and broad frontier reasoning.",
    thinkingLevels: ["minimal", "low", "medium", "high", "xhigh", "max"],
    intendedUse: "Software review, product architecture, implementation planning, and broad reasoning.",
  },
];

export function getDefaultProviderModel(): ProviderModel {
  const fallback = PROVIDERS[0];
  return PROVIDERS.find((m) => m.id === DEFAULT_PROVIDER_MODEL_ID) ?? PROVIDERS.find((m) => m.default) ?? fallback;
}

export function getProviderModelById(modelId?: string): ProviderModel {
  if (!modelId) return getDefaultProviderModel();
  return PROVIDERS.find((m) => m.id === modelId) ?? getDefaultProviderModel();
}

export function findProviderModelById(modelId?: string): ProviderModel | undefined {
  return modelId ? PROVIDERS.find((model) => model.id === modelId) : undefined;
}

export function resolveProviderModelId(modelId?: string): string {
  return getProviderModelById(modelId).id;
}
