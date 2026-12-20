import { isJavaScriptReplTool } from "@t3tools/shared/toolActivity";

import { classifyCommand, primaryCommandAction, type CommandActionKind } from "./commandActions.ts";
import {
  resolveWorkEntryToolPresentation,
  toolGroupAction,
  type ToolGroupSummaryKind,
  type WorkLogPresentationEntry,
} from "./presentation.ts";

/** The glyph a work-log row shows when no tool icon replaces it. */
export type WorkEntryIconName =
  | "activity"
  | "bot"
  | "brain"
  | "browser"
  | "check"
  | "list-todo"
  | "circle-alert"
  | "computer"
  | "code"
  | "copy"
  | "database"
  | "device"
  | "download"
  | "eye"
  | "flask"
  | "folder"
  | "folder-plus"
  | "git-branch"
  | "globe"
  | "hammer"
  | "info"
  | "message-circle"
  | "package"
  | "search"
  | "square-pen"
  | "terminal"
  | "trash"
  | "pull-request"
  | "t3-code"
  | "wrench"
  | "x"
  | "zap";

export function commandActionIconName(kind: CommandActionKind): WorkEntryIconName {
  switch (kind) {
    case "build":
      return "hammer";
    case "check":
      return "check";
    case "test":
      return "flask";
    case "install":
      return "package";
    case "bootstrap":
    case "download":
      return "download";
    case "run":
    case "start":
    case "command":
      return "terminal";
    case "search":
      return "search";
    case "read":
    case "inspect":
      return "eye";
    case "list":
      return "folder";
    case "write":
    case "edit":
      return "square-pen";
    case "create":
      return "folder-plus";
    case "copy":
      return "copy";
    case "move":
      return "folder";
    case "delete":
      return "trash";
    case "vcs":
    case "github":
      return "git-branch";
    case "process":
      return "activity";
    case "database":
      return "database";
    case "config":
      return "wrench";
    case "network":
      return "globe";
  }
}

/** A tool group's glyph from what its entries have in common. */
export function toolGroupSummaryIconName(kind: ToolGroupSummaryKind): WorkEntryIconName {
  switch (kind) {
    case "pull-request":
    case "link-pr":
    case "unlink-pr":
    case "list-prs":
    case "watch-pr":
    case "unwatch-pr":
      return "pull-request";
    case "read":
      return "eye";
    case "edit":
      return "square-pen";
    case "command":
      return "terminal";
    case "thread-create":
      return "t3-code";
    case "browser":
      return "browser";
    case "device":
      return "device";
    case "search":
      return "globe";
    case "file-search":
    case "code-search":
      return "search";
    case "other":
      return "wrench";
    case "dynamic-tool":
      return "hammer";
    case "reasoning":
      return "brain";
    case "agent-tool":
      return "bot";
    case "tone-tool":
      return "zap";
    case "update":
    case "mixed":
      return "hammer";
  }
}

/** The glyph of a row's tone, when nothing more specific names one. */
function workToneIconName(tone: WorkLogPresentationEntry["tone"]): WorkEntryIconName {
  switch (tone) {
    case "error":
      return "circle-alert";
    case "thinking":
      return "brain";
    case "info":
      return "check";
    case "tool":
      return "zap";
  }
}

/** A work-log row's glyph: what it is, the surface it drove, its tool, its action, its tone. */
export function workEntryIconName(entry: WorkLogPresentationEntry): WorkEntryIconName {
  const payload = entry.structuredPayload;
  if (payload?.type === "notification") {
    if (payload.outcome === "failed") return "circle-alert";
    switch (payload.source.kind) {
      case "subagent":
      case "delegated_task":
        return "bot";
      case "command":
        return "terminal";
      case "monitor":
        return "eye";
      case "background_task":
        return "zap";
      case "system":
        return "t3-code";
      default:
        payload.source satisfies never;
        return "zap";
    }
  }
  if (entry.itemType === "system_notice") {
    return payload?.type === "system_notice" && payload.level === "info" ? "zap" : "circle-alert";
  }
  if (entry.itemType === "user_input_request" || entry.itemType === "approval_request") {
    return "message-circle";
  }
  if (entry.itemType === "todo_list") return "list-todo";
  if (entry.itemType === "command_execution") {
    const structured =
      payload?.type === "command_execution" ? payload.input?.trim() : undefined;
    const command = entry.command?.trim() || structured;
    if (command) {
      const atom = primaryCommandAction(classifyCommand(command));
      if (atom) return commandActionIconName(atom.kind);
    }
  }
  if (entry.toolSurface) return entry.toolSurface;
  if (payload?.type === "dynamic_tool" && isJavaScriptReplTool(payload.toolName)) return "code";
  const toolPresentation = resolveWorkEntryToolPresentation(entry);
  if (toolPresentation) return toolPresentation.icon;
  const action = toolGroupAction(entry);
  if (action !== "other") return toolGroupSummaryIconName(action);
  switch (entry.itemType) {
    case "dynamic_tool":
      return "wrench";
    case "subagent":
      return "bot";
  }
  return workToneIconName(entry.tone);
}
