import { describe, expect, it } from "vite-plus/test";

import { formatActionPath, formatWorkspaceRelativePath } from "./filePathDisplay";

describe("formatWorkspaceRelativePath", () => {
  it("labels only relative paths, not Windows paths outside the workspace", () => {
    const workspaceRoot = "C:\\Users\\mike\\dev-stuff\\t3code";
    expect(
      formatWorkspaceRelativePath("C:\\Users\\mike\\.claude\\settings.json:3", workspaceRoot),
    ).toBe("C:/Users/mike/.claude/settings.json:3");
    expect(formatWorkspaceRelativePath("D:/data/report.csv", workspaceRoot)).toBe(
      "D:/data/report.csv",
    );
    expect(formatWorkspaceRelativePath("src/app.ts", workspaceRoot)).toBe("t3code/src/app.ts");
  });
});

describe("formatActionPath", () => {
  const workspaceRoot = "C:\\Users\\mike\\dev-stuff\\t3code";

  it("drops the workspace folder from paths inside or relative to the root", () => {
    expect(
      formatActionPath(
        "C:\\Users\\mike\\dev-stuff\\t3code\\apps\\web\\src\\app.tsx:12:4",
        workspaceRoot,
      ),
    ).toBe("apps/web/src/app.tsx:12:4");
    expect(formatActionPath("src/app.ts", workspaceRoot)).toBe("src/app.ts");
    expect(formatActionPath("t3code/src/app.ts", workspaceRoot)).toBe("src/app.ts");
    expect(
      formatActionPath("\\\\?\\C:\\Users\\mike\\dev-stuff\\t3code\\src\\app.ts", workspaceRoot),
    ).toBe("src/app.ts");
    expect(formatActionPath(".", workspaceRoot)).toBe(".");
  });

  it("shortens home paths outside the workspace and keeps other drives", () => {
    expect(formatActionPath("C:\\Users\\mike\\.claude\\settings.json:3", workspaceRoot)).toBe(
      "~/.claude/settings.json:3",
    );
    expect(formatActionPath("D:/data/report.csv", workspaceRoot)).toBe("D:/data/report.csv");
  });
});
