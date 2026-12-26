import * as DateTime from "effect/DateTime";
import type { ProviderTurnId } from "@t3tools/contracts/baseSchemas";
import type {
  OrchestrationV2ProviderTurn,
  OrchestrationV2TurnItem,
} from "@t3tools/contracts/orchestrationV2";

export interface TurnTokenStats {
  readonly outputTokens: number | null;
  readonly tokensPerSecond: number | null;
  readonly ttftMs: number | null;
  readonly durationMs: number | null;
  readonly generationMs: number | null;
}

export interface TurnTokenStatsPart {
  readonly key: string;
  readonly label: string;
  readonly text: string;
}

type ProviderTurnStatsSource = Pick<
  OrchestrationV2ProviderTurn,
  "id" | "startedAt" | "completedAt" | "turnTokenUsage" | "tokenUsage"
>;
type TurnItemStatsSource = Pick<
  OrchestrationV2TurnItem,
  "providerTurnId" | "type" | "startedAt" | "completedAt" | "updatedAt"
>;

// OpenCode surfaces text blocks only at completion, so content item windows are flush bursts.
// Generation is therefore total turn time minus the merged windows of non-content items (tool
// execution, waits): the gaps before tool items are the model writing the call. No timestamps:
// omit tok/s rather than guess.
export function buildTurnTokenStatsById(
  turns: ReadonlyArray<ProviderTurnStatsSource>,
  items: ReadonlyArray<TurnItemStatsSource>,
): ReadonlyMap<ProviderTurnId, TurnTokenStats> {
  const itemsByTurn = new Map<
    ProviderTurnId,
    Array<{ readonly type: string; readonly start: number | null; readonly end: number }>
  >();
  for (const item of items) {
    if (item.providerTurnId === null) continue;
    const endSource = item.completedAt ?? item.updatedAt ?? item.startedAt;
    if (endSource === null) continue;
    const entry = {
      type: item.type,
      start: item.startedAt === null ? null : DateTime.toEpochMillis(item.startedAt),
      end: DateTime.toEpochMillis(endSource),
    };
    const turnItems = itemsByTurn.get(item.providerTurnId);
    if (turnItems === undefined) itemsByTurn.set(item.providerTurnId, [entry]);
    else turnItems.push(entry);
  }

  const statsById = new Map<ProviderTurnId, TurnTokenStats>();
  for (const turn of turns) {
    if (turn.turnTokenUsage?.localCommand === true) continue;
    const outputTokens = turn.turnTokenUsage?.outputTokens ?? turn.tokenUsage?.outputTokens ?? null;
    const startedAt = turn.startedAt === null ? null : DateTime.toEpochMillis(turn.startedAt);
    const completedAt = turn.completedAt === null ? null : DateTime.toEpochMillis(turn.completedAt);
    const durationMs =
      startedAt !== null && completedAt !== null && completedAt > startedAt
        ? completedAt - startedAt
        : null;
    const turnItems = itemsByTurn.get(turn.id) ?? [];
    let firstContentAt: number | null = null;
    const excludedIntervals: Array<[number, number]> = [];
    for (const item of turnItems) {
      const isContent = item.type === "assistant_message" || item.type === "reasoning";
      if (isContent) {
        if (item.start !== null && (firstContentAt === null || item.start < firstContentAt))
          firstContentAt = item.start;
      } else if (item.start !== null && startedAt !== null && completedAt !== null) {
        const start = Math.max(item.start, startedAt);
        const end = Math.min(item.end, completedAt);
        if (end > start) excludedIntervals.push([start, end]);
      }
    }
    excludedIntervals.sort((a, b) => a[0] - b[0]);
    // Union of excluded windows, so overlapping tool/wait items are not subtracted twice.
    let excludedMs: number | null = null;
    let mergedStart = 0;
    let mergedEnd = 0;
    let merging = false;
    for (const [start, end] of excludedIntervals) {
      if (!merging) {
        mergedStart = start;
        mergedEnd = end;
        merging = true;
      } else if (start <= mergedEnd) {
        mergedEnd = Math.max(mergedEnd, end);
      } else {
        excludedMs = (excludedMs ?? 0) + (mergedEnd - mergedStart);
        mergedStart = start;
        mergedEnd = end;
      }
    }
    if (merging) excludedMs = (excludedMs ?? 0) + (mergedEnd - mergedStart);
    const generationMs = durationMs === null ? null : Math.max(0, durationMs - (excludedMs ?? 0));
    const ttftMs =
      startedAt !== null && firstContentAt !== null && firstContentAt >= startedAt
        ? firstContentAt - startedAt
        : null;
    const tokensPerSecond =
      outputTokens !== null && outputTokens > 0 && generationMs !== null && generationMs > 0
        ? outputTokens / (generationMs / 1000)
        : null;
    if (outputTokens === null && tokensPerSecond === null && ttftMs === null && durationMs === null)
      continue;
    statsById.set(turn.id, { outputTokens, tokensPerSecond, ttftMs, durationMs, generationMs });
  }
  return statsById;
}

function formatCount(value: number): string {
  if (value < 1000) return `${Math.round(value)}`;
  return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
}

function formatRate(value: number): string {
  return value >= 100 ? `${Math.round(value)}` : value.toFixed(1).replace(/\.0$/, "");
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1).replace(/\.0$/, "")}s`;
  const totalSeconds = Math.round(ms / 1000);
  return `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s`;
}

export function turnTokenStatsParts(stats: TurnTokenStats): ReadonlyArray<TurnTokenStatsPart> {
  const parts: Array<TurnTokenStatsPart> = [];
  if (stats.outputTokens !== null)
    parts.push({
      key: "tokens",
      label: "tok",
      text: `${formatCount(stats.outputTokens)} tok`,
    });
  if (stats.tokensPerSecond !== null)
    parts.push({
      key: "tps",
      label: "tok/s",
      text: `${formatRate(stats.tokensPerSecond)} tok/s`,
    });
  if (stats.ttftMs !== null)
    parts.push({ key: "ttft", label: "TTFT", text: `TTFT ${formatDuration(stats.ttftMs)}` });
  if (stats.durationMs !== null)
    parts.push({
      key: "total",
      label: "total",
      text: `total ${formatDuration(stats.durationMs)}`,
    });
  return parts;
}

export function formatTurnTokenStats(stats: TurnTokenStats): string {
  return turnTokenStatsParts(stats)
    .map((part) => part.text)
    .join(" · ");
}

export function formatTurnTokenStatsDetail(stats: TurnTokenStats): string {
  const parts: Array<string> = [];
  if (stats.outputTokens !== null && stats.generationMs !== null && stats.tokensPerSecond !== null)
    parts.push(
      `${stats.outputTokens.toLocaleString("en-US")} tok / ${formatDuration(stats.generationMs)} generation = ${formatRate(stats.tokensPerSecond)} tok/s`,
    );
  if (stats.ttftMs !== null) parts.push(`TTFT ${formatDuration(stats.ttftMs)}`);
  if (stats.durationMs !== null) parts.push(`total ${formatDuration(stats.durationMs)}`);
  if (
    stats.durationMs !== null &&
    stats.generationMs !== null &&
    stats.durationMs > stats.generationMs
  )
    parts.push(`excluded ${formatDuration(stats.durationMs - stats.generationMs)} (tools/waits)`);
  return parts.join(" · ");
}
