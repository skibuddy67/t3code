import { mSource, msg } from "gt-i18n";
import type { M } from "gt-i18n";

import {
  commandWithoutLeadingShellComments,
  indexAfterShellRedirection,
  powerShellParameter,
  splitFirstShellCommand,
  tokenizeCommandForHost,
  withoutShellLineContinuations,
  type ShellSyntax,
} from "./commandLabel.ts";

export type CommandActionKind =
  | "build"
  | "check"
  | "test"
  | "install"
  | "bootstrap"
  | "run"
  | "start"
  | "search"
  | "read"
  | "list"
  | "inspect"
  | "write"
  | "create"
  | "edit"
  | "copy"
  | "move"
  | "delete"
  | "download"
  | "vcs"
  | "github"
  | "process"
  | "database"
  | "config"
  | "network"
  | "command";

export type CommandActionStatus =
  | "inProgress"
  | "completed"
  | "failed"
  | "declined"
  | "stopped"
  | "idle";

export interface CommandActionAtom {
  readonly kind: CommandActionKind;
  readonly tool: string;
  readonly toolName: string;
  readonly verb: string | null;
  readonly subcommand: string | null;
  readonly paths: readonly string[];
  readonly names: readonly string[];
  readonly patterns: readonly string[];
  readonly urls: readonly string[];
  readonly fix: boolean;
  readonly inline: boolean;
  readonly detail: string | null;
  /** PowerShell variable receiving this command's output, e.g. `$r` in `$r = git diff`. */
  readonly assignedTo?: string | undefined;
}

export interface CommandIntent {
  readonly command: string;
  readonly atoms: readonly CommandActionAtom[];
}

export interface CommandActionLabelOptions {
  readonly resolve?: M | undefined;
  readonly formatPath?: ((path: string) => string) | undefined;
  readonly status?: CommandActionStatus | undefined;
  readonly windowsHost?: boolean | undefined;
}

type AtomInit = {
  readonly kind: CommandActionKind;
  readonly tool: string;
  readonly toolName: string;
  readonly verb?: string | null | undefined;
  readonly subcommand?: string | null | undefined;
  readonly paths?: readonly string[] | undefined;
  readonly names?: readonly string[] | undefined;
  readonly patterns?: readonly string[] | undefined;
  readonly urls?: readonly string[] | undefined;
  readonly fix?: boolean | undefined;
  readonly inline?: boolean | undefined;
  readonly detail?: string | null | undefined;
  readonly assignedTo?: string | undefined;
};

function makeAtom(init: AtomInit): CommandActionAtom {
  return {
    kind: init.kind,
    tool: init.tool,
    toolName: init.toolName,
    verb: init.verb ?? null,
    subcommand: init.subcommand ?? null,
    paths: init.paths ?? [],
    names: init.names ?? [],
    patterns: init.patterns ?? [],
    urls: init.urls ?? [],
    fix: init.fix ?? false,
    inline: init.inline ?? false,
    detail: init.detail ?? null,
    ...(init.assignedTo ? { assignedTo: init.assignedTo } : {}),
  };
}

const TOOL_DISPLAY_NAMES: Readonly<Record<string, string>> = {
  git: "Git",
  hg: "Mercurial",
  svn: "Subversion",
  jj: "Jujutsu",
  gh: "GitHub",
  vp: "Vite+",
  vite: "Vite",
  tsc: "TypeScript",
  tsgo: "TypeScript",
  "effect-tsgo": "effect-tsgo",
  node: "Node.js",
  npm: "npm",
  npx: "npx",
  pnpm: "pnpm",
  pnpx: "pnpx",
  yarn: "Yarn",
  bun: "Bun",
  bunx: "bunx",
  deno: "Deno",
  python: "Python",
  pip: "pip",
  uv: "uv",
  poetry: "Poetry",
  pytest: "pytest",
  rg: "ripgrep",
  eslint: "ESLint",
  biome: "Biome",
  oxlint: "Oxlint",
  oxc: "Oxc",
  powershell: "PowerShell",
  bash: "Bash",
  cmd: "cmd",
  sqlite3: "SQLite",
  psql: "psql",
  mysql: "mysql",
  docker: "Docker",
  "docker-compose": "Docker Compose",
  kubectl: "kubectl",
  helm: "Helm",
  terraform: "Terraform",
  tofu: "OpenTofu",
  cargo: "Cargo",
  rustc: "rustc",
  rustup: "rustup",
  go: "Go",
  gofmt: "gofmt",
  dotnet: ".NET",
  gradle: "Gradle",
  gradlew: "Gradle",
  mvn: "Maven",
  mvnw: "Maven",
  cmake: "CMake",
  make: "make",
  ruby: "Ruby",
  gem: "RubyGems",
  bundle: "Bundler",
  php: "PHP",
  composer: "Composer",
  swift: "Swift",
  zig: "Zig",
  curl: "curl",
  wget: "wget",
  irm: "PowerShell",
  iwr: "PowerShell",
};

export function commandToolDisplayName(tool: string): string {
  return TOOL_DISPLAY_NAMES[tool] ?? tool;
}

// Verb lexicon: semantic action stems, independent of any language or stack.

const verbKinds = new Map<string, CommandActionKind>();

function registerVerbs(kind: CommandActionKind, words: string): void {
  for (const word of words.split(/\s+/u)) {
    if (word) verbKinds.set(word, kind);
  }
}

registerVerbs(
  "build",
  "build compile bundle make cmake gradle gradlew mvn mvnw bazel ninja msbuild xcodebuild webpack rollup esbuild assemble transpile pack compileall",
);
registerVerbs(
  "check",
  "check lint typecheck validate verify vet audit clippy eslint oxlint prettier fmt format stylelint rubocop biome qodana type-check format-check tsc tsgo",
);
registerVerbs(
  "test",
  "test tests spec specs pytest vitest jest mocha cypress playwright e2e coverage bench benchmark unittest",
);
registerVerbs("install", "install add sync ci bootstrap setup prepare hydrate vendor");
registerVerbs("run", "run exec execute call invoke x dlx deploy publish release apply");
registerVerbs("start", "start serve up dev watch preview launch restart");
registerVerbs(
  "search",
  "search grep egrep fgrep rg ripgrep ag ack find locate query select-string findstr fzf lookup",
);
registerVerbs(
  "read",
  "read cat show view print head tail type less more bat content get-content logs",
);
registerVerbs("list", "list ls dir tree files enumerate get-childitem dirs");
registerVerbs(
  "inspect",
  "inspect info status stat describe get version help which where whereis get-item get-command get-process get-ciminstance ps top probe diagnose exists test-path hash checksum wc du file",
);
registerVerbs(
  "write",
  "write save set-content out-file writeallbytes writealltext appendalltext generate tee scaffold",
);
registerVerbs("create", "create new touch mkdir md make-dir new-item");
registerVerbs("edit", "edit patch modify replace sed refactor");
registerVerbs("copy", "copy cp duplicate dup copy-item scp rsync");
registerVerbs("move", "move mv rename ren move-item");
registerVerbs(
  "delete",
  "delete remove rm del erase unlink rmdir clean prune clear purge destroy drop uninstall remove-item truncate",
);
registerVerbs(
  "download",
  "download curl wget irm iwr http get-url invoke-webrequest invoke-restmethod",
);
registerVerbs(
  "vcs",
  "clone commit push pull merge rebase branch checkout switch stash tag remote blame revert reset cherry cherry-pick submodule worktree fetch restore",
);
registerVerbs(
  "process",
  "process processes ps kill pkill taskkill lsof port ports netstat service services systemctl daemon tasklist",
);
registerVerbs(
  "database",
  "sql sqlite sqlite3 psql mysql mongosh mongo redis redis-cli sqlcmd migrate migrations seed dump backup restore schema vacuum explain database db",
);
registerVerbs(
  "config",
  "config configure setting settings auth login logout account credential credentials token secret env environment variable variables alias profile preferences",
);
registerVerbs("network", "ssh telnet nc ping dig nslookup traceroute ifconfig ip");

const KIND_SPECIFICITY: Readonly<Record<CommandActionKind, number>> = {
  build: 5,
  check: 5,
  test: 5,
  install: 5,
  bootstrap: 5,
  run: 1,
  start: 4,
  search: 5,
  read: 5,
  list: 4,
  inspect: 2,
  write: 5,
  create: 4,
  edit: 5,
  copy: 5,
  move: 5,
  delete: 5,
  download: 5,
  vcs: 5,
  github: 5,
  process: 5,
  database: 5,
  config: 4,
  network: 5,
  command: 0,
};

const NOISE_PROGRAMS = new Set([
  "cd",
  "pushd",
  "popd",
  "chdir",
  "set-location",
  "push-location",
  "pop-location",
  "pwd",
  "get-location",
  ".",
  ":",
  "source",
  "export",
  "declare",
  "local",
  "set",
  "unset",
  "shopt",
  "setopt",
  "ulimit",
  "umask",
  "alias",
  "unalias",
  "read",
  "true",
  "false",
  "sleep",
  "start-sleep",
  "wait",
  "clear",
  "cls",
  "echo",
  "printf",
  "write-output",
  "write-host",
  "break",
  "continue",
  "return",
  "exit",
  "then",
  "fi",
  "done",
  "esac",
  "select-object",
  "format-list",
  "format-table",
  "format-wide",
  "format-custom",
  "out-string",
  "out-null",
  "out-host",
  "measure-object",
  "sort-object",
  "where-object",
  "foreach-object",
  "group-object",
  "convertto-json",
  "convertto-csv",
  "convertto-xml",
  "select",
  "tee-object",
]);

const SHELL_KEYS = new Set(["bash", "powershell", "cmd"]);
const PIPE_EXECUTOR_KEYS = new Set([
  "iex",
  "bash",
  "powershell",
  "cmd",
  "python",
  "node",
  "deno",
  "bun",
  "ruby",
  "perl",
  "php",
]);

const PACKAGE_MANAGERS = new Set([
  "npm",
  "pnpm",
  "yarn",
  "bun",
  "vp",
  "vite",
  "pip",
  "pip3",
  "uv",
  "poetry",
  "pipenv",
  "gem",
  "bundle",
  "composer",
]);

const LAUNCHER_KEYS = new Set(["npx", "pnpx", "bunx", "uvx", "pipx"]);

const TOOL_ALIASES: Readonly<Record<string, string>> = {
  sh: "bash",
  bash: "bash",
  zsh: "bash",
  dash: "bash",
  ash: "bash",
  ksh: "bash",
  fish: "bash",
  pwsh: "powershell",
  powershell: "powershell",
  "powershell.exe": "powershell",
  cmd: "cmd",
  nodejs: "node",
  node: "node",
  npm: "npm",
  npx: "npx",
  pnpm: "pnpm",
  pnpx: "pnpx",
  yarn: "yarn",
  bun: "bun",
  bunx: "bunx",
  deno: "deno",
  vite: "vite",
  vp: "vp",
  tsc: "tsc",
  tsgo: "tsgo",
  "effect-tsgo": "effect-tsgo",
  tsx: "tsx",
  "ts-node": "ts-node",
  py: "python",
  python: "python",
  pip: "pip",
  pip3: "pip",
  uv: "uv",
  uvx: "uvx",
  poetry: "poetry",
  pipenv: "pipenv",
  pipx: "pipx",
  pytest: "pytest",
  rg: "rg",
  ripgrep: "rg",
  grep: "grep",
  egrep: "grep",
  fgrep: "grep",
  find: "find",
  ag: "ag",
  ack: "ack",
  fzf: "fzf",
  git: "git",
  hg: "hg",
  svn: "svn",
  jj: "jj",
  gh: "gh",
  eslint: "eslint",
  oxlint: "oxlint",
  oxc: "oxc",
  biome: "biome",
  prettier: "prettier",
  sqlite: "sqlite3",
  sqlite3: "sqlite3",
  psql: "psql",
  mysql: "mysql",
  mongosh: "mongosh",
  redis: "redis-cli",
  "redis-cli": "redis-cli",
  docker: "docker",
  "docker-compose": "docker-compose",
  kubectl: "kubectl",
  helm: "helm",
  terraform: "terraform",
  tofu: "tofu",
  cargo: "cargo",
  rustc: "rustc",
  rustup: "rustup",
  go: "go",
  gofmt: "gofmt",
  dotnet: "dotnet",
  gradle: "gradle",
  gradlew: "gradle",
  mvn: "mvn",
  mvnw: "mvn",
  cmake: "cmake",
  make: "make",
  ninja: "ninja",
  ruby: "ruby",
  gem: "gem",
  bundle: "bundle",
  php: "php",
  composer: "composer",
  swift: "swift",
  zig: "zig",
  curl: "curl",
  wget: "wget",
  irm: "irm",
  "invoke-restmethod": "irm",
  iwr: "iwr",
  "invoke-webrequest": "iwr",
  iex: "iex",
  "invoke-expression": "iex",
  "select-string": "select-string",
  "select-object": "select-object",
  "where.exe": "where",
  strings: "strings",
};

function normalizeToolKey(lower: string): string {
  if (/^python\d*(?:\.\d+)*$/u.test(lower)) return "python";
  if (/^pip\d*(?:\.\d+)*$/u.test(lower)) return "pip";
  if (/^ruby\d*(?:\.\d+)*$/u.test(lower)) return "ruby";
  if (/^node\d*(?:\.\d+)*$/u.test(lower)) return "node";
  if (/^php\d*(?:\.\d+)*$/u.test(lower)) return "php";
  return TOOL_ALIASES[lower] ?? lower;
}

interface ProgramName {
  readonly key: string;
  readonly name: string;
}

function programFromToken(token: string): ProgramName | null {
  let value = token.trim();
  if (!value) return null;
  if (value.startsWith("@'") || value.startsWith('@"')) return null;
  value = value.replace(/^[({&]+/u, "").replace(/[)}]+$/u, "");
  if (!value) return null;
  const basename = value.split(/[\\/]/u).at(-1) ?? value;
  const name = basename.replace(/\.(?:exe|cmd|bat|com)$/iu, "");
  if (!name) return null;
  const lower = name.toLowerCase();
  return { key: normalizeToolKey(lower), name };
}

function programKeyOfToken(token: string): string | null {
  return programFromToken(token)?.key ?? null;
}

function isNoiseProgram(key: string): boolean {
  return NOISE_PROGRAMS.has(key);
}

// Argument parsing helpers

interface ParsedArgs {
  readonly flags: ReadonlySet<string>;
  readonly flagValues: ReadonlyMap<string, readonly string[]>;
  readonly positionals: readonly string[];
}

let windowsPaths = false;

function parseArgs(
  args: ReadonlyArray<string>,
  valueFlags: ReadonlySet<string> = new Set(),
): ParsedArgs {
  const flags = new Set<string>();
  const flagValues = new Map<string, string[]>();
  const positionals: string[] = [];
  const addValue = (key: string, value: string) => {
    const list = flagValues.get(key);
    if (list) list.push(value);
    else flagValues.set(key, [value]);
  };
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i]!;
    if (token === "--") {
      for (let j = i + 1; j < args.length; j += 1) {
        const remaining = args[j]!;
        if (remaining.startsWith("-") && remaining !== "-") {
          j += 1;
          continue;
        }
        positionals.push(remaining);
      }
      break;
    }
    if (token.startsWith("-") && token !== "-") {
      let key = token;
      let inlineValue: string | null = null;
      const eq = token.startsWith("--") || token.startsWith("-") ? token.indexOf("=") : -1;
      if (eq > 1) {
        key = token.slice(0, eq);
        inlineValue = token.slice(eq + 1);
      }
      const lower = key.toLowerCase();
      flags.add(lower);
      if (inlineValue !== null) {
        addValue(lower, inlineValue);
        continue;
      }
      if (valueFlags.has(lower)) {
        const next = args[i + 1];
        if (next !== undefined) {
          addValue(lower, next);
          i += 1;
        }
      }
      continue;
    }
    if (windowsPaths && /^\/[A-Za-z?]$/u.test(token)) {
      flags.add(token.toLowerCase());
      continue;
    }
    positionals.push(token);
  }
  return { flags, flagValues, positionals };
}

function firstFlagValue(parsed: ParsedArgs, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const values = parsed.flagValues.get(key);
    if (values && values.length > 0) return values[0];
  }
  return undefined;
}

function allFlagValues(parsed: ParsedArgs, ...keys: string[]): string[] {
  const result: string[] = [];
  for (const key of keys) {
    const values = parsed.flagValues.get(key);
    if (values) result.push(...values);
  }
  return result;
}

function hasAnyFlag(parsed: ParsedArgs, ...keys: string[]): boolean {
  return keys.some((key) => parsed.flags.has(key));
}

function isUrlToken(token: string): boolean {
  return /^[A-Za-z][A-Za-z0-9+.-]*:\/\//u.test(token);
}

function isPathLikeToken(token: string): boolean {
  const value = token.trim();
  if (!value || value.startsWith("-")) return false;
  if (value.startsWith("$") || value.startsWith("@") || value.startsWith("[")) return false;
  if (isUrlToken(value)) return false;
  if (/[/\\]/u.test(value)) return true;
  if (value.startsWith("~")) return true;
  if (/^[A-Za-z0-9_@.~+-]+\.[A-Za-z0-9]{1,10}$/u.test(value)) return true;
  return false;
}

function cleanTargetToken(token: string): string {
  let value = token.trim();
  if (value.startsWith("(") && /\s/u.test(value)) {
    const last = value.split(/\s+/u).filter(Boolean).at(-1);
    if (last) value = last;
  }
  return value
    .replace(/^\(+/u, "")
    .replace(/\)\.[A-Z][A-Za-z0-9_]*$/u, "")
    .replace(/[),;]+$/u, "");
}

function splitTargets(tokens: ReadonlyArray<string>, extra: ReadonlyArray<string> = []) {
  const paths: string[] = [];
  const names: string[] = [];
  const seen = new Set<string>();
  for (const raw of [...extra, ...tokens]) {
    const token = cleanTargetToken(raw.trim());
    if (
      !token ||
      token.startsWith("-") ||
      token.startsWith("$") ||
      token.startsWith("[") ||
      isUrlToken(token)
    ) {
      continue;
    }
    const key = token.replaceAll("\\", "/");
    if (seen.has(key)) continue;
    seen.add(key);
    if (isPathLikeToken(token)) paths.push(token);
    else names.push(token);
  }
  return { paths, names };
}

function basenameOf(value: string): string {
  const normalized = value.replaceAll("\\", "/").replace(/\/+$/u, "");
  const part = normalized.split("/").at(-1);
  return part || normalized;
}

function stripUrlScheme(url: string): string {
  return url.replace(/^[A-Za-z][A-Za-z0-9+.-]*:\/\//u, "").replace(/\/+$/u, "");
}

function repoNameFromUrl(url: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.replace(/[\\/]+$/u, "");
  const part = trimmed
    .split(/[\\/:]/u)
    .filter(Boolean)
    .at(-1);
  if (!part) return undefined;
  return part.replace(/\.git$/iu, "");
}

// Tokenization and segment unwrapping

interface TokenizedSegment {
  readonly tokens: ReadonlyArray<string>;
}

function tokenizeCommandSegment(segment: string): TokenizedSegment | null {
  const text = withoutShellLineContinuations(segment).trim();
  if (!text) return null;
  if (/^@["'](?:\r?\n)/u.test(text)) return null;
  const redirections = new Map<number, boolean>();
  const syntax: ShellSyntax = { redirections, tokenEnds: [], hasCommandSubstitution: false };
  const rawTokens = tokenizeCommandForHost(text, syntax, windowsPaths);
  if (rawTokens === null) return null;
  const tokens: string[] = [];
  for (let i = 0; i < rawTokens.length;) {
    const after = indexAfterShellRedirection(rawTokens, i, redirections);
    if (after !== null) {
      if (after > rawTokens.length) break;
      i = after;
      continue;
    }
    const token = rawTokens[i]!;
    if (/^(?:\d+)?(?:>>?|<<?|>&|<&|&>>?)/u.test(token)) {
      i += 1;
      continue;
    }
    tokens.push(token);
    i += 1;
  }
  return tokens.length > 0 ? { tokens } : null;
}

const SIMPLE_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/u;
const PS_ASSIGNMENT_NAME =
  /^\$(?:[A-Za-z_][A-Za-z0-9_]*|(?:env|global|local|script):[A-Za-z_][A-Za-z0-9_]*)$/u;
const PS_ASSIGNMENT_OPERATORS = new Set(["=", "+=", "-=", "*=", "/=", "%=", "??="]);
const PS_ATTACHED_ASSIGNMENT =
  /^(\$(?:[A-Za-z_][A-Za-z0-9_]*|(?:env|global|local|script):[A-Za-z_][A-Za-z0-9_]*))(?:\?\?=|\+=|-=|\*=|\/=|%=|=)([\s\S]*)$/u;
const PS_SEGMENT_ASSIGNMENT =
  /^\s*(\$(?:[A-Za-z_][A-Za-z0-9_]*|(?:env|global|local|script):[A-Za-z_][A-Za-z0-9_]*))\s*(?:\?\?=|\+=|-=|\*=|\/=|%=|=)(?!=)\s*/u;
const PS_QUOTED_STATEMENT = /^(?:'(?:[^']|'')*'|"(?:[^"`]|`.)*")\s*$/su;
const PS_STATIC_METHOD = /^\[(?:System\.)?IO\.(?:File|Directory)\]::/u;

function isPowerShellValueExpression(token: string): boolean {
  return (
    token.startsWith("$") ||
    token.startsWith("@") ||
    token.startsWith("'") ||
    token.startsWith('"') ||
    token.startsWith("`") ||
    token.startsWith("{") ||
    (token.startsWith("[") && !PS_STATIC_METHOD.test(token)) ||
    /^[+-]?(?:\d|\.\d)/u.test(token)
  );
}

const SUDO_VALUE_FLAGS = new Set([
  "-C",
  "-D",
  "-g",
  "-h",
  "-p",
  "-R",
  "-r",
  "-T",
  "-t",
  "-U",
  "-u",
  "--close-from",
  "--chdir",
  "--group",
  "--host",
  "--prompt",
  "--chroot",
  "--role",
  "--command-timeout",
  "--type",
  "--other-user",
  "--user",
]);

const WRAPPER_VALUE_FLAGS: Readonly<Record<string, ReadonlySet<string>>> = {
  nice: new Set(["-n", "--adjustment"]),
  timeout: new Set(["-s", "--signal", "-k", "--kill-after"]),
  gtimeout: new Set(["-s", "--signal", "-k", "--kill-after"]),
  stdbuf: new Set(["-i", "-o", "-e", "--input", "--output", "--error"]),
  xargs: new Set([
    "-a",
    "--arg-file",
    "-d",
    "--delimiter",
    "-E",
    "-e",
    "--eof",
    "-I",
    "--replace",
    "-L",
    "--max-lines",
    "-l",
    "-n",
    "--max-args",
    "-P",
    "--max-procs",
    "-s",
    "--max-chars",
  ]),
  exec: new Set(["-a"]),
};

const WRAPPER_PROGRAMS = new Set([
  "env",
  "sudo",
  "nohup",
  "nice",
  "timeout",
  "gtimeout",
  "stdbuf",
  "command",
  "builtin",
  "exec",
  "xargs",
]);

interface UnwrappedCommandTokens {
  readonly tokens: string[];
  readonly assignedTo?: string | undefined;
}

function unwrapCommandTokens(input: ReadonlyArray<string>): UnwrappedCommandTokens | null {
  let tokens = [...input];
  let assignedTo: string | undefined;
  let guard = 0;
  while (tokens.length > 0 && guard < 24) {
    guard += 1;
    const first = tokens[0]!;
    if (first.startsWith("@'") || first.startsWith('@"')) return null;
    if (
      first === "(" ||
      first === "{" ||
      first === "!" ||
      first === "&" ||
      first === "time" ||
      first === "noglob" ||
      first === "nocorrect"
    ) {
      tokens.shift();
      continue;
    }
    if (SIMPLE_ASSIGNMENT.test(first)) {
      tokens.shift();
      continue;
    }
    const attached = PS_ATTACHED_ASSIGNMENT.exec(first);
    if (attached) {
      assignedTo ??= attached[1]!;
      const rhs = attached[2]!;
      tokens.splice(0, 1, ...(rhs ? [rhs] : []));
      continue;
    }
    if (PS_ASSIGNMENT_NAME.test(first) && tokens.length > 1) {
      const operator = tokens[1]!;
      if (PS_ASSIGNMENT_OPERATORS.has(operator)) {
        assignedTo ??= first;
        tokens.splice(0, 2);
        continue;
      }
      const spaced = /^(\?\?=|\+=|-=|\*=|\/=|%=|=)([\s\S]*)$/u.exec(operator);
      if (spaced) {
        assignedTo ??= first;
        const rhs = spaced[2]!;
        tokens.splice(0, 2, ...(rhs ? [rhs] : []));
        continue;
      }
    }
    const rawKey = programKeyOfToken(first);
    if (rawKey === null) break;
    if (rawKey === "env") {
      tokens.shift();
      let end = tokens.length;
      for (let i = 0; i < tokens.length;) {
        const token = tokens[i]!;
        if (token === "--") {
          end = i + 1;
          break;
        }
        if (token === "-u" || token === "--unset" || token === "-C" || token === "--chdir") {
          i += 2;
          continue;
        }
        if (token.startsWith("-")) {
          i += 1;
          continue;
        }
        if (SIMPLE_ASSIGNMENT.test(token)) {
          i += 1;
          continue;
        }
        end = i;
        break;
      }
      tokens = tokens.slice(end);
      continue;
    }
    if (rawKey === "sudo") {
      tokens.shift();
      let next = 0;
      for (; next < tokens.length; next += 1) {
        const token = tokens[next]!;
        if (token === "--") {
          next += 1;
          break;
        }
        if (!token.startsWith("-")) break;
        if (SUDO_VALUE_FLAGS.has(token)) next += 1;
      }
      tokens = tokens.slice(next);
      continue;
    }
    if (WRAPPER_PROGRAMS.has(rawKey)) {
      if (rawKey === "command") {
        const isLookup = tokens.some((token) => /^-[pvV]+$/u.test(token) && /[vV]/u.test(token));
        if (isLookup) break;
      }
      tokens.shift();
      const valueFlags = WRAPPER_VALUE_FLAGS[rawKey] ?? new Set<string>();
      let next = 0;
      for (; next < tokens.length; next += 1) {
        const token = tokens[next]!;
        if (token === "--") {
          next += 1;
          break;
        }
        if (!token.startsWith("-") || token === "-") break;
        if (valueFlags.has(token)) next += 1;
      }
      if (rawKey === "timeout" || rawKey === "gtimeout" || rawKey === "nice") {
        if (next < tokens.length && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)[smhd]?$/u.test(tokens[next]!)) {
          next += 1;
        }
      }
      tokens = tokens.slice(next);
      continue;
    }
    break;
  }
  return tokens.length > 0 ? { tokens, ...(assignedTo ? { assignedTo } : {}) } : null;
}

function shellPayload(tokens: ReadonlyArray<string>, key: string): string | null {
  if (tokens.length < 2) return null;
  if (key === "cmd") {
    for (let i = 1; i < tokens.length; i += 1) {
      const token = tokens[i]!;
      const lower = token.toLowerCase();
      if (lower === "/c" || lower === "/k") {
        const payload = tokens.slice(i + 1);
        return payload.length > 0 ? payload.join(" ") : null;
      }
      if (lower.startsWith("/c") && token.length > 2) {
        return [token.slice(2), ...tokens.slice(i + 1)].join(" ");
      }
    }
    return null;
  }
  if (key === "powershell") {
    const valueParameters = new Set([
      "executionpolicy",
      "windowstyle",
      "workingdirectory",
      "configurationname",
      "configurationfile",
      "outputformat",
      "inputformat",
      "settingsfile",
      "custompipename",
      "version",
    ]);
    for (let i = 1; i < tokens.length; i += 1) {
      const token = tokens[i]!;
      const parameter = powerShellParameter(token);
      if (parameter === "command") {
        if (tokens[i + 1] === "-") return null;
        const payload = tokens.slice(i + 1);
        return payload.length > 0 ? payload.join(" ") : null;
      }
      if (parameter === "file") return null;
      if (parameter === "encodedcommand") return null;
      if (parameter && valueParameters.has(parameter)) i += 1;
    }
    return null;
  }
  // POSIX shells.
  for (let i = 1; i < tokens.length; i += 1) {
    const token = tokens[i]!;
    if (token === "--command") {
      const payload = tokens.slice(i + 1);
      return payload.length > 0 ? payload.join(" ") : null;
    }
    if (token.startsWith("--command=")) {
      return token.slice("--command=".length) || null;
    }
    if (/^-[a-zA-Z]*c[a-zA-Z]*$/u.test(token)) {
      const payload = tokens.slice(i + 1);
      if (payload.length === 0 || payload[0] === "-") return null;
      return payload.join(" ");
    }
    if (token === "-o" || token === "-O" || token === "--rcfile" || token === "--init-file") {
      i += 1;
    }
  }
  return null;
}

// Segment classification

interface SegmentOutcome {
  readonly noise: boolean;
  readonly atoms: ReadonlyArray<CommandActionAtom>;
  readonly programKey: string | null;
  readonly raw: string;
}

const NOISE_OUTCOME: SegmentOutcome = {
  noise: true,
  atoms: [],
  programKey: null,
  raw: "",
};

function hasVersionOrHelp(args: ReadonlyArray<string>): "version" | "help" | null {
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i]!;
    const lower = token.toLowerCase();
    if (lower === "--version" || lower === "-version" || lower === "-version") {
      return "version";
    }
    if ((lower === "-v" || lower === "-V") && args.length === 1) return "version";
    if (i === 0 && lower === "version") return "version";
    if (lower === "--help" || lower === "-h" || lower === "-?" || lower === "-help") {
      return "help";
    }
    if (i === 0 && lower === "help") return "help";
  }
  return null;
}

function versionTargetName(args: ReadonlyArray<string>, toolDisplay: string): string {
  const runnerWords = new Set(["run", "exec", "x", "dlx", "call", "invoke"]);
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i]!;
    if (token.startsWith("-")) continue;
    if (!/^[A-Za-z][A-Za-z0-9._-]*$/u.test(token)) continue;
    if (runnerWords.has(token.toLowerCase())) continue;
    return token;
  }
  return toolDisplay;
}

interface Candidate {
  readonly kind: CommandActionKind;
  readonly word: string;
  readonly index: number;
  readonly specificity: number;
}

function matchVerbWord(
  word: string,
  toolKey: string,
): { kind: CommandActionKind; word: string } | null {
  const lower = word.toLowerCase();
  if ((lower === "i" || lower === "ci") && PACKAGE_MANAGERS.has(toolKey)) {
    return { kind: "install", word: lower };
  }
  const direct = verbKinds.get(lower);
  if (direct) return { kind: direct, word: lower };
  if (lower.includes("-") || lower.includes("_")) {
    const parts = lower.split(/[-_]+/u).filter(Boolean);
    let best: { kind: CommandActionKind; word: string } | null = null;
    for (const part of parts) {
      const kind = verbKinds.get(part);
      if (kind && (!best || KIND_SPECIFICITY[kind] > KIND_SPECIFICITY[best.kind])) {
        best = { kind, word: part };
      }
    }
    return best;
  }
  return null;
}

function wordTokensForProgram(key: string): string[] {
  const words: string[] = [key];
  for (const part of key.split(/[-_.]+/u)) {
    if (part && part !== key) words.push(part);
  }
  return words;
}

function classifyGeneric(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  const toolDisplay = commandToolDisplayName(prog.key);
  const candidates: Candidate[] = [];
  const flagCandidates: Candidate[] = [];
  let order = 0;
  const pushCandidate = (word: string) => {
    const match = matchVerbWord(word, prog.key);
    if (match) {
      candidates.push({
        kind: match.kind,
        word: match.word,
        index: order,
        specificity: KIND_SPECIFICITY[match.kind],
      });
    }
    order += 1;
  };

  // Program name stems first (covers `make`, `find`, `eslint`-style single verbs).
  for (const word of wordTokensForProgram(prog.key)) pushCandidate(word);

  // Then command words, with flag names only used when no positional verb matched
  // (so `docker info --format …` stays an inspect, not a format check).
  const nonVerbWords: string[] = [];
  const doubleDashIndex = args.indexOf("--");
  for (let argIndex = 0; argIndex < args.length; argIndex += 1) {
    const token = args[argIndex]!;
    if (token.startsWith("-")) {
      const flagWord = token.replace(/^--?/u, "").split("=", 1)[0]!;
      if (flagWord && !flagWord.startsWith("-")) {
        const match = matchVerbWord(flagWord, prog.key);
        if (match) {
          flagCandidates.push({
            kind: match.kind,
            word: match.word,
            index: order,
            specificity: KIND_SPECIFICITY[match.kind],
          });
          order += 1;
        }
      }
      continue;
    }
    if (isUrlToken(token)) continue;
    const clean = token.replace(/^[("']+|[)"']+$/gu, "");
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/u.test(clean)) continue;
    const match = matchVerbWord(clean, prog.key);
    if (match) {
      candidates.push({
        kind: match.kind,
        word: match.word,
        index: order,
        specificity: KIND_SPECIFICITY[match.kind],
      });
      order += 1;
    } else if (!(
      doubleDashIndex >= 0 &&
      argIndex > doubleDashIndex + 1 &&
      args[argIndex - 1]!.startsWith("-")
    )) {
      nonVerbWords.push(clean);
    }
  }

  const versionOrHelp = hasVersionOrHelp(args);
  if (versionOrHelp) {
    const atom = makeAtom({
      kind: "inspect",
      tool: prog.key,
      toolName: prog.name,
      verb: versionOrHelp,
      names: [versionTargetName(args, toolDisplay)],
      paths: [],
    });
    return {
      noise: false,
      atoms: [atom],
      programKey: prog.key,
      raw: rawText,
    };
  }

  const pool = candidates.length > 0 ? candidates : flagCandidates;
  let best: Candidate | null = null;
  for (const candidate of pool) {
    if (
      !best ||
      candidate.specificity > best.specificity ||
      (candidate.specificity === best.specificity && candidate.index < best.index)
    ) {
      best = candidate;
    }
  }

  const parsed = parseArgs(args);
  let paths: string[] = [];
  const names: string[] = [];
  const urls: string[] = [];
  for (const token of parsed.positionals) {
    if (isUrlToken(token)) urls.push(token);
  }
  const split = splitTargets(parsed.positionals);
  paths = split.paths;

  if (best === null) {
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "command",
          tool: prog.key,
          toolName: prog.name,
          paths,
          names: split.names.slice(0, 3),
        }),
      ],
      programKey: prog.key,
      raw: rawText,
    };
  }

  // Names are the informative non-path, non-verb words (package names, script names,
  // deploy targets, service names, …).
  const verbWords = new Set([best.word]);
  for (const word of nonVerbWords) {
    if (!verbWords.has(word.toLowerCase()) && names.length < 4) names.push(word);
  }

  const fix = hasAnyFlag(parsed, "--fix", "--write", "-fix", "--fix-all");
  const isTypeScriptChecker =
    prog.key === "tsc" || prog.key === "tsgo" || prog.key === "effect-tsgo";
  const buildMode = isTypeScriptChecker && hasAnyFlag(parsed, "-b", "--build");

  const atom = makeAtom({
    kind: buildMode ? "build" : best.kind,
    tool: prog.key,
    toolName: prog.name,
    verb: buildMode ? "build" : best.word,
    paths,
    names,
    urls,
    fix,
  });
  return {
    noise: false,
    atoms: [atom],
    programKey: prog.key,
    raw: rawText,
  };
}

function searchOutcome(
  prog: ProgramName,
  atomInit: Omit<AtomInit, "tool" | "toolName">,
  rawText: string,
): SegmentOutcome {
  return {
    noise: false,
    atoms: [makeAtom({ ...atomInit, tool: prog.key, toolName: prog.name })],
    programKey: prog.key,
    raw: rawText,
  };
}

const RG_VALUE_FLAGS = new Set([
  "-e",
  "--regexp",
  "-f",
  "--file",
  "-g",
  "--glob",
  "-t",
  "--type",
  "-T",
  "--type-not",
  "-A",
  "--after-context",
  "-B",
  "--before-context",
  "-C",
  "--context",
  "-m",
  "--max-count",
  "-j",
  "--threads",
  "-M",
  "--max-columns",
  "-E",
  "--encoding",
  "--max-depth",
  "-d",
  "--color",
  "--colors",
  "--sort",
  "--sortr",
  "--pre",
  "--pre-glob",
  "--type-add",
  "--ignore-file",
  "--path-separator",
  "--engine",
  "-r",
  "--replace",
  "--field-match-separator",
  "--field-context-separator",
  "--context-separator",
  "--max-filesize",
]);

const GREP_VALUE_FLAGS = new Set([
  "-e",
  "--regexp",
  "-f",
  "--file",
  "-m",
  "--max-count",
  "-A",
  "--after-context",
  "-B",
  "--before-context",
  "-C",
  "--context",
  "--include",
  "--exclude",
  "--exclude-dir",
  "--color",
  "--label",
  "--binary-files",
  "--devices",
  "--directories",
  "--group-separator",
]);

const FIND_VALUE_FLAGS = new Set([
  "-name",
  "-iname",
  "-path",
  "-ipath",
  "-wholename",
  "-iwholename",
  "-type",
  "-maxdepth",
  "-mindepth",
  "-mtime",
  "-mmin",
  "-size",
  "-user",
  "-group",
  "-perm",
  "-exec",
  "-execdir",
  "-ok",
  "-okdir",
  "-newer",
  "-printf",
  "-regex",
  "-iregex",
  "-lname",
  "-ilname",
  "-fstype",
  "-links",
  "-inum",
  "-samefile",
]);

const PS_VALUE_FLAGS = new Set([
  "-path",
  "-literalpath",
  "-filter",
  "-include",
  "-exclude",
  "-encoding",
  "-erroraction",
  "-errorvariable",
  "-warningaction",
  "-warningvariable",
  "-informationaction",
  "-informationvariable",
  "-outvariable",
  "-outbuffer",
  "-pipelinevariable",
  "-progressaction",
  "-itemtype",
  "-name",
  "-value",
  "-totalcount",
  "-tail",
  "-head",
  "-first",
  "-last",
  "-skip",
  "-delimiter",
  "-pattern",
  "-replace",
  "-context",
  "-scope",
  "-destination",
  "-newname",
  "-filepath",
  "-uri",
  "-method",
  "-body",
  "-headers",
  "-outfile",
  "-infile",
  "-timeoutsec",
  "-useragent",
  "-credential",
  "-verbose",
]);

const CMDLET_ACTIONS: Readonly<
  Record<
    string,
    {
      readonly kind: CommandActionKind;
      readonly verb: string;
    }
  >
> = {
  "get-childitem": { kind: "list", verb: "list" },
  "get-content": { kind: "read", verb: "read" },
  "get-item": { kind: "inspect", verb: "inspect" },
  "get-itemproperty": { kind: "inspect", verb: "inspect" },
  "test-path": { kind: "inspect", verb: "exists" },
  "get-process": { kind: "process", verb: "inspect" },
  "get-ciminstance": { kind: "process", verb: "inspect" },
  "get-command": { kind: "inspect", verb: "command" },
  "get-help": { kind: "inspect", verb: "help" },
  "remove-item": { kind: "delete", verb: "remove" },
  "move-item": { kind: "move", verb: "move" },
  "copy-item": { kind: "copy", verb: "copy" },
  "new-item": { kind: "create", verb: "create" },
  "set-content": { kind: "write", verb: "write" },
  "add-content": { kind: "write", verb: "write" },
  "out-file": { kind: "write", verb: "write" },
  "invoke-webrequest": { kind: "download", verb: "download" },
  "invoke-restmethod": { kind: "download", verb: "download" },
  "invoke-expression": { kind: "run", verb: "eval" },
  "start-process": { kind: "start", verb: "start" },
  "stop-process": { kind: "process", verb: "stop" },
  "start-service": { kind: "start", verb: "start" },
  "stop-service": { kind: "process", verb: "stop" },
  "restart-service": { kind: "start", verb: "restart" },
  "get-service": { kind: "process", verb: "inspect" },
  "get-filehash": { kind: "inspect", verb: "inspect" },
  "expand-archive": { kind: "create", verb: "extract" },
  "compress-archive": { kind: "create", verb: "compress" },
};

function classifyCmdlet(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  const action = CMDLET_ACTIONS[prog.key];
  if (!action) {
    return classifyGeneric(prog, args, rawText);
  }
  const parsed = parseArgs(args, PS_VALUE_FLAGS);
  const positional = splitTargets(parsed.positionals);
  const pathValues = allFlagValues(
    parsed,
    "-path",
    "-literalpath",
    "-filepath",
    "-destination",
    "-newname",
  );
  const filter = firstFlagValue(parsed, "-filter");
  return finishCmdlet(prog, action, parsed, positional, pathValues, filter, rawText);
}

function finishCmdlet(
  prog: ProgramName,
  action: { readonly kind: CommandActionKind; readonly verb: string },
  parsed: ParsedArgs,
  positional: { paths: string[]; names: string[] },
  pathValues: ReadonlyArray<string>,
  filter: string | undefined,
  rawText: string,
): SegmentOutcome {
  const combined = splitTargets([...pathValues, ...parsed.positionals]);
  if (prog.key === "start-process") {
    const split = splitTargets([...pathValues, ...parsed.positionals]);
    const target = split.paths[0] ?? split.names[0];
    const atom = makeAtom({
      kind: "start",
      tool: "powershell",
      toolName: prog.name,
      verb: "start",
      names: target ? [basenameOf(target)] : [],
    });
    return { noise: false, atoms: [atom], programKey: prog.key, raw: rawText };
  }
  switch (prog.key) {
    case "get-childitem": {
      const paths = combined.paths.length > 0 ? combined.paths : positional.paths;
      const names = combined.names.length > 0 ? combined.names : positional.names;
      const atom = makeAtom({
        kind: "list",
        tool: "powershell",
        toolName: prog.name,
        verb: "list",
        paths,
        names,
        detail: filter ?? null,
      });
      return { noise: false, atoms: [atom], programKey: prog.key, raw: rawText };
    }
    case "test-path": {
      const target = combined.paths[0] ?? combined.names[0];
      const atom = makeAtom({
        kind: "inspect",
        tool: "powershell",
        toolName: prog.name,
        verb: "exists",
        paths: target ? [target] : [],
        names: target && !combined.paths[0] ? [target] : [],
      });
      return { noise: false, atoms: [atom], programKey: prog.key, raw: rawText };
    }
    case "new-item": {
      const itemType = firstFlagValue(parsed, "-itemtype")?.toLowerCase() ?? null;
      const pathValue = firstFlagValue(parsed, "-path");
      const nameValue = firstFlagValue(parsed, "-name");
      const targetTokens = nameValue ? [nameValue] : pathValue ? [pathValue] : parsed.positionals;
      const split = splitTargets(targetTokens);
      const atom = makeAtom({
        kind: "create",
        tool: "powershell",
        toolName: prog.name,
        verb: "create",
        paths: split.paths,
        names: split.names,
        detail: itemType === "directory" ? "directory" : null,
      });
      return { noise: false, atoms: [atom], programKey: prog.key, raw: rawText };
    }
    case "move-item":
    case "copy-item": {
      const destination = firstFlagValue(parsed, "-destination");
      const split = splitTargets(
        [...pathValues, ...parsed.positionals],
        destination ? [destination] : [],
      );
      const atom = makeAtom({
        kind: action.kind,
        tool: "powershell",
        toolName: prog.name,
        verb: action.verb,
        paths: split.paths,
        names: split.names,
      });
      return { noise: false, atoms: [atom], programKey: prog.key, raw: rawText };
    }
    case "remove-item": {
      const split = splitTargets([...pathValues, ...parsed.positionals]);
      const atom = makeAtom({
        kind: "delete",
        tool: "powershell",
        toolName: prog.name,
        verb: "remove",
        paths: split.paths,
        names: split.names,
      });
      return { noise: false, atoms: [atom], programKey: prog.key, raw: rawText };
    }
    case "invoke-webrequest":
    case "invoke-restmethod": {
      const url = firstFlagValue(parsed, "-uri") ?? parsed.positionals.find(isUrlToken);
      const urls = url ? [url] : [];
      const atom = makeAtom({
        kind: "download",
        tool: "powershell",
        toolName: prog.name,
        verb: "download",
        urls,
      });
      return { noise: false, atoms: [atom], programKey: prog.key, raw: rawText };
    }
    default: {
      const split = splitTargets([...pathValues, ...parsed.positionals]);
      if (action.kind === "inspect" && action.verb === "command") {
        const atom = makeAtom({
          kind: "inspect",
          tool: "powershell",
          toolName: prog.name,
          verb: "command",
          names: split.names.length > 0 ? split.names : split.paths,
        });
        return { noise: false, atoms: [atom], programKey: prog.key, raw: rawText };
      }
      const atom = makeAtom({
        kind: action.kind,
        tool: "powershell",
        toolName: prog.name,
        verb: action.verb,
        paths: split.paths,
        names: split.names,
      });
      return { noise: false, atoms: [atom], programKey: prog.key, raw: rawText };
    }
  }
}

// Tool profiles

const SCRIPT_INTERPRETERS = new Set([
  "python",
  "node",
  "tsx",
  "ts-node",
  "ruby",
  "perl",
  "php",
  "lua",
]);

function inlineDatabaseVerb(raw: string): string | null {
  const lower = raw.toLowerCase();
  if (!/\bsqlite3?\b|\bpsql\b|\bmysql\b|\bstatev2\.sqlite\b|\bsqlcmd\b|\bmongosh\b/u.test(lower)) {
    return null;
  }
  if (/\bbackup\b|\.backup\b/u.test(lower)) return "backup";
  if (/\brestore\b/u.test(lower)) return "restore";
  if (/\bmigrat/u.test(lower)) return "migrate";
  if (/\bseed\b/u.test(lower)) return "seed";
  return "query";
}

function classifyInterpreter(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome | null {
  const optional = prog.key === "deno" || prog.key === "bun";
  if (!SCRIPT_INTERPRETERS.has(prog.key) && !optional) return null;

  if (optional) {
    const first = args.find((token) => !token.startsWith("-"));
    if (!first || !isPathLikeToken(first)) return null;
  }

  for (let i = 0; i < args.length; i += 1) {
    const token = args[i]!;
    const lower = token.toLowerCase();
    if (lower === "-m" && prog.key === "python") {
      const moduleName = args[i + 1];
      if (moduleName) {
        const innerTokens = [moduleName, ...args.slice(i + 2)];
        return classifyArgv(innerTokens, rawText);
      }
    }
    if (
      lower === "-c" ||
      lower === "-e" ||
      lower === "--eval" ||
      lower === "-p" ||
      lower === "--print"
    ) {
      const dbVerb = inlineDatabaseVerb(rawText);
      if (dbVerb) {
        return {
          noise: false,
          atoms: [
            makeAtom({
              kind: "database",
              tool: prog.key,
              toolName: prog.name,
              verb: dbVerb,
            }),
          ],
          programKey: prog.key,
          raw: rawText,
        };
      }
      return {
        noise: false,
        atoms: [
          makeAtom({
            kind: "run",
            tool: prog.key,
            toolName: prog.name,
            verb: "script",
            inline: true,
          }),
        ],
        programKey: prog.key,
        raw: rawText,
      };
    }
  }

  const versionOrHelp = hasVersionOrHelp(args);
  if (versionOrHelp) {
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "inspect",
          tool: prog.key,
          toolName: prog.name,
          verb: versionOrHelp,
          names: [commandToolDisplayName(prog.key)],
        }),
      ],
      programKey: prog.key,
      raw: rawText,
    };
  }

  const valueFlags = new Set(["-m", "-W", "-X", "--require", "--loader", "--import"]);
  const script = args.find((token, index) => {
    if (token.startsWith("-")) return false;
    const previous = index > 0 ? args[index - 1] : undefined;
    return !(previous && valueFlags.has(previous) && !token.toLowerCase().endsWith(".py"));
  });
  if (script) {
    const split = splitTargets([script]);
    if (split.paths.length === 0 && split.names.length === 0) split.names.push(basenameOf(script));
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "run",
          tool: prog.key,
          toolName: prog.name,
          verb: "script",
          paths: split.paths,
          names: split.names,
        }),
      ],
      programKey: prog.key,
      raw: rawText,
    };
  }
  if (optional) return null;

  return {
    noise: false,
    atoms: [
      makeAtom({
        kind: "run",
        tool: prog.key,
        toolName: prog.name,
        verb: null,
      }),
    ],
    programKey: prog.key,
    raw: rawText,
  };
}

const VCS_TOOLS = new Set(["git", "hg", "svn", "jj"]);

function classifyVcs(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  const globalValueFlags = new Set([
    "-c",
    "-C",
    "--git-dir",
    "--work-tree",
    "--namespace",
    "--super-prefix",
    "--config-env",
    "--exec-path",
    "--attr-source",
  ]);
  let index = 0;
  for (; index < args.length; index += 1) {
    const token = args[index]!;
    if (!token.startsWith("-")) break;
    if (token === "--") {
      index += 1;
      break;
    }
    if (token.includes("=")) continue;
    if (globalValueFlags.has(token)) {
      index += 1;
    }
  }
  const sub = (args[index] ?? "").toLowerCase();
  const rest = args.slice(index + 1);
  if (!sub) {
    const versionOrHelp = hasVersionOrHelp(args);
    if (versionOrHelp) {
      return {
        noise: false,
        atoms: [
          makeAtom({
            kind: "inspect",
            tool: prog.key,
            toolName: prog.name,
            verb: versionOrHelp,
            names: [commandToolDisplayName(prog.key)],
          }),
        ],
        programKey: prog.key,
        raw: rawText,
      };
    }
    return {
      noise: false,
      atoms: [makeAtom({ kind: "command", tool: prog.key, toolName: prog.name })],
      programKey: prog.key,
      raw: rawText,
    };
  }

  const vcsAtom = (init: Omit<AtomInit, "tool" | "toolName">): SegmentOutcome => ({
    noise: false,
    atoms: [
      makeAtom({
        ...init,
        tool: prog.key,
        toolName: prog.name,
        subcommand: init.subcommand ?? sub,
      }),
    ],
    programKey: prog.key,
    raw: rawText,
  });

  switch (sub) {
    case "clone": {
      const parsed = parseArgs(
        rest,
        new Set([
          "--depth",
          "--branch",
          "-b",
          "--origin",
          "-o",
          "--config",
          "-c",
          "--reference",
          "--separate-git-dir",
          "-j",
          "--jobs",
          "--filter",
          "--shallow-since",
          "--shallow-exclude",
          "--template",
          "-u",
          "--upload-pack",
        ]),
      );
      const url = parsed.positionals.find(
        (token) => isUrlToken(token) || /^[^/\s]+@[^:\s]+:/u.test(token) || token.includes("://"),
      );
      const destination = parsed.positionals.filter((token) => token !== url)[0];
      const repo = destination ?? (url ? repoNameFromUrl(url) : undefined) ?? url;
      return vcsAtom({
        kind: "vcs",
        verb: "clone",
        names: repo ? [basenameOf(repo.replace(/\.git$/iu, ""))] : [],
      });
    }
    case "checkout":
    case "switch": {
      const createFlags = new Set([
        "-b",
        "-B",
        "-c",
        "-C",
        "--orphan",
        "--create",
        "--force-create",
      ]);
      const parsed = parseArgs(rest, createFlags);
      const branch = firstFlagValue(parsed, ...createFlags);
      if (branch) {
        const base = parsed.positionals[0];
        return vcsAtom({
          kind: "vcs",
          verb: "branch-create",
          names: base ? [branch, base] : [branch],
        });
      }
      const ref = parsed.positionals[0];
      return vcsAtom({
        kind: "vcs",
        verb: "checkout",
        names: ref ? [ref] : [],
      });
    }
    case "fetch": {
      const parsed = parseArgs(rest);
      const remote = parsed.positionals[0];
      return vcsAtom({
        kind: "vcs",
        verb: "fetch",
        names: remote ? [remote] : [],
        detail: hasAnyFlag(parsed, "--tags", "-t") ? "tags" : null,
      });
    }
    case "config": {
      const parsed = parseArgs(rest, new Set(["--file", "-f", "--blob", "--type"]));
      const key = parsed.positionals[0] ?? "";
      return vcsAtom({
        kind: "vcs",
        verb: "config",
        detail: /^user\./u.test(key) ? "identity" : "settings",
      });
    }
    case "status":
      return vcsAtom({ kind: "vcs", verb: "status" });
    case "log":
      return vcsAtom({ kind: "vcs", verb: "log" });
    case "diff": {
      const parsed = parseArgs(rest, new Set(["-U", "--unified", "--diff-filter"]));
      const paths = splitTargets(parsed.positionals).paths;
      return vcsAtom({ kind: "vcs", verb: "diff", paths });
    }
    case "remote": {
      const first = rest.find((token) => !token.startsWith("-"));
      const action = (first ?? "").toLowerCase();
      if (
        action === "add" ||
        action === "set-url" ||
        action === "rename" ||
        action === "remove" ||
        action === "rm"
      ) {
        const positions = rest.filter(
          (token, i) => !token.startsWith("-") && !(i > 0 && rest[i - 1] === "--"),
        );
        const name = positions[1];
        const verb =
          action === "remove" || action === "rm"
            ? "remote-remove"
            : action === "add" || action === "set-url"
              ? "remote-add"
              : "remote-list";
        return vcsAtom({ kind: "vcs", verb, names: name ? [name] : [] });
      }
      return vcsAtom({ kind: "vcs", verb: "remote-list" });
    }
    case "add": {
      const parsed = parseArgs(rest);
      const targets = splitTargets(parsed.positionals);
      return vcsAtom({
        kind: "vcs",
        verb: "add",
        paths: targets.paths,
        names: targets.names,
      });
    }
    case "commit": {
      return vcsAtom({ kind: "vcs", verb: "commit" });
    }
    case "push": {
      const parsed = parseArgs(rest, new Set(["-o", "--push-option", "--repo", "--receive-pack"]));
      const remote = parsed.positionals[1] ?? parsed.positionals[0];
      return vcsAtom({ kind: "vcs", verb: "push", names: remote ? [remote] : [] });
    }
    case "pull": {
      const parsed = parseArgs(rest, new Set(["-s", "--strategy", "-X", "--strategy-option"]));
      const remote = parsed.positionals[0];
      return vcsAtom({ kind: "vcs", verb: "pull", names: remote ? [remote] : [] });
    }
    case "merge": {
      const parsed = parseArgs(
        rest,
        new Set(["-m", "--message", "-s", "--strategy", "-X", "--strategy-option"]),
      );
      const ref = parsed.positionals[0];
      return vcsAtom({ kind: "vcs", verb: "merge", names: ref ? [ref] : [] });
    }
    case "rebase": {
      const parsed = parseArgs(
        rest,
        new Set(["--onto", "--exec", "-x", "-s", "--strategy", "-X", "--strategy-option"]),
      );
      const ref = parsed.positionals[0];
      return vcsAtom({ kind: "vcs", verb: "rebase", names: ref ? [ref] : [] });
    }
    case "cherry-pick":
    case "revert": {
      const parsed = parseArgs(rest, new Set(["-m", "--mainline", "-s", "--strategy", "-X"]));
      const ref = parsed.positionals[0];
      return vcsAtom({ kind: "vcs", verb: sub, names: ref ? [ref] : [] });
    }
    case "reset": {
      const parsed = parseArgs(rest, new Set(["--pathspec-from-file"]));
      const ref = parsed.positionals[0];
      return vcsAtom({ kind: "vcs", verb: "reset", names: ref ? [ref] : [] });
    }
    case "restore": {
      const parsed = parseArgs(rest, new Set(["-s", "--source"]));
      const targets = splitTargets(parsed.positionals);
      return vcsAtom({ kind: "vcs", verb: "restore", paths: targets.paths, names: targets.names });
    }
    case "stash": {
      const action = (rest.find((token) => !token.startsWith("-")) ?? "").toLowerCase();
      const verb =
        action === "pop" || action === "apply"
          ? "stash-pop"
          : action === "list"
            ? "stash-list"
            : "stash";
      return vcsAtom({ kind: "vcs", verb });
    }
    case "branch": {
      const parsed = parseArgs(
        rest,
        new Set(["--contains", "--merged", "--no-merged", "--sort", "--format", "--points-at"]),
      );
      const names = parsed.positionals;
      if (hasAnyFlag(parsed, "--show-current")) {
        return vcsAtom({ kind: "vcs", verb: "branch-current" });
      }
      if (hasAnyFlag(parsed, "-d", "-D", "--delete")) {
        return vcsAtom({ kind: "vcs", verb: "branch-delete", names });
      }
      if (hasAnyFlag(parsed, "-m", "-M", "--move")) {
        return vcsAtom({ kind: "vcs", verb: "branch-rename", names });
      }
      if (hasAnyFlag(parsed, "-c", "-C", "--copy")) {
        return vcsAtom({ kind: "vcs", verb: "branch-copy", names });
      }
      if (
        names[0] !== undefined &&
        !hasAnyFlag(parsed, "-l", "--list", "-a", "--all", "-r", "--remotes", "-v", "-vv")
      ) {
        return vcsAtom({ kind: "vcs", verb: "branch-create", names: [names[0]] });
      }
      return vcsAtom({ kind: "vcs", verb: "branch-list", names });
    }
    case "tag": {
      const parsed = parseArgs(
        rest,
        new Set(["--contains", "--points-at", "--sort", "--format", "-m", "--message"]),
      );
      if (hasAnyFlag(parsed, "-l", "--list") || parsed.positionals.length === 0) {
        const pattern = parsed.positionals[0];
        return vcsAtom({ kind: "vcs", verb: "tag-list", names: pattern ? [pattern] : [] });
      }
      return vcsAtom({ kind: "vcs", verb: "tag-create", names: [parsed.positionals[0]!] });
    }
    case "show": {
      const parsed = parseArgs(rest);
      const ref = parsed.positionals[0];
      return vcsAtom({ kind: "vcs", verb: "show", names: ref ? [ref] : [] });
    }
    case "blame": {
      const parsed = parseArgs(rest);
      const file = parsed.positionals[0];
      return vcsAtom({ kind: "vcs", verb: "blame", names: file ? [file] : [] });
    }
    case "worktree": {
      const action = (rest.find((token) => !token.startsWith("-")) ?? "list").toLowerCase();
      const verb =
        action === "add"
          ? "worktree-add"
          : action === "remove"
            ? "worktree-remove"
            : "worktree-list";
      return vcsAtom({ kind: "vcs", verb });
    }
    case "grep": {
      const parsed = parseArgs(rest, new Set(["-e", "-f", "-m", "-A", "-B", "-C", "--max-count"]));
      const patterns = allFlagValues(parsed, "-e");
      const positionals = [...parsed.positionals];
      if (patterns.length === 0 && positionals.length > 0) {
        patterns.push(positionals.shift()!);
      }
      const paths = positionals.filter((token) => !isUrlToken(token) && !token.startsWith("$"));
      return {
        noise: false,
        atoms: [
          makeAtom({
            kind: "search",
            tool: prog.key,
            toolName: prog.name,
            verb: "search",
            patterns,
            paths,
            subcommand: sub,
          }),
        ],
        programKey: prog.key,
        raw: rawText,
      };
    }
    default:
      return vcsAtom({ kind: "command", verb: sub, subcommand: sub });
  }
}

const GH_VALUE_FLAGS = new Set([
  "--user",
  "-u",
  "--hostname",
  "-h",
  "--git-protocol",
  "-p",
  "--json",
  "-q",
  "--jq",
  "--template",
  "-t",
  "--repo",
  "-R",
  "--title",
  "--body",
  "-b",
  "--base",
  "--head",
  "--assignee",
  "--label",
  "--milestone",
  "--limit",
  "-L",
  "--state",
  "-s",
  "--author",
  "--search",
  "--visibility",
  "--description",
  "-d",
  "--source",
  "--remote",
  "--method",
  "-X",
  "-f",
  "--raw-field",
  "-F",
  "--field",
  "--input",
  "--preview",
  "--cache",
  "--notes",
  "--notes-file",
  "--target",
]);

const GH_PAIRS: Readonly<Record<string, string>> = {
  "auth status": "auth-status",
  "auth switch": "auth-switch",
  "auth login": "auth-login",
  "auth logout": "auth-logout",
  "repo fork": "repo-fork",
  "repo view": "repo-view",
  "repo delete": "repo-delete",
  "repo set-default": "repo-set-default",
  "repo clone": "repo-clone",
  "repo create": "repo-create",
  "repo list": "repo-list",
  api: "api",
  "pr create": "pr-create",
  "pr view": "pr-view",
  "pr list": "pr-list",
  "pr checks": "pr-checks",
  "pr status": "pr-status",
  "pr merge": "pr-merge",
  "pr checkout": "pr-checkout",
  "pr diff": "pr-diff",
  "pr close": "pr-close",
  "pr reopen": "pr-reopen",
  "pr edit": "pr-edit",
  "pr comment": "pr-comment",
  "pr review": "pr-review",
  "issue create": "issue-create",
  "issue view": "issue-view",
  "issue list": "issue-list",
  "issue close": "issue-close",
  "issue reopen": "issue-reopen",
  "issue comment": "issue-comment",
  "issue edit": "issue-edit",
  "release create": "release-create",
  "release view": "release-view",
  "release list": "release-list",
  "run list": "run-list",
  "run view": "run-view",
  "run watch": "run-watch",
  "workflow run": "workflow-run",
  "cache delete": "cache-delete",
  "cache list": "cache-list",
  "secret list": "secret-list",
  "secret set": "secret-set",
  "secret delete": "secret-delete",
  "variable list": "variable-list",
  "variable set": "variable-set",
  "variable delete": "variable-delete",
  "ssh-key list": "ssh-key-list",
  "ssh-key add": "ssh-key-add",
  "gist create": "gist-create",
  "gist list": "gist-list",
  "gist view": "gist-view",
};

function classifyGitHub(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  const words: string[] = [];
  for (const token of args) {
    if (token.startsWith("-")) break;
    words.push(token.toLowerCase());
    if (words.length >= 2) break;
  }
  if (words.length === 0) {
    const versionOrHelp = hasVersionOrHelp(args);
    if (versionOrHelp) {
      return {
        noise: false,
        atoms: [
          makeAtom({
            kind: "inspect",
            tool: prog.key,
            toolName: prog.name,
            verb: versionOrHelp,
            names: ["GitHub"],
          }),
        ],
        programKey: prog.key,
        raw: rawText,
      };
    }
    return {
      noise: false,
      atoms: [makeAtom({ kind: "github", tool: prog.key, toolName: prog.name })],
      programKey: prog.key,
      raw: rawText,
    };
  }
  const first = words[0]!;
  if (first === "api") {
    const rest = args.slice(args.findIndex((token) => !token.startsWith("-")) + 1);
    const parsed = parseArgs(rest, GH_VALUE_FLAGS);
    const endpoint = parsed.positionals[0];
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "github",
          tool: prog.key,
          toolName: prog.name,
          verb: "api",
          subcommand: "api",
          names: endpoint ? [endpoint] : [],
        }),
      ],
      programKey: prog.key,
      raw: rawText,
    };
  }
  const pair = words.length >= 2 ? `${first} ${words[1]}` : first;
  const verb = GH_PAIRS[pair] ?? `${first}-${words[1] ?? "info"}`;
  // Locate the tokens after the group/action words to find positional targets.
  let seen = 0;
  let restIndex = args.length;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i]!.startsWith("-")) continue;
    seen += 1;
    if (seen === (words.length >= 2 ? 2 : 1)) {
      restIndex = i + 1;
      break;
    }
  }
  const rest = args.slice(restIndex);
  const parsed = parseArgs(rest, GH_VALUE_FLAGS);
  const target =
    parsed.positionals.find((token) => !isUrlToken(token)) ??
    firstFlagValue(parsed, "--user", "-u", "--repo", "-R", "--source");
  const isMutation =
    /^repo-(?:fork|delete|set-default|create)$/u.test(verb) ||
    /^pr-(?:merge|create|close|reopen)$/u.test(verb) ||
    /^issue-(?:create|close|reopen)$/u.test(verb) ||
    /^release-create$/u.test(verb) ||
    /^secret-(?:set|delete)$/u.test(verb) ||
    /^variable-(?:set|delete)$/u.test(verb) ||
    /^cache-delete$/u.test(verb) ||
    /^workflow-run$/u.test(verb);
  return {
    noise: false,
    atoms: [
      makeAtom({
        kind: "github",
        tool: prog.key,
        toolName: prog.name,
        verb,
        subcommand: words.join(" "),
        names: target ? [target] : [],
        detail: isMutation ? "mutation" : null,
      }),
    ],
    programKey: prog.key,
    raw: rawText,
  };
}

function classifySearch(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  if (prog.key === "rg") {
    const parsed = parseArgs(args, RG_VALUE_FLAGS);
    const patterns = allFlagValues(parsed, "-e", "--regexp");
    const filesMode = hasAnyFlag(parsed, "--files");
    const positionals = [...parsed.positionals];
    if (!filesMode && patterns.length === 0 && positionals.length > 0) {
      patterns.push(positionals.shift()!);
    }
    const paths = positionals.filter((token) => !isUrlToken(token) && !token.startsWith("$"));
    return searchOutcome(
      prog,
      {
        kind: "search",
        verb: filesMode ? "files" : "search",
        patterns,
        paths,
      },
      rawText,
    );
  }
  if (prog.key === "select-string") {
    const parsed = parseArgs(args, PS_VALUE_FLAGS);
    const patterns = allFlagValues(parsed, "-pattern");
    const positionals = [...parsed.positionals];
    if (patterns.length === 0 && positionals.length > 0) {
      patterns.push(positionals.shift()!);
    }
    const paths = [
      ...allFlagValues(parsed, "-path", "-literalpath"),
      ...positionals.filter((token) => !token.startsWith("$")),
    ];
    return searchOutcome(prog, { kind: "search", verb: "search", patterns, paths }, rawText);
  }
  if (prog.key === "find") {
    const parsed = parseArgs(args, FIND_VALUE_FLAGS);
    const patterns = allFlagValues(
      parsed,
      "-name",
      "-iname",
      "-path",
      "-ipath",
      "-wholename",
      "-iwholename",
      "-regex",
      "-iregex",
    );
    const paths = parsed.positionals.filter((token) => !token.startsWith("$"));
    return searchOutcome(
      prog,
      {
        kind: "search",
        verb: patterns.length > 0 ? "files" : "search",
        patterns,
        paths,
      },
      rawText,
    );
  }
  if (prog.key === "grep" || prog.key === "ag" || prog.key === "ack" || prog.key === "fzf") {
    const parsed = parseArgs(args, GREP_VALUE_FLAGS);
    const patterns = allFlagValues(parsed, "-e", "--regexp");
    const positionals = [...parsed.positionals];
    if (patterns.length === 0 && positionals.length > 0) {
      patterns.push(positionals.shift()!);
    }
    const paths = positionals.filter((token) => !isUrlToken(token) && !token.startsWith("$"));
    return searchOutcome(prog, { kind: "search", verb: "search", patterns, paths }, rawText);
  }
  return classifyGeneric(prog, args, rawText);
}

function classifyRead(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  const valueFlags =
    prog.key === "sed"
      ? new Set(["-e", "--expression", "-f", "--file"])
      : prog.key === "head" || prog.key === "tail"
        ? new Set(["-n", "-c", "--lines", "--bytes"])
        : new Set<string>();
  if (
    prog.key === "sed" &&
    args.some((token) => token === "-i" || token.startsWith("-i") || token === "--in-place")
  ) {
    const parsed = parseArgs(args, valueFlags);
    const targets = splitTargets(parsed.positionals);
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "edit",
          tool: prog.key,
          toolName: prog.name,
          verb: "edit",
          paths: targets.paths,
          names: targets.names,
        }),
      ],
      programKey: prog.key,
      raw: rawText,
    };
  }
  const parsed = parseArgs(args, valueFlags);
  const positionals = [...parsed.positionals];
  if (
    prog.key === "sed" &&
    allFlagValues(parsed, "-e", "--expression", "-f", "--file").length === 0 &&
    positionals.length > 1
  ) {
    positionals.shift();
  }
  const targets = splitTargets(positionals);
  return {
    noise: false,
    atoms: [
      makeAtom({
        kind: "read",
        tool: prog.key,
        toolName: prog.name,
        verb: "read",
        paths: targets.paths,
        names: targets.names,
      }),
    ],
    programKey: prog.key,
    raw: rawText,
  };
}

function classifyList(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  const parsed = parseArgs(
    args,
    new Set(["--color", "--format", "--sort", "-I", "-w", "-T", "--ignore", "--exclude"]),
  );
  const targets = splitTargets(parsed.positionals);
  return {
    noise: false,
    atoms: [
      makeAtom({
        kind: "list",
        tool: prog.key,
        toolName: prog.name,
        verb: "list",
        paths: targets.paths,
        names: targets.names,
      }),
    ],
    programKey: prog.key,
    raw: rawText,
  };
}

function classifyInspect(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  if (prog.key === "test-path" || prog.key === "get-item" || prog.key === "get-itemproperty") {
    return classifyCmdlet(prog, args, rawText);
  }
  const powerShellTool =
    prog.key === "get-command" || prog.key === "get-help" || prog.key === "get-filehash";
  const parsed = parseArgs(
    args,
    powerShellTool
      ? PS_VALUE_FLAGS
      : new Set(["--format", "-c", "--bytes", "-n", "--lines", "--max-depth"]),
  );
  const targets = splitTargets(parsed.positionals);
  const versionOrHelp = hasVersionOrHelp(args);
  if (versionOrHelp) {
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "inspect",
          tool: powerShellTool ? "powershell" : prog.key,
          toolName: prog.name,
          verb: versionOrHelp,
          names: [commandToolDisplayName(prog.key)],
        }),
      ],
      programKey: prog.key,
      raw: rawText,
    };
  }
  const isLookup = prog.key === "which" || prog.key === "where" || prog.key === "command";
  const isPowerShellLookup = prog.key === "get-command" || prog.key === "get-help";
  const atom = makeAtom({
    kind: "inspect",
    tool: powerShellTool ? "powershell" : prog.key,
    toolName: prog.name,
    verb: isPowerShellLookup
      ? prog.key === "get-help"
        ? "help"
        : "command"
      : isLookup
        ? "which"
        : "inspect",
    paths: targets.paths,
    names: targets.names,
  });
  return { noise: false, atoms: [atom], programKey: prog.key, raw: rawText };
}

function classifyWrite(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  if (prog.key === "set-content" || prog.key === "out-file" || prog.key === "add-content") {
    return classifyCmdlet(prog, args, rawText);
  }
  const valueFlags = new Set(["-n", "--lines", "-c", "--bytes"]);
  const parsed = parseArgs(args, valueFlags);
  const targets = splitTargets(parsed.positionals);
  return {
    noise: false,
    atoms: [
      makeAtom({
        kind: "write",
        tool: prog.key,
        toolName: prog.name,
        verb: "write",
        paths: targets.paths,
        names: targets.names,
      }),
    ],
    programKey: prog.key,
    raw: rawText,
  };
}

function classifyMutationTool(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome | null {
  const key = prog.key;
  if (key === "remove-item" || key === "move-item" || key === "copy-item" || key === "new-item") {
    return classifyCmdlet(prog, args, rawText);
  }
  const parsed = parseArgs(
    args,
    new Set(["-t", "--target-directory", "-S", "--suffix", "-m", "--mode", "-b", "--backup"]),
  );
  const targets = splitTargets(parsed.positionals);
  if (key === "rm" || key === "del" || key === "erase" || key === "rmdir" || key === "unlink") {
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "delete",
          tool: key,
          toolName: prog.name,
          verb: "remove",
          paths: targets.paths,
          names: targets.names,
        }),
      ],
      programKey: key,
      raw: rawText,
    };
  }
  if (key === "mv" || key === "move" || key === "ren" || key === "rename") {
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "move",
          tool: key,
          toolName: prog.name,
          verb: "move",
          paths: targets.paths,
          names: targets.names,
        }),
      ],
      programKey: key,
      raw: rawText,
    };
  }
  if (key === "cp" || key === "copy") {
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "copy",
          tool: key,
          toolName: prog.name,
          verb: "copy",
          paths: targets.paths,
          names: targets.names,
        }),
      ],
      programKey: key,
      raw: rawText,
    };
  }
  if (key === "mkdir" || key === "md") {
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "create",
          tool: key,
          toolName: prog.name,
          verb: "create",
          paths: targets.paths,
          names: targets.names,
          detail: "directory",
        }),
      ],
      programKey: key,
      raw: rawText,
    };
  }
  if (key === "touch") {
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "create",
          tool: key,
          toolName: prog.name,
          verb: "create",
          paths: targets.paths,
          names: targets.names,
        }),
      ],
      programKey: key,
      raw: rawText,
    };
  }
  return null;
}

function classifyDownload(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  if (prog.key === "irm" || prog.key === "iwr") {
    const parsed = parseArgs(args, PS_VALUE_FLAGS);
    const url = firstFlagValue(parsed, "-uri") ?? parsed.positionals.find(isUrlToken);
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "download",
          tool: prog.key,
          toolName: prog.name,
          verb: "download",
          urls: url ? [url] : [],
        }),
      ],
      programKey: prog.key,
      raw: rawText,
    };
  }
  const parsed = parseArgs(
    args,
    new Set([
      "-o",
      "--output",
      "-d",
      "--data",
      "-H",
      "--header",
      "-X",
      "--request",
      "-u",
      "--user",
      "-A",
      "--user-agent",
      "-e",
      "--referer",
      "-b",
      "--cookie",
      "-c",
      "--cookie-jar",
      "--connect-timeout",
      "-m",
      "--max-time",
      "--retry",
      "-T",
      "--upload-file",
      "-F",
      "--form",
    ]),
  );
  const url = parsed.positionals.find(isUrlToken);
  const urls = url ? [url] : [];
  const output = firstFlagValue(parsed, "-o", "--output");
  const names = output ? [basenameOf(output)] : [];
  return {
    noise: false,
    atoms: [
      makeAtom({
        kind: "download",
        tool: prog.key,
        toolName: prog.name,
        verb: "download",
        urls,
        names,
      }),
    ],
    programKey: prog.key,
    raw: rawText,
  };
}

const DATABASE_TOOLS = new Set([
  "sqlite3",
  "psql",
  "mysql",
  "mongosh",
  "mongo",
  "redis-cli",
  "sqlcmd",
]);

function classifyDatabase(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  const words = args
    .filter((token) => !token.startsWith("-"))
    .map((token) => token.toLowerCase().replace(/^\./u, ""));
  let verb = "query";
  for (const word of words) {
    if (/\bbackup\b|^backup$/u.test(word)) verb = "backup";
    else if (/\brestore\b/u.test(word)) verb = "restore";
    else if (/\bmigrat/u.test(word)) verb = "migrate";
    else if (/\bseed\b/u.test(word)) verb = "seed";
    else if (/\bdump\b/u.test(word)) verb = "dump";
    else if (/\bschema\b|\btables\b|\bdescribe\b/u.test(word)) verb = "schema";
    else if (/\bquery\b|\bselect\b/u.test(word)) verb = "query";
  }
  const parsed = parseArgs(args);
  const db = parsed.positionals.find(isPathLikeToken);
  return {
    noise: false,
    atoms: [
      makeAtom({
        kind: "database",
        tool: prog.key,
        toolName: prog.name,
        verb,
        paths: db ? [db] : [],
      }),
    ],
    programKey: prog.key,
    raw: rawText,
  };
}

function classifyProcess(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  if (
    prog.key === "get-process" ||
    prog.key === "get-ciminstance" ||
    prog.key === "get-service" ||
    prog.key === "stop-process" ||
    prog.key === "start-service" ||
    prog.key === "stop-service" ||
    prog.key === "restart-service"
  ) {
    return classifyCmdlet(prog, args, rawText);
  }
  const parsed = parseArgs(
    args,
    new Set(["-u", "--user", "-p", "--pid", "-s", "--signal", "-o", "--format"]),
  );
  const targets = splitTargets(parsed.positionals);
  const stopVerb = prog.key === "kill" || prog.key === "pkill" || prog.key === "taskkill";
  return {
    noise: false,
    atoms: [
      makeAtom({
        kind: "process",
        tool: prog.key,
        toolName: prog.name,
        verb: stopVerb ? "stop" : "inspect",
        paths: targets.paths,
        names: targets.names,
      }),
    ],
    programKey: prog.key,
    raw: rawText,
  };
}

const SSH_VALUE_FLAGS = new Set([
  "-B",
  "-b",
  "-c",
  "-D",
  "-E",
  "-e",
  "-F",
  "-I",
  "-i",
  "-J",
  "-L",
  "-l",
  "-m",
  "-O",
  "-o",
  "-P",
  "-p",
  "-Q",
  "-R",
  "-S",
  "-W",
  "-w",
]);

function classifySsh(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  let destination: string | undefined;
  let loginUser: string | undefined;
  const remoteTokens: string[] = [];
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i]!;
    if (destination !== undefined) {
      remoteTokens.push(token);
      continue;
    }
    if (token === "--") continue;
    if (token.startsWith("-") && token.length > 1) {
      if (SSH_VALUE_FLAGS.has(token)) {
        const value = args[i + 1];
        if (token === "-l" && value) loginUser = value;
        if (value !== undefined) i += 1;
      } else if (token.length > 2 && SSH_VALUE_FLAGS.has(token.slice(0, 2))) {
        if (token.startsWith("-l")) loginUser = token.slice(2);
      }
      continue;
    }
    destination = token;
  }

  let target: string | null = null;
  if (destination) {
    const scheme = /^ssh:\/\//iu.test(destination);
    target = destination.replace(/^ssh:\/\//iu, "").replace(/\/+$/u, "");
    if (scheme) target = target.replace(/:\d+$/u, "");
    if (loginUser && !target.includes("@")) target = `${loginUser}@${target}`;
  }
  const connectAtom = makeAtom({
    kind: "network",
    tool: prog.key,
    toolName: prog.name,
    verb: "connect",
    names: target ? [target] : [],
  });
  const remoteCommand = remoteTokens.join(" ").trim();
  const remoteAtoms =
    remoteCommand && remoteCommand !== "-" ? classifyCommandInternal(remoteCommand, 1).atoms : [];
  return {
    noise: false,
    atoms: [connectAtom, ...remoteAtoms],
    programKey: prog.key,
    raw: rawText,
  };
}

function classifyContainerTool(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  if (prog.key !== "docker") return classifyGeneric(prog, args, rawText);
  const globalValueFlags = new Set([
    "-H",
    "--host",
    "--context",
    "-c",
    "--config",
    "-l",
    "--log-level",
    "--tlscacert",
    "--tlscert",
    "--tlskey",
  ]);
  let actionIndex = -1;
  for (let i = 0; i < args.length; i += 1) {
    const token = args[i]!;
    if (token === "--") {
      actionIndex = i + 1;
      break;
    }
    if (!token.startsWith("-")) {
      actionIndex = i;
      break;
    }
    if (globalValueFlags.has(token)) i += 1;
  }
  const action = (args[actionIndex] ?? "").toLowerCase();
  if (action !== "pull" && action !== "push") return classifyGeneric(prog, args, rawText);
  const parsed = parseArgs(args.slice(actionIndex + 1), new Set(["--platform"]));
  const image = parsed.positionals[0];
  return {
    noise: false,
    atoms: [
      makeAtom({
        kind: "download",
        tool: prog.key,
        toolName: prog.name,
        verb: action,
        names: image ? [image] : [],
      }),
    ],
    programKey: prog.key,
    raw: rawText,
  };
}

function classifyNetwork(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  const parsed = parseArgs(args, new Set(["-p", "-i", "-c", "--count", "--port", "-l", "--user"]));
  const targets = splitTargets(parsed.positionals);
  const verb =
    prog.key === "telnet" || prog.key === "nc"
      ? "connect"
      : prog.key === "ping"
        ? "ping"
        : "inspect";
  return {
    noise: false,
    atoms: [
      makeAtom({
        kind: "network",
        tool: prog.key,
        toolName: prog.name,
        verb,
        paths: targets.paths,
        names: targets.names,
      }),
    ],
    programKey: prog.key,
    raw: rawText,
  };
}

function classifySystemService(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome {
  const action = (args.find((token) => !token.startsWith("-")) ?? "").toLowerCase();
  const parsed = parseArgs(args);
  const targets = splitTargets(parsed.positionals.slice(1));
  const verb =
    action === "stop"
      ? "stop"
      : action === "start" || action === "restart" || action === "reload"
        ? "start"
        : action === "list-units" || action === "list" || action === "list-unit-files"
          ? "list"
          : "inspect";
  const kind: CommandActionKind = verb === "start" ? "start" : verb === "list" ? "list" : "process";
  return {
    noise: false,
    atoms: [
      makeAtom({
        kind,
        tool: prog.key,
        toolName: prog.name,
        verb,
        names: targets.names,
        paths: targets.paths,
      }),
    ],
    programKey: prog.key,
    raw: rawText,
  };
}

function classifyStaticMethod(
  tokens: ReadonlyArray<string>,
  method: string,
  rawText: string,
): SegmentOutcome {
  const lower = method.toLowerCase();
  const args = tokens.slice(1);
  const split = splitTargets(args);
  if (split.paths.length === 0 && split.names.length === 0) {
    const quotedPaths = [...rawText.matchAll(/['"]([^'"]+\.[A-Za-z0-9]{1,10})['"]/gu)]
      .map((match) => match[1]!)
      .filter((value) => isPathLikeToken(value));
    const fromText = splitTargets(quotedPaths);
    split.paths.push(...fromText.paths);
    split.names.push(...fromText.names);
  }
  const tool = "io";
  const toolName = "IO";
  if (lower.startsWith("write") || lower.startsWith("append")) {
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "write",
          tool,
          toolName,
          verb: "save",
          paths: split.paths,
          names: split.names,
        }),
      ],
      programKey: tool,
      raw: rawText,
    };
  }
  if (lower.startsWith("delete")) {
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "delete",
          tool,
          toolName,
          verb: "remove",
          paths: split.paths,
          names: split.names,
        }),
      ],
      programKey: tool,
      raw: rawText,
    };
  }
  if (lower.startsWith("move")) {
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "move",
          tool,
          toolName,
          verb: "move",
          paths: split.paths,
          names: split.names,
        }),
      ],
      programKey: tool,
      raw: rawText,
    };
  }
  if (lower.startsWith("copy")) {
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "copy",
          tool,
          toolName,
          verb: "copy",
          paths: split.paths,
          names: split.names,
        }),
      ],
      programKey: tool,
      raw: rawText,
    };
  }
  if (lower.startsWith("createdirectory") || lower === "create") {
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "create",
          tool,
          toolName,
          verb: "create",
          paths: split.paths,
          names: split.names,
          detail: lower.startsWith("createdirectory") ? "directory" : null,
        }),
      ],
      programKey: tool,
      raw: rawText,
    };
  }
  return {
    noise: false,
    atoms: [
      makeAtom({
        kind: "inspect",
        tool,
        toolName,
        verb: "inspect",
        paths: split.paths,
        names: split.names,
      }),
    ],
    programKey: tool,
    raw: rawText,
  };
}

function classifyLauncher(
  prog: ProgramName,
  args: ReadonlyArray<string>,
  rawText: string,
): SegmentOutcome | null {
  if (!LAUNCHER_KEYS.has(prog.key)) return null;
  const valueFlags = new Set([
    "-p",
    "--package",
    "--from",
    "--with",
    "--spec",
    "--python",
    "-c",
    "--call",
  ]);
  let index = 0;
  for (; index < args.length; index += 1) {
    const token = args[index]!;
    if (token === "--") {
      index += 1;
      break;
    }
    if (!token.startsWith("-")) break;
    if (valueFlags.has(token)) index += 1;
  }
  const inner = args.slice(index);
  if (inner.length === 0) return null;
  return classifyArgv(inner, rawText);
}

function classifyArgv(tokens: ReadonlyArray<string>, rawText: string): SegmentOutcome {
  const first = tokens[0]!;
  const staticMethod = /^\[(?:System\.)?IO\.(?:File|Directory)\]::([A-Za-z]+)/iu.exec(first);
  if (staticMethod) return classifyStaticMethod(tokens, staticMethod[1]!, rawText);
  const prog = programFromToken(first);
  if (!prog) return NOISE_OUTCOME;
  const args = tokens.slice(1);

  if (isNoiseProgram(prog.key)) return NOISE_OUTCOME;

  if (prog.key === "compare-object") {
    const parsed = parseArgs(args, new Set(["-property", "-syncwindow", "-culture"]));
    const [firstOperand, secondOperand] = parsed.positionals;
    if (firstOperand && secondOperand) {
      return {
        noise: false,
        atoms: [
          makeAtom({
            kind: "inspect",
            tool: prog.key,
            toolName: prog.name,
            verb: "compare",
            names: [firstOperand, secondOperand],
          }),
        ],
        programKey: prog.key,
        raw: rawText,
      };
    }
  }

  if (SHELL_KEYS.has(prog.key)) {
    const payload = shellPayload(tokens, prog.key);
    if (payload !== null) {
      const inner = classifyCommandInternal(payload, 1);
      return {
        noise: inner.atoms.length === 0,
        atoms: inner.atoms,
        programKey: prog.key,
        raw: rawText,
      };
    }
    const inner = classifyInterpreter(prog, args, rawText);
    if (inner) return inner;
    return {
      noise: false,
      atoms: [makeAtom({ kind: "run", tool: prog.key, toolName: prog.name, verb: "run" })],
      programKey: prog.key,
      raw: rawText,
    };
  }

  const launcher = classifyLauncher(prog, args, rawText);
  if (launcher) return launcher;

  if (
    prog.key === "start-process" ||
    prog.key === "expand-archive" ||
    prog.key === "compress-archive" ||
    prog.key === "invoke-expression"
  ) {
    return classifyCmdlet(prog, args, rawText);
  }
  if (VCS_TOOLS.has(prog.key)) return classifyVcs(prog, args, rawText);
  if (prog.key === "gh") return classifyGitHub(prog, args, rawText);

  const interpreter = classifyInterpreter(prog, args, rawText);
  if (interpreter) return interpreter;

  if (prog.key === "vp" || prog.key === "vite") {
    const vpVersion = hasVersionOrHelp(args);
    if (vpVersion && args.every((token) => token.startsWith("-"))) {
      return {
        noise: false,
        atoms: [
          makeAtom({
            kind: "inspect",
            tool: prog.key,
            toolName: prog.name,
            verb: vpVersion,
            names: ["Vite+"],
          }),
        ],
        programKey: prog.key,
        raw: rawText,
      };
    }
    if (args.length === 0) {
      return {
        noise: false,
        atoms: [makeAtom({ kind: "install", tool: "vp", toolName: prog.name, verb: "install" })],
        programKey: prog.key,
        raw: rawText,
      };
    }
  }
  if (prog.key === "yarn" && args.length === 0) {
    return {
      noise: false,
      atoms: [makeAtom({ kind: "install", tool: "yarn", toolName: prog.name, verb: "install" })],
      programKey: prog.key,
      raw: rawText,
    };
  }

  if (
    prog.key === "rg" ||
    prog.key === "select-string" ||
    prog.key === "find" ||
    prog.key === "grep" ||
    prog.key === "ag" ||
    prog.key === "ack" ||
    prog.key === "fzf"
  ) {
    return classifySearch(prog, args, rawText);
  }
  if (
    prog.key === "cat" ||
    prog.key === "head" ||
    prog.key === "tail" ||
    prog.key === "less" ||
    prog.key === "more" ||
    prog.key === "bat" ||
    prog.key === "type" ||
    prog.key === "sed"
  ) {
    return classifyRead(prog, args, rawText);
  }
  if (
    prog.key === "ls" ||
    prog.key === "dir" ||
    prog.key === "tree" ||
    prog.key === "du" ||
    prog.key === "df"
  ) {
    return classifyList(prog, args, rawText);
  }
  if (
    prog.key === "get-childitem" ||
    prog.key === "get-content" ||
    prog.key === "test-path" ||
    prog.key === "get-item" ||
    prog.key === "get-itemproperty" ||
    prog.key === "select-string"
  ) {
    return classifyCmdlet(prog, args, rawText);
  }
  if (
    prog.key === "stat" ||
    prog.key === "file" ||
    prog.key === "wc" ||
    prog.key === "which" ||
    prog.key === "where" ||
    prog.key === "command" ||
    prog.key === "get-command" ||
    prog.key === "get-help" ||
    prog.key === "get-filehash" ||
    prog.key === "strings"
  ) {
    return classifyInspect(prog, args, rawText);
  }
  if (
    prog.key === "set-content" ||
    prog.key === "out-file" ||
    prog.key === "add-content" ||
    prog.key === "tee"
  ) {
    return classifyWrite(prog, args, rawText);
  }
  const mutation = classifyMutationTool(prog, args, rawText);
  if (mutation) return mutation;
  if (
    prog.key === "curl" ||
    prog.key === "wget" ||
    prog.key === "irm" ||
    prog.key === "iwr" ||
    prog.key === "invoke-webrequest" ||
    prog.key === "invoke-restmethod"
  ) {
    return classifyDownload(prog, args, rawText);
  }
  if (DATABASE_TOOLS.has(prog.key)) return classifyDatabase(prog, args, rawText);
  if (
    prog.key === "ps" ||
    prog.key === "top" ||
    prog.key === "tasklist" ||
    prog.key === "kill" ||
    prog.key === "pkill" ||
    prog.key === "taskkill" ||
    prog.key === "lsof" ||
    prog.key === "get-process" ||
    prog.key === "get-ciminstance" ||
    prog.key === "get-service" ||
    prog.key === "stop-process" ||
    prog.key === "start-service" ||
    prog.key === "stop-service" ||
    prog.key === "restart-service"
  ) {
    return classifyProcess(prog, args, rawText);
  }
  if (prog.key === "systemctl" || prog.key === "service") {
    return classifySystemService(prog, args, rawText);
  }
  if (prog.key === "ssh") return classifySsh(prog, args, rawText);
  if (
    prog.key === "telnet" ||
    prog.key === "nc" ||
    prog.key === "ping" ||
    prog.key === "dig" ||
    prog.key === "nslookup" ||
    prog.key === "traceroute" ||
    prog.key === "ifconfig" ||
    prog.key === "ip"
  ) {
    return classifyNetwork(prog, args, rawText);
  }
  if (
    prog.key === "config" ||
    prog.key === "configure" ||
    prog.key === "setting" ||
    prog.key === "settings" ||
    prog.key === "auth" ||
    prog.key === "login" ||
    prog.key === "logout"
  ) {
    const parsed = parseArgs(args);
    const targets = splitTargets(parsed.positionals);
    return {
      noise: false,
      atoms: [
        makeAtom({
          kind: "config",
          tool: prog.key,
          toolName: prog.name,
          verb: prog.key,
          paths: targets.paths,
          names: targets.names,
        }),
      ],
      programKey: prog.key,
      raw: rawText,
    };
  }

  if (prog.key === "docker") return classifyContainerTool(prog, args, rawText);

  return classifyGeneric(prog, args, rawText);
}

// Command-level pipeline handling and compound merging

interface ParsedSegment {
  readonly text: string;
  readonly separatorFromPrev: string | null;
}

function splitCommandSegments(command: string): ParsedSegment[] {
  const segments: ParsedSegment[] = [];
  let remaining: string | null = command;
  let separatorFromPrev: string | null = null;
  let guard = 0;
  while (remaining !== null && remaining.trim() !== "" && guard < 64) {
    guard += 1;
    const withoutComments = commandWithoutLeadingShellComments(remaining);
    if (withoutComments === null) break;
    const split = splitFirstShellCommand(withoutComments);
    segments.push({ text: split.firstCommand, separatorFromPrev });
    separatorFromPrev = split.separator;
    remaining = split.remainingCommand;
  }
  return segments;
}

function innerParenthesizedExpression(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("(")) return null;
  let depth = 0;
  let quote: "'" | '"' | null = null;
  let escaping = false;
  for (let i = 0; i < trimmed.length; i += 1) {
    const char = trimmed[i]!;
    if (escaping) {
      escaping = false;
      continue;
    }
    if (char === "\\" && quote !== "'") {
      escaping = true;
      continue;
    }
    if (quote !== null) {
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (char === "(") depth += 1;
    else if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        const inner = trimmed.slice(1, i).trim();
        return inner.length > 0 ? inner : null;
      }
    }
  }
  return null;
}

const POWER_SHELL_CONTROL_KEYWORDS = new Set([
  "if",
  "elseif",
  "else",
  "for",
  "foreach",
  "while",
  "do",
  "until",
  "switch",
  "try",
  "catch",
  "finally",
  "trap",
  "function",
  "filter",
  "then",
  "do",
]);

function withoutBraces(tokens: ReadonlyArray<string>): string[] {
  return tokens.filter((token) => token !== "{" && token !== "}");
}

function withAssignedTo(outcome: SegmentOutcome, assignedTo: string | undefined): SegmentOutcome {
  if (!assignedTo || outcome.atoms.length === 0) return outcome;
  const [first, ...rest] = outcome.atoms;
  return { ...outcome, atoms: [{ ...first!, assignedTo }, ...rest] };
}

function looksLikePowerShellExpressionStart(text: string): boolean {
  return (
    text.startsWith("$") ||
    text.startsWith("@") ||
    text.startsWith("'") ||
    text.startsWith('"') ||
    text.startsWith("`") ||
    text.startsWith("{") ||
    text.startsWith("(") ||
    (text.startsWith("[") && !PS_STATIC_METHOD.test(text)) ||
    /^[+-]?(?:\d|\.\d)/u.test(text)
  );
}

function classifySegmentText(segment: string, _depth: number): SegmentOutcome {
  const inner = innerParenthesizedExpression(segment);
  const text = inner ?? segment;
  if (PS_QUOTED_STATEMENT.test(text.trim())) return NOISE_OUTCOME;
  let commandText = text;
  let assignedTo: string | undefined;
  for (let guard = 0; guard < 8; guard += 1) {
    const assignment = PS_SEGMENT_ASSIGNMENT.exec(commandText);
    if (!assignment) break;
    assignedTo ??= assignment[1];
    commandText = commandText.slice(assignment[0].length).trim();
    if (!commandText || looksLikePowerShellExpressionStart(commandText)) return NOISE_OUTCOME;
  }
  const tokenized = tokenizeCommandSegment(commandText);
  if (!tokenized) return NOISE_OUTCOME;
  const unwrapped = unwrapCommandTokens(tokenized.tokens);
  if (!unwrapped) return NOISE_OUTCOME;
  const tokens = unwrapped.tokens;
  const target = unwrapped.assignedTo ?? assignedTo;
  if (unwrapped.assignedTo && isPowerShellValueExpression(tokens[0]!)) return NOISE_OUTCOME;
  const first = tokens[0]!.toLowerCase();
  if (POWER_SHELL_CONTROL_KEYWORDS.has(first)) {
    if (first === "function" || first === "filter") return NOISE_OUTCOME;
    const brace = tokens.indexOf("{");
    if (brace >= 0) {
      const body = withoutBraces(tokens.slice(brace + 1));
      if (body.length === 0) return NOISE_OUTCOME;
      const bodyUnwrapped = unwrapCommandTokens(body);
      if (!bodyUnwrapped || bodyUnwrapped.tokens.length === 0) return NOISE_OUTCOME;
      if (bodyUnwrapped.assignedTo && isPowerShellValueExpression(bodyUnwrapped.tokens[0]!)) {
        return NOISE_OUTCOME;
      }
      const outcome = classifyArgv(bodyUnwrapped.tokens, text);
      return withAssignedTo(outcome, bodyUnwrapped.assignedTo ?? target);
    }
    if (first === "then" || first === "do" || first === "else") {
      const rest = withoutBraces(tokens.slice(1));
      if (rest.length === 0) return NOISE_OUTCOME;
      const restUnwrapped = unwrapCommandTokens(rest);
      if (!restUnwrapped || restUnwrapped.tokens.length === 0) return NOISE_OUTCOME;
      if (restUnwrapped.assignedTo && isPowerShellValueExpression(restUnwrapped.tokens[0]!)) {
        return NOISE_OUTCOME;
      }
      const outcome = classifyArgv(restUnwrapped.tokens, text);
      return withAssignedTo(outcome, restUnwrapped.assignedTo ?? target);
    }
    return NOISE_OUTCOME;
  }
  const cleaned = withoutBraces(tokens);
  if (cleaned.length === 0) return NOISE_OUTCOME;
  const outcome = classifyArgv(cleaned, text);
  return withAssignedTo(outcome, target);
}

function isPipeline(separator: string | null): boolean {
  return separator === "|" || separator === "|&";
}

const BOOTSTRAP_TOOLS: Readonly<Record<string, string>> = {
  "vite.plus": "Vite+",
  "viteplus.dev": "Vite+",
  "sh.rustup.rs": "Rust",
  "raw.githubusercontent.com": "script",
};

function bootstrapAtom(download: CommandActionAtom): CommandActionAtom {
  const url = download.urls[0] ?? "";
  const host = stripUrlScheme(url).split("/")[0]?.toLowerCase() ?? "";
  const name = BOOTSTRAP_TOOLS[host] ?? (host || null);
  return makeAtom({
    kind: "bootstrap",
    tool: download.tool,
    toolName: download.toolName,
    verb: "install-script",
    names: name ? [name] : [],
    urls: download.urls,
    paths: [],
    detail: host && !BOOTSTRAP_TOOLS[host] ? host : null,
  });
}

function classifyCommandInternal(command: string, depth: number): CommandIntent {
  if (depth > 6) return { command, atoms: [] };
  const segments = splitCommandSegments(command);
  if (segments.length === 0) return { command, atoms: [] };
  const outcomes = segments.map((segment) => ({
    segment,
    outcome: classifySegmentText(segment.text, depth),
  }));

  const collected: CommandActionAtom[] = [];
  let index = 0;
  while (index < outcomes.length) {
    const group = [outcomes[index]!];
    index += 1;
    while (index < outcomes.length && isPipeline(outcomes[index]!.segment.separatorFromPrev)) {
      group.push(outcomes[index]!);
      index += 1;
    }
    const meaningful = group.filter(
      (entry) => !entry.outcome.noise && entry.outcome.atoms.length > 0,
    );
    if (meaningful.length === 0) continue;
    const first = meaningful[0]!.outcome;
    const last = meaningful[meaningful.length - 1]!.outcome;

    // `irm URL | iex`, `curl URL | sh` — installer piped into a shell.
    const executor = meaningful
      .slice(1)
      .find(
        (entry) =>
          entry.outcome.programKey !== null && PIPE_EXECUTOR_KEYS.has(entry.outcome.programKey),
      );
    if (first.atoms[0]?.kind === "download" && executor) {
      collected.push(bootstrapAtom(first.atoms[0]));
      continue;
    }

    // `rg --files dir | rg pattern` or `cat file | grep pattern` — list/read piped into search.
    const listFiles = first.atoms.find(
      (atom) => (atom.kind === "list" || atom.kind === "search") && atom.verb === "files",
    );
    const searchStage = meaningful
      .slice(1)
      .map((entry) => entry.outcome.atoms.find((atom) => atom.kind === "search"))
      .find((atom) => atom !== undefined);
    if ((listFiles || first.atoms[0]?.kind === "read") && searchStage) {
      const scope = (listFiles ?? first.atoms[0])?.paths ?? [];
      collected.push(
        makeAtom({
          ...searchStage,
          verb: listFiles ? "files" : "search",
          paths: scope,
        }),
      );
      continue;
    }

    // A meaningful pipeline keeps its first real stage; downstream formatting stages are noise.
    collected.push(...first.atoms);
    void last;
  }

  const finalized = finalizeAtoms(collected);
  return { command, atoms: finalized };
}

const RANK_BY_KIND: Readonly<Record<CommandActionKind, number>> = {
  build: 5,
  check: 4,
  test: 4,
  install: 5,
  bootstrap: 5,
  run: 3,
  start: 3,
  search: 3,
  read: 2,
  list: 2,
  inspect: 2,
  write: 5,
  create: 4,
  edit: 5,
  copy: 5,
  move: 5,
  delete: 6,
  download: 4,
  vcs: 3,
  github: 3,
  process: 2,
  database: 3,
  config: 4,
  network: 3,
  command: 0,
};

function isVcsMutation(verb: string | null): boolean {
  if (!verb) return false;
  return (
    verb === "clone" ||
    verb === "branch-create" ||
    verb === "commit" ||
    verb === "push" ||
    verb === "pull" ||
    verb === "merge" ||
    verb === "rebase" ||
    verb === "cherry-pick" ||
    verb === "revert" ||
    verb === "reset" ||
    verb === "restore" ||
    verb === "stash" ||
    verb === "stash-pop" ||
    verb === "tag-create" ||
    verb === "remote-add" ||
    verb === "remote-remove" ||
    verb === "add" ||
    verb === "worktree-add" ||
    verb === "worktree-remove"
  );
}

function atomRank(atom: CommandActionAtom): number {
  if (atom.kind === "vcs") return isVcsMutation(atom.verb) ? 5 : 3;
  if (atom.kind === "network" && atom.verb === "connect") return 5;
  if (atom.kind === "github") return atom.detail === "mutation" ? 5 : 3;
  if (atom.kind === "config") return atom.verb?.startsWith("auth") ? 4 : 4;
  return RANK_BY_KIND[atom.kind];
}

function atomDedupeKey(atom: CommandActionAtom): string {
  if (atom.kind === "process") return `process\u0001${atom.verb ?? ""}`;
  return [
    atom.kind,
    atom.verb ?? "",
    atom.paths.join("\u0000"),
    atom.names.join("\u0000"),
    atom.patterns.join("\u0000"),
    atom.urls.join("\u0000"),
    atom.assignedTo ?? "",
  ].join("\u0001");
}

function pathKey(value: string): string {
  return value
    .replaceAll("\\", "/")
    .replace(/^(?:\/\/\?|\/\?)\/+(?=[A-Za-z]:\/)/u, "")
    .replace(/\/+$/u, "")
    .replace(/^\.\//u, "")
    .toLowerCase();
}

function finalizeAtoms(atoms: ReadonlyArray<CommandActionAtom>): CommandActionAtom[] {
  let list = [...atoms];

  // Create/New-Item targeting only a shell variable or an unexpanded directory is setup noise
  // when another action describes the same compound command.
  if (list.length > 1) {
    list = list.filter(
      (atom) => !(atom.kind === "create" && atom.paths.length === 0 && atom.names.length === 0),
    );
  }

  // Drop a trailing inspect of a target another action already covers (`read f; stat f`).
  const coveredKinds = new Set<CommandActionKind>([
    "read",
    "write",
    "edit",
    "create",
    "delete",
    "move",
    "copy",
    "list",
  ]);
  list = list.filter((atom) => {
    if (atom.kind !== "inspect") return true;
    const keys = new Set(
      [...atom.paths, ...atom.names].map(pathKey).filter((key) => key.length > 0),
    );
    if (keys.size === 0) return true;
    return !list.some((other) => {
      if (other === atom || !coveredKinds.has(other.kind)) return false;
      const otherKeys = [...other.paths, ...other.names].map(pathKey);
      return otherKeys.some((key) => {
        if (keys.has(key)) return true;
        const otherBase = pathKey(basenameOf(key));
        return [...keys].some(
          (candidate) =>
            (!key.includes("/") || !candidate.includes("/")) &&
            pathKey(basenameOf(candidate)) === otherBase,
        );
      });
    });
  });

  // Deduplicate repeated actions.
  const seen = new Set<string>();
  const unique: CommandActionAtom[] = [];
  for (const atom of list) {
    const key = atomDedupeKey(atom);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(atom);
  }
  list = unique;
  if (list.length <= 1) return list;

  let primaryIndex = 0;
  let primaryRank = atomRank(list[0]!);
  for (let i = 1; i < list.length; i += 1) {
    const rank = atomRank(list[i]!);
    if (rank > primaryRank) {
      primaryIndex = i;
      primaryRank = rank;
    }
  }
  if (primaryIndex === 0) return list;
  const primary = list[primaryIndex]!;
  return [primary, ...list.filter((_, i) => i !== primaryIndex)];
}

// Public classifier

const intentCache = new Map<string, CommandIntent>();
const MAX_CACHE_ENTRIES = 500;

export function classifyCommand(command: string, windowsHost = false): CommandIntent {
  const key = `${windowsHost ? "w" : "p"}\u0000${command}`;
  const cached = intentCache.get(key);
  if (cached) return cached;
  const previousWindowsPaths = windowsPaths;
  windowsPaths = windowsHost;
  let intent: CommandIntent;
  try {
    intent = classifyCommandInternal(command, 0);
  } finally {
    windowsPaths = previousWindowsPaths;
  }
  if (intentCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = intentCache.keys().next().value;
    if (oldest !== undefined) intentCache.delete(oldest);
  }
  intentCache.set(key, intent);
  return intent;
}

export function primaryCommandAction(intent: CommandIntent): CommandActionAtom | null {
  return intent.atoms[0] ?? null;
}

// Label formatting

function lowerFirst(value: string): string {
  const first = value.charAt(0);
  return first >= "A" && first <= "Z" ? first.toLowerCase() + value.slice(1) : value;
}

function quoted(pattern: string): string {
  return pattern.startsWith('"') || pattern.startsWith("'") ? pattern : `"${pattern}"`;
}

function toolDisplayFor(atom: CommandActionAtom): string {
  return TOOL_DISPLAY_NAMES[atom.tool] ?? atom.toolName;
}

function vcsLabel(
  atom: CommandActionAtom,
  paths: ReadonlyArray<string>,
  resolve: M,
  toolDisplay: string,
): string {
  const name = atom.names[0];
  switch (atom.verb) {
    case "clone":
      return resolve(msg`Cloned ${{ repo: name ?? "repository" }}`);
    case "branch-create": {
      const branch = name ?? "branch";
      const from = atom.names[1];
      if (from) return resolve(msg`Created branch ${{ branch }} from ${{ ref: from }}`);
      return resolve(msg`Created branch ${{ branch }}`);
    }
    case "checkout":
      return name ? resolve(msg`Checked out ${{ ref: name }}`) : resolve(msg("Checked out files"));
    case "fetch": {
      const remote = name;
      if (atom.detail === "tags" && remote) return resolve(msg`Fetched tags from ${{ remote }}`);
      if (atom.detail === "tags") return resolve(msg("Fetched tags"));
      if (remote) return resolve(msg`Fetched from ${{ remote }}`);
      return resolve(msg("Fetched changes"));
    }
    case "config":
      return atom.detail === "identity"
        ? resolve(msg("Configured git identity"))
        : resolve(msg("Configured git settings"));
    case "status":
      return resolve(msg("Checked repo status"));
    case "log":
      return resolve(msg("Viewed commit history"));
    case "diff":
      return paths.length > 0
        ? resolve(msg`Viewed diff of ${{ target: paths.join(", ") }}`)
        : resolve(msg("Viewed diff"));
    case "remote-add":
      return name ? resolve(msg`Added remote ${{ remote: name }}`) : resolve(msg("Added remote"));
    case "remote-list":
      return resolve(msg("Listed remotes"));
    case "remote-remove":
      return name
        ? resolve(msg`Removed remote ${{ remote: name }}`)
        : resolve(msg("Removed remote"));
    case "add":
      return paths.length > 0
        ? resolve(msg`Staged ${{ target: paths.join(", ") }}`)
        : resolve(msg("Staged changes"));
    case "commit":
      return resolve(msg("Committed changes"));
    case "push":
      return name ? resolve(msg`Pushed ${{ target: name }}`) : resolve(msg("Pushed changes"));
    case "pull":
      return name ? resolve(msg`Pulled ${{ target: name }}`) : resolve(msg("Pulled changes"));
    case "merge":
      return name ? resolve(msg`Merged ${{ ref: name }}`) : resolve(msg("Merged changes"));
    case "rebase":
      return name ? resolve(msg`Rebased onto ${{ ref: name }}`) : resolve(msg("Rebased changes"));
    case "cherry-pick":
      return name
        ? resolve(msg`Cherry-picked ${{ ref: name }}`)
        : resolve(msg("Cherry-picked changes"));
    case "revert":
      return name ? resolve(msg`Reverted ${{ ref: name }}`) : resolve(msg("Reverted changes"));
    case "reset":
      return resolve(msg("Reset changes"));
    case "restore":
      return resolve(msg("Discarded changes"));
    case "stash":
      return resolve(msg("Stashed changes"));
    case "stash-pop":
      return resolve(msg("Restored stashed changes"));
    case "stash-list":
      return resolve(msg("Listed stashes"));
    case "branch-list":
      return resolve(msg("Listed branches"));
    case "branch-current":
      return resolve(msg("Checked current branch"));
    case "branch-delete":
      return name
        ? resolve(msg`Deleted branch ${{ branch: name }}`)
        : resolve(msg("Deleted branch"));
    case "branch-rename": {
      const from = atom.names[0];
      const to = atom.names[1];
      if (from && to) return resolve(msg`Renamed branch ${{ from }} → ${{ to }}`);
      return from
        ? resolve(msg`Renamed branch ${{ branch: from }}`)
        : resolve(msg("Renamed branch"));
    }
    case "branch-copy":
      return name ? resolve(msg`Copied branch ${{ branch: name }}`) : resolve(msg("Copied branch"));
    case "tag-list":
      return name
        ? resolve(msg`Listed tags matching ${{ pattern: name }}`)
        : resolve(msg("Listed tags"));
    case "tag-create":
      return name ? resolve(msg`Tagged ${{ name }}`) : resolve(msg("Created tag"));
    case "show":
      return name ? resolve(msg`Viewed commit ${{ ref: name }}`) : resolve(msg("Viewed commit"));
    case "blame":
      return name ? resolve(msg`Blamed ${{ file: name }}`) : resolve(msg("Blamed file"));
    case "worktree-list":
      return resolve(msg("Listed worktrees"));
    case "worktree-add":
      return resolve(msg("Added worktree"));
    case "worktree-remove":
      return resolve(msg("Removed worktree"));
    default:
      return atom.subcommand
        ? resolve(msg`Ran ${{ tool: toolDisplay }} ${{ subcommand: atom.subcommand }}`)
        : resolve(msg`Ran ${{ tool: toolDisplay }}`);
  }
}

function githubLabel(
  atom: CommandActionAtom,
  name: string | undefined,
  resolve: M,
  toolDisplay: string,
): string {
  switch (atom.verb) {
    case "auth-status":
      return resolve(msg("Checked GitHub auth"));
    case "auth-switch":
      return name
        ? resolve(msg`Switched GitHub account to ${{ account: name }}`)
        : resolve(msg("Switched GitHub account"));
    case "auth-login":
      return resolve(msg("Logged in to GitHub"));
    case "auth-logout":
      return resolve(msg("Logged out of GitHub"));
    case "repo-fork":
      return name ? resolve(msg`Forked ${{ repo: name }}`) : resolve(msg("Forked repository"));
    case "repo-view":
      return name ? resolve(msg`Viewed repo ${{ repo: name }}`) : resolve(msg("Viewed repository"));
    case "repo-delete":
      return name
        ? resolve(msg`Deleted repo ${{ repo: name }}`)
        : resolve(msg("Deleted repository"));
    case "repo-set-default":
      return name
        ? resolve(msg`Set default repo ${{ repo: name }}`)
        : resolve(msg("Set default repo"));
    case "repo-clone":
      return name ? resolve(msg`Cloned ${{ repo: name }}`) : resolve(msg("Cloned repository"));
    case "repo-create":
      return name
        ? resolve(msg`Created repo ${{ repo: name }}`)
        : resolve(msg("Created repository"));
    case "repo-list":
      return resolve(msg("Listed repositories"));
    case "api":
      return name
        ? resolve(msg`Queried GitHub API ${{ endpoint: name }}`)
        : resolve(msg("Queried GitHub API"));
    case "pr-create":
      return resolve(msg("Opened pull request"));
    case "pr-view":
      return resolve(msg("Viewed pull request"));
    case "pr-list":
      return resolve(msg("Listed pull requests"));
    case "pr-checks":
      return resolve(msg("Checked pull request checks"));
    case "pr-status":
      return resolve(msg("Checked pull request status"));
    case "pr-merge":
      return resolve(msg("Merged pull request"));
    case "pr-checkout":
      return resolve(msg("Checked out pull request"));
    case "pr-diff":
      return resolve(msg("Viewed pull request diff"));
    case "pr-close":
      return resolve(msg("Closed pull request"));
    case "pr-reopen":
      return resolve(msg("Reopened pull request"));
    case "pr-edit":
      return resolve(msg("Edited pull request"));
    case "pr-comment":
      return resolve(msg("Commented on pull request"));
    case "pr-review":
      return resolve(msg("Reviewed pull request"));
    case "issue-create":
      return resolve(msg("Opened issue"));
    case "issue-view":
      return resolve(msg("Viewed issue"));
    case "issue-list":
      return resolve(msg("Listed issues"));
    case "issue-close":
      return resolve(msg("Closed issue"));
    case "issue-reopen":
      return resolve(msg("Reopened issue"));
    case "issue-comment":
      return resolve(msg("Commented on issue"));
    case "issue-edit":
      return resolve(msg("Edited issue"));
    case "release-create":
      return resolve(msg("Published release"));
    case "release-view":
      return resolve(msg("Viewed release"));
    case "release-list":
      return resolve(msg("Listed releases"));
    case "run-list":
      return resolve(msg("Listed workflow runs"));
    case "run-view":
      return resolve(msg("Viewed workflow run"));
    case "run-watch":
      return resolve(msg("Watched workflow run"));
    case "workflow-run":
      return resolve(msg("Triggered workflow"));
    case "cache-delete":
      return resolve(msg("Cleared GitHub cache"));
    case "cache-list":
      return resolve(msg("Listed GitHub caches"));
    case "secret-list":
      return resolve(msg("Listed GitHub secrets"));
    case "secret-set":
      return resolve(msg("Set GitHub secret"));
    case "secret-delete":
      return resolve(msg("Removed GitHub secret"));
    case "variable-list":
      return resolve(msg("Listed GitHub variables"));
    case "variable-set":
      return resolve(msg("Set GitHub variable"));
    case "variable-delete":
      return resolve(msg("Removed GitHub variable"));
    case "ssh-key-list":
      return resolve(msg("Listed SSH keys"));
    case "ssh-key-add":
      return resolve(msg("Added SSH key"));
    case "gist-create":
      return resolve(msg("Created gist"));
    case "gist-list":
      return resolve(msg("Listed gists"));
    case "gist-view":
      return resolve(msg("Viewed gist"));
    default:
      return atom.subcommand
        ? resolve(msg`Ran ${{ tool: toolDisplay }} ${{ subcommand: atom.subcommand }}`)
        : resolve(msg`Ran ${{ tool: toolDisplay }}`);
  }
}

function atomLabelBase(
  atom: CommandActionAtom,
  formatPath: (path: string) => string,
  resolve: M,
): string {
  const paths = atom.paths.map(formatPath);
  const firstPath = paths[0];
  const firstName = atom.names[0];
  const toolDisplay = toolDisplayFor(atom);
  const target = firstPath ?? firstName ?? null;
  const extraCount = paths.length + atom.names.length - 1;
  const targetWithMore =
    target !== null ? (extraCount > 0 ? `${target} +${extraCount} more` : target) : null;

  switch (atom.kind) {
    case "build": {
      const builtTarget = targetWithMore && target !== "." ? targetWithMore : null;
      return builtTarget
        ? resolve(msg`Built ${{ target: builtTarget }}`)
        : resolve(msg("Built project"));
    }
    case "check": {
      const verb = atom.verb ?? "check";
      const action = atom.fix
        ? verb === "lint" || verb === "eslint" || verb === "oxlint"
          ? "Linted & fixed"
          : verb === "format" || verb === "fmt" || verb === "prettier" || verb === "biome"
            ? "Formatted"
            : verb === "typecheck" || verb === "tsc" || verb === "tsgo"
              ? "Typechecked & fixed"
              : "Checked & fixed"
        : verb === "lint" ||
            verb === "eslint" ||
            verb === "oxlint" ||
            verb === "stylelint" ||
            verb === "vet" ||
            verb === "clippy" ||
            verb === "rubocop"
          ? "Linted"
          : verb === "format" || verb === "fmt" || verb === "prettier" || verb === "biome"
            ? "Formatted"
            : verb === "typecheck" || verb === "tsc" || verb === "tsgo"
              ? "Typechecked"
              : "Checked";
      const count = paths.length;
      let subject: string | null = null;
      if (count > 1) subject = `${count} files`;
      else if (count === 1) subject = firstPath ?? null;
      else if (atom.names.length > 0) subject = atom.names[0]!;
      return subject
        ? resolve(msg`${{ action }} ${{ subject }}`)
        : resolve(msg`${{ action }} project`);
    }
    case "test": {
      const testTarget =
        targetWithMore &&
        target !== null &&
        target !== "." &&
        !target.includes("...") &&
        !/^(?:tests?|specs?)$/iu.test(target)
          ? targetWithMore
          : null;
      return testTarget
        ? resolve(msg`Ran tests in ${{ target: testTarget }}`)
        : resolve(msg("Ran tests"));
    }
    case "install": {
      if (atom.verb === "update" || atom.verb === "upgrade")
        return resolve(msg("Updated dependencies"));
      const packages = atom.names.filter(
        (name) => !/^(?:dependencies|deps|packages|global|save|dev)$/iu.test(name),
      );
      if (atom.verb === "uninstall" || atom.verb === "remove" || atom.verb === "rm") {
        return packages.length > 0
          ? resolve(msg`Uninstalled ${{ packages: packages.join(", ") }}`)
          : resolve(msg("Uninstalled packages"));
      }
      return packages.length > 0
        ? resolve(msg`Installed ${{ packages: packages.join(", ") }}`)
        : resolve(msg("Installed dependencies"));
    }
    case "bootstrap": {
      const name = firstName ?? atom.detail;
      return name ? resolve(msg`Installed ${{ name }}`) : resolve(msg("Ran installer"));
    }
    case "run": {
      if (atom.inline) return resolve(msg`Ran inline ${{ tool: toolDisplay }} script`);
      if (atom.verb === "deploy")
        return targetWithMore
          ? resolve(msg`Deployed ${{ target: targetWithMore }}`)
          : resolve(msg("Deployed project"));
      if (atom.verb === "publish")
        return targetWithMore
          ? resolve(msg`Published ${{ target: targetWithMore }}`)
          : resolve(msg("Published package"));
      if (atom.verb === "release")
        return targetWithMore
          ? resolve(msg`Released ${{ target: targetWithMore }}`)
          : resolve(msg("Created release"));
      return targetWithMore
        ? resolve(msg`Ran ${{ target: targetWithMore }}`)
        : resolve(msg`Ran ${{ tool: toolDisplay }}`);
    }
    case "start":
      return targetWithMore
        ? resolve(msg`Started ${{ target: targetWithMore }}`)
        : resolve(msg`Started ${{ tool: toolDisplay }}`);
    case "search": {
      const pattern = atom.patterns[0] ? quoted(atom.patterns[0]) : null;
      const scope = paths.join(", ");
      if (atom.verb === "files") {
        if (pattern && scope)
          return resolve(msg`Found files matching ${{ pattern }} in ${{ scope }}`);
        if (pattern) return resolve(msg`Found files matching ${{ pattern }}`);
        return scope ? resolve(msg`Found files in ${{ scope }}`) : resolve(msg("Found files"));
      }
      if (pattern && scope) return resolve(msg`Searched ${{ scope }} for ${{ pattern }}`);
      if (pattern) return resolve(msg`Searched for ${{ pattern }}`);
      if (scope) return resolve(msg`Searched ${{ scope }}`);
      return resolve(msg("Searched code"));
    }
    case "read":
      return targetWithMore
        ? resolve(msg`Read ${{ target: targetWithMore }}`)
        : resolve(msg("Read file"));
    case "list": {
      if (atom.verb === "files")
        return paths.length > 0
          ? resolve(msg`Listed files in ${{ scope: paths.join(", ") }}`)
          : resolve(msg("Listed files"));
      if (atom.detail) {
        return resolve(
          msg`Listed ${{ target: targetWithMore ?? "files" }} matching ${{ filter: atom.detail }}`,
        );
      }
      return targetWithMore
        ? resolve(msg`Listed ${{ target: targetWithMore }}`)
        : resolve(msg("Listed files"));
    }
    case "inspect": {
      const verb = atom.verb;
      if (verb === "compare") {
        const [first, second] = atom.names;
        if (first && second)
          return resolve(msg`Compared ${{ first: first }} and ${{ second: second }}`);
        return resolve(msg("Compared objects"));
      }
      if (verb === "exists")
        return targetWithMore
          ? resolve(msg`Checked ${{ target: targetWithMore }} exists`)
          : resolve(msg("Checked path exists"));
      if (verb === "version")
        return resolve(msg`Checked ${{ name: firstName ?? toolDisplay }} version`);
      if (verb === "help")
        return resolve(msg`Showed help for ${{ name: firstName ?? toolDisplay }}`);
      if (verb === "command" || verb === "which" || verb === "where") {
        return firstName
          ? resolve(msg`Checked available command ${{ name: firstName }}`)
          : resolve(msg("Checked available commands"));
      }
      return targetWithMore
        ? resolve(msg`Inspected ${{ target: targetWithMore }}`)
        : resolve(msg`Inspected ${{ tool: toolDisplay }}`);
    }
    case "write":
      if (atom.verb === "save")
        return targetWithMore
          ? resolve(msg`Saved ${{ target: targetWithMore }}`)
          : resolve(msg("Saved file"));
      return targetWithMore
        ? resolve(msg`Wrote ${{ target: targetWithMore }}`)
        : resolve(msg("Wrote file"));
    case "create": {
      if (atom.verb === "extract")
        return targetWithMore
          ? resolve(msg`Extracted ${{ target: targetWithMore }}`)
          : resolve(msg("Extracted archive"));
      if (atom.verb === "compress")
        return targetWithMore
          ? resolve(msg`Compressed ${{ target: targetWithMore }}`)
          : resolve(msg("Compressed files"));
      if (atom.detail === "directory")
        return targetWithMore
          ? resolve(msg`Created folder ${{ target: targetWithMore }}`)
          : resolve(msg("Created folder"));
      return targetWithMore
        ? resolve(msg`Created ${{ target: targetWithMore }}`)
        : resolve(msg("Created file"));
    }
    case "edit":
      return targetWithMore
        ? resolve(msg`Edited ${{ target: targetWithMore }}`)
        : resolve(msg("Edited files"));
    case "copy": {
      const from = firstPath ?? firstName;
      const to =
        atom.paths.length > 1
          ? formatPath(atom.paths[1]!)
          : atom.names.length > 1
            ? atom.names[1]!
            : null;
      if (from && to) return resolve(msg`Copied ${{ from }} to ${{ to }}`);
      if (from) return resolve(msg`Copied ${{ source: from }}`);
      return resolve(msg("Copied files"));
    }
    case "move": {
      const from = firstPath ?? firstName;
      const to =
        atom.paths.length > 1
          ? formatPath(atom.paths[1]!)
          : atom.names.length > 1
            ? atom.names[1]!
            : null;
      if (from && to) return resolve(msg`Moved ${{ from }} → ${{ to }}`);
      if (from) return resolve(msg`Moved ${{ target: from }}`);
      return resolve(msg("Moved files"));
    }
    case "delete":
      if (atom.verb === "clean" || atom.verb === "prune" || atom.verb === "purge")
        return targetWithMore
          ? resolve(msg`Cleaned ${{ target: targetWithMore }}`)
          : resolve(msg("Cleaned up"));
      return targetWithMore
        ? resolve(msg`Removed ${{ target: targetWithMore }}`)
        : resolve(msg("Removed files"));
    case "download": {
      if (atom.verb === "pull" || atom.verb === "push") {
        if (atom.verb === "pull") {
          return firstName
            ? resolve(msg`Pulled ${{ image: firstName }}`)
            : resolve(msg("Pulled image"));
        }
        return firstName
          ? resolve(msg`Pushed ${{ image: firstName }}`)
          : resolve(msg("Pushed image"));
      }
      const url = atom.urls[0];
      const shown = url ? stripUrlScheme(url) : (firstName ?? null);
      return shown
        ? resolve(msg`Downloaded ${{ target: shown }}`)
        : resolve(msg("Downloaded file"));
    }
    case "vcs":
      return vcsLabel(atom, paths, resolve, toolDisplay);
    case "github":
      return githubLabel(atom, firstName, resolve, toolDisplay);
    case "process":
      if (atom.verb === "stop" || atom.verb === "kill") {
        return firstName
          ? resolve(msg`Stopped process ${{ target: firstName }}`)
          : resolve(msg("Stopped process"));
      }
      return resolve(msg("Inspected processes"));
    case "database": {
      switch (atom.verb) {
        case "backup":
          return resolve(msg("Backed up database"));
        case "restore":
          return resolve(msg("Restored database"));
        case "migrate":
          return resolve(msg("Migrated database"));
        case "seed":
          return resolve(msg("Seeded database"));
        case "dump":
          return resolve(msg("Dumped database"));
        case "schema":
          return resolve(msg("Inspected database schema"));
        default:
          return resolve(msg("Queried database"));
      }
    }
    case "config": {
      if (atom.verb === "login" || atom.verb === "auth")
        return resolve(msg`Authenticated ${{ tool: toolDisplay }}`);
      if (atom.verb === "logout") return resolve(msg`Logged out of ${{ tool: toolDisplay }}`);
      return targetWithMore
        ? resolve(msg`Configured ${{ target: targetWithMore }}`)
        : resolve(msg`Configured ${{ tool: toolDisplay }}`);
    }
    case "network": {
      if (atom.verb === "connect")
        return firstName
          ? resolve(msg`Connected to ${{ target: firstName }}`)
          : resolve(msg("Opened network connection"));
      if (atom.verb === "ping")
        return firstName
          ? resolve(msg`Pinged ${{ target: firstName }}`)
          : resolve(msg("Pinged host"));
      return firstName
        ? resolve(msg`Inspected network ${{ target: firstName }}`)
        : resolve(msg`Inspected network with ${{ tool: toolDisplay }}`);
    }
    case "command":
    default:
      return atom.subcommand
        ? resolve(msg`Ran ${{ tool: toolDisplay }} ${{ subcommand: atom.subcommand }}`)
        : resolve(msg`Ran ${{ tool: toolDisplay }}`);
  }
}

function atomLabel(
  atom: CommandActionAtom,
  formatPath: (path: string) => string,
  resolve: M,
): string {
  const label = atomLabelBase(atom, formatPath, resolve);
  return atom.assignedTo ? resolve(msg`${{ label }} → ${{ variable: atom.assignedTo }}`) : label;
}

function commandActionAtomLabels(
  intent: CommandIntent,
  options: CommandActionLabelOptions,
): string[] {
  const resolve = options.resolve ?? mSource;
  const formatPath = options.formatPath ?? ((path: string) => path);
  return intent.atoms.map((atom) => atomLabel(atom, formatPath, resolve));
}

export interface CommandActionEntry {
  readonly label: string;
  readonly kind: CommandActionKind;
  readonly tool: string;
}

/** One label per classified action with its icon metadata; undefined for noise-only commands. */
export function formatCommandActionEntries(
  command: string,
  options: CommandActionLabelOptions = {},
): CommandActionEntry[] | undefined {
  const intent = classifyCommand(command, options.windowsHost ?? false);
  if (intent.atoms.length === 0) return undefined;
  const labels = commandActionAtomLabels(intent, options);
  return intent.atoms.map((atom, index) => ({
    label: labels[index]!,
    kind: atom.kind,
    tool: atom.tool,
  }));
}

/** One label per classified action, in display order; undefined for noise-only commands. */
export function formatCommandActionLines(
  command: string,
  options: CommandActionLabelOptions = {},
): string[] | undefined {
  return formatCommandActionEntries(command, options)?.map((entry) => entry.label);
}

export function formatCommandIntent(
  intent: CommandIntent,
  options: CommandActionLabelOptions = {},
): string | undefined {
  const resolve = options.resolve ?? mSource;
  const labels = commandActionAtomLabels(intent, options);
  if (labels.length === 0) return undefined;
  let label: string;
  if (labels.length === 1) {
    label = labels[0]!;
  } else if (labels.length === 2) {
    label = resolve(msg`${{ first: labels[0]! }} & ${{ second: lowerFirst(labels[1]!) }}`);
  } else {
    label = resolve(msg`${{ label: labels[0]! }} · +${{ count: String(labels.length - 1) }} more`);
  }
  const status = options.status;
  if (!status || status === "completed" || status === "idle") return label;
  switch (status) {
    case "inProgress":
      return resolve(msg`Running · ${{ label }}`);
    case "failed":
      return resolve(msg`Failed · ${{ label }}`);
    case "declined":
      return resolve(msg`Declined · ${{ label }}`);
    case "stopped":
      return resolve(msg`Stopped · ${{ label }}`);
  }
}

export function commandActionLabel(
  command: string,
  options: CommandActionLabelOptions = {},
): string | undefined {
  return formatCommandIntent(classifyCommand(command, options.windowsHost ?? false), options);
}
