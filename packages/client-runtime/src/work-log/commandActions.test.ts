import { describe, expect, it } from "vite-plus/test";

import {
  classifyCommand,
  commandActionLabel,
  formatCommandActionEntries,
  formatCommandActionLines,
  primaryCommandAction,
} from "./commandActions.js";

describe("commandActionLabel", () => {
  it.each([
    [
      "vp check --fix apps/web/src/a.ts apps/web/src/b.ts",
      { status: "inProgress" as const },
      "Running · Checked & fixed 2 files",
    ],
    ["vp check --fix apps/web/src/a.ts", {}, "Checked & fixed apps/web/src/a.ts"],
    ["vp build 2>&1 | Select-Object -Last 3", {}, "Built project"],
    [
      "vp build 2>&1 | Select-Object -Last 3; Test-Path dist\\index.html",
      { windowsHost: true, formatPath: (path: string) => path.replaceAll("\\", "/") },
      "Built project & checked dist/index.html exists",
    ],
    [
      "cd C:\\repo; rg -n 'mcp/logos|new URL\\(' apps/web/src | Select-Object -First 20",
      {},
      'Searched apps/web/src for "mcp/logos|new URL\\("',
    ],
    [
      'Get-ChildItem apps/web/src -Filter "*vite-env*" | Select-Object -First 10 Name',
      {},
      "Listed apps/web/src matching *vite-env*",
    ],
    [
      'Get-ChildItem apps/web/src -Filter "*vite-env*"',
      {},
      "Listed apps/web/src matching *vite-env*",
    ],
    [
      'rg --files apps/web/src | rg -i "icon|logo|svg" | Select-Object -First 80',
      {},
      'Found files matching "icon|logo|svg" in apps/web/src',
    ],
    [
      "$b64 = 'AAA'; $dir = 'C:\\tmp'; New-Item -ItemType Directory -Force -Path $dir | Out-Null; [IO.File]::WriteAllBytes((Join-Path $dir 'tencent-hy.png'), [Convert]::FromBase64String($b64)); Get-Item \"C:\\tmp\\tencent-hy.png\" | Select-Object FullName",
      { windowsHost: true },
      "Saved tencent-hy.png",
    ],
    [
      "python -c \"import sqlite3\\nsrc = sqlite3.connect('file:statev2.sqlite?mode=ro', uri=True)\\ndst = sqlite3.connect('copy.sqlite')\\nsrc.backup(dst)\"",
      {},
      "Backed up database",
    ],
    ["python verify_v3.py", {}, "Ran verify_v3.py"],
    ["node query.mjs", {}, "Ran query.mjs"],
    [
      "git -C t3code status -sb; git -C t3code log -1 --oneline",
      {},
      "Checked repo status & viewed commit history",
    ],
    [
      "git checkout -b feat/token-stats v0.1.17",
      {},
      "Created branch feat/token-stats from v0.1.17",
    ],
    [
      "git clone --filter=blob:none https://github.com/PirateTokenThemeSong/t3code.git t3code; git remote add upstream https://github.com/pingdotgg/t3code.git; git fetch upstream --tags; git tag -l v0.1.17",
      {},
      "Cloned t3code · +3 more",
    ],
    ['git config --local user.name "Pirate Token"', {}, "Configured git identity"],
    ["git branch --show-current", {}, "Checked current branch"],
    ["git branch", {}, "Listed branches"],
    ["git branch -a", {}, "Listed branches"],
    ["git branch feature/new", {}, "Created branch feature/new"],
    ["git branch -d feature/old", {}, "Deleted branch feature/old"],
    ["git branch -m old new", {}, "Renamed branch old → new"],
    [
      "gh auth switch --user PirateTokenThemeSong 2>&1 | Out-String; gh auth status 2>&1 | Out-String; gh repo fork pingdotgg/t3code --clone=false; Start-Sleep -Seconds 3; gh repo view PirateTokenThemeSong/t3code",
      {},
      "Forked pingdotgg/t3code · +3 more",
    ],
    ["gh repo delete letruxux/t3code --yes", {}, "Deleted repo letruxux/t3code"],
    [
      "irm https://vite.plus/ps1 | iex; vp --version",
      {},
      "Installed Vite+ & checked Vite+ version",
    ],
    ["vp i", {}, "Installed dependencies"],
    ["vp exec effect-tsgo --version", {}, "Checked effect-tsgo version"],
    ["node --version", {}, "Checked Node.js version"],
    [
      "Get-Command sqlite3 -ErrorAction SilentlyContinue | Select-Object Source",
      {},
      "Checked available command sqlite3",
    ],
    [
      '(Get-Item "C:\\Program Files\\T3 Code (Nightly).exe").VersionInfo | Format-List ProductVersion',
      { windowsHost: true },
      "Inspected C:\\Program Files\\T3 Code (Nightly).exe",
    ],
    [
      'Remove-Item -LiteralPath "C:\\repo\\t3code" -Force',
      { windowsHost: true },
      "Removed C:\\repo\\t3code",
    ],
    ['cmd /c rmdir /s /q "C:\\repo\\t3code"', { windowsHost: true }, "Removed C:\\repo\\t3code"],
    [
      "Test-Path C:\\repo\\public; Get-ChildItem C:\\repo\\public | Select-Object -First 10 Name",
      { windowsHost: true },
      "Listed C:\\repo\\public",
    ],
  ])("formats %j as %j", (command, options, expected) => {
    expect(commandActionLabel(command, options)).toBe(expected);
  });

  it.each([
    ["cargo build --release", "Built project"],
    ["cargo test --workspace", "Ran tests"],
    ["go build ./cmd/tool", "Built ./cmd/tool"],
    ["go test ./...", "Ran tests"],
    ["dotnet build", "Built project"],
    ["zig build", "Built project"],
    ["deno test", "Ran tests"],
    ["python -m pytest tests/unit", "Ran tests in tests/unit"],
    ["npm run check", "Checked project"],
    ["pnpm install", "Installed dependencies"],
    ["pnpm add react typescript", "Installed react, typescript"],
    ["yarn test", "Ran tests"],
    ["npx eslint src", "Linted src"],
    ["npx tsc --noEmit", "Typechecked project"],
    ["docker build .", "Built project"],
    ["docker compose up -d", "Started compose"],
    ["docker info --format '{{.ServerVersion}}'", "Inspected Docker"],
    [
      "docker info *> $null; if ($LASTEXITCODE -ne 0) { Start-Process \"C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe\"; for ($i = 0; $i -lt 45; $i++) { docker info *> $null; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep -Seconds 2 } }; docker info --format '{{.ServerVersion}}'",
      "Started Docker Desktop.exe & inspected Docker",
    ],
    ["docker pull ghcr.io/astral-sh/uv:0.9.5", "Pulled ghcr.io/astral-sh/uv:0.9.5"],
    ["docker push ghcr.io/astral-sh/uv:0.9.5", "Pushed ghcr.io/astral-sh/uv:0.9.5"],
    [
      "ssh -i \"C:\\Users\\Riccardo\\.ssh\\id_pi\" -o IdentitiesOnly=yes user@192.168.1.38 'docker pull ghcr.io/astral-sh/uv:0.9.5 2>&1 | tail -8'",
      "Connected to user@192.168.1.38 & pulled ghcr.io/astral-sh/uv:0.9.5",
    ],
    ["ssh -p 2222 -l root host uptime", "Connected to root@host & ran uptime"],
    ["ssh pi4 'systemctl restart nginx'", "Connected to pi4 & started nginx"],
    ["kubectl get pods", "Inspected pods"],
    ["frobnicate lint", "Linted project"],
    ["acme deploy prod", "Deployed prod"],
    ["zig test src/main.zig", "Ran tests in src/main.zig"],
    ['bash -lc "npm test"', "Ran tests"],
    ["git grep TODO src", 'Searched src for "TODO"'],
    ["cargo clippy -- -D warnings", "Linted project"],
    ["pip install requests", "Installed requests"],
    ["curl -o file.zip https://example.com/file.zip", "Downloaded example.com/file.zip"],
  ])("classifies unseen and cross-stack command %j as %j", (command, expected) => {
    expect(commandActionLabel(command)).toBe(expected);
  });

  it.each([
    ["vp check --fix a.ts", "check", "vp"],
    ["git status", "vcs", "git"],
    ["gh repo fork owner/repo", "github", "gh"],
    ["rg pattern src", "search", "rg"],
    ["cargo build", "build", "cargo"],
    ["kubectl get pods", "inspect", "kubectl"],
  ] as const)("reports the primary action for %j", (command, kind, tool) => {
    const primary = primaryCommandAction(classifyCommand(command));
    expect(primary?.kind).toBe(kind);
    expect(primary?.tool).toBe(tool);
  });

  it("returns undefined for noise-only commands instead of inventing an action", () => {
    expect(commandActionLabel("cd /tmp")).toBeUndefined();
    expect(commandActionLabel("Start-Sleep -Seconds 3")).toBeUndefined();
    expect(formatCommandActionLines("cd /tmp")).toBeUndefined();
  });

  it("treats PowerShell variable assignments as the command that ran, noting the target variable", () => {
    expect(commandActionLabel("$l=git diff --name-only 0c53da6..HEAD")).toBe(
      "Viewed diff of 0c53da6..HEAD → $l",
    );
    expect(commandActionLabel("$l = git diff --name-only 0c53da6..HEAD")).toBe(
      "Viewed diff of 0c53da6..HEAD → $l",
    );
    expect(commandActionLabel("$r = git diff --name-only 0c53da6..origin/main")).toBe(
      "Viewed diff of 0c53da6..origin/main → $r",
    );
    expect(commandActionLabel("$env:GH_TOKEN = gh auth token --user PirateTokenThemeSong")).toBe(
      "Ran GitHub auth token → $env:GH_TOKEN",
    );
    expect(commandActionLabel("$p = $repo.parent.full_name")).toBeUndefined();
    expect(commandActionLabel("$x = 5")).toBeUndefined();
    expect(commandActionLabel('$x = "hello"')).toBeUndefined();
    expect(commandActionLabel('"`n---- local changed files ----"')).toBeUndefined();
  });

  it("breaks a diff-into-variables PowerShell command into meaningful actions", () => {
    const command =
      '"`n---- local changed files ----"; git diff --name-only 0c53da6..HEAD; "`n---- remote changed files ----"; git diff --name-only 0c53da6..origin/main; "--- overlap ---"; $l=git diff --name-only 0c53da6..HEAD; $r=git diff --name-only 0c53da6..origin/main; Compare-Object $l $r -IncludeEqual -ExcludeDifferent | ForEach-Object { $_.InputObject }';
    expect(formatCommandActionLines(command)).toEqual([
      "Viewed diff of 0c53da6..HEAD",
      "Viewed diff of 0c53da6..origin/main",
      "Viewed diff of 0c53da6..HEAD → $l",
      "Viewed diff of 0c53da6..origin/main → $r",
      "Compared $l and $r",
    ]);
  });

  it("breaks a multi-action command into its individual action labels", () => {
    expect(
      formatCommandActionLines(
        "git clone --filter=blob:none https://github.com/PirateTokenThemeSong/t3code.git t3code; git remote add upstream https://github.com/pingdotgg/t3code.git; git fetch upstream --tags; git tag -l v0.1.17",
      ),
    ).toEqual([
      "Cloned t3code",
      "Added remote upstream",
      "Fetched tags from upstream",
      "Listed tags matching v0.1.17",
    ]);
    expect(formatCommandActionLines("git status")).toEqual(["Checked repo status"]);
    expect(formatCommandActionEntries("vp check --fix apps/web/src/a.ts")).toEqual([
      { label: "Checked & fixed apps/web/src/a.ts", kind: "check", tool: "vp" },
    ]);
    expect(
      formatCommandActionEntries(
        "git status; git log -1 --oneline; git branch --show-current",
      )?.map(({ kind, tool }) => `${kind}:${tool}`),
    ).toEqual(["vcs:git", "vcs:git", "vcs:git"]);
    expect(
      formatCommandActionLines("vp check --fix apps/web/src/a.ts", {
        formatPath: (path: string) => path.replace(/^apps\/web\/src\//, ""),
      }),
    ).toEqual(["Checked & fixed a.ts"]);
  });
});
