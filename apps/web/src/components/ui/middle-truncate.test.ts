import { describe, expect, it } from "vite-plus/test";

import { collapseMiddleTruncateSegments, splitForMiddleTruncate } from "./middle-truncate";

describe("splitForMiddleTruncate", () => {
  it("keeps a short last path segment whole", () => {
    expect(splitForMiddleTruncate("feature/ui-polish")).toEqual({
      head: "feature/",
      tail: "ui-polish",
    });
  });

  it("never cuts inside a grapheme cluster", () => {
    expect(splitForMiddleTruncate("readme-file-👨‍👩‍👧", 2)).toEqual({
      head: "readme-file-",
      tail: "👨‍👩‍👧",
    });
    expect(splitForMiddleTruncate("thumbs-up-👍🏽", 1)).toEqual({
      head: "thumbs-up-",
      tail: "👍🏽",
    });
    expect(splitForMiddleTruncate("👨‍👩‍👧‍👦", 2)).toBeNull();
  });

  it("keeps a long file name whole as the tail", () => {
    expect(
      splitForMiddleTruncate("t3code/apps/web/src/components/chat/TimelineToolActivityIcon.tsx"),
    ).toEqual({
      head: "t3code/apps/web/src/components/chat/",
      tail: "TimelineToolActivityIcon.tsx",
    });
  });

  it("keeps the boundary space between head and tail as a non-breaking space", () => {
    expect(collapseMiddleTruncateSegments({ head: "Edited", tail: " AGENTS.md" })).toEqual({
      head: "Edited",
      tail: "\u00a0AGENTS.md",
    });
    expect(
      collapseMiddleTruncateSegments({ head: "Pushed HEAD:main ", tail: "· +4 more" }),
    ).toEqual({
      head: "Pushed HEAD:main",
      tail: "\u00a0· +4 more",
    });
  });

  it("never starts the tail on a Myanmar vowel sign split off its letter", () => {
    // Intl.Segmenter gives ာ (U+102C) its own cluster, so the cut must move before ရော.
    expect(splitForMiddleTruncate("ဈေးဆိုင် အရောင်းစာရင်း")).toEqual({
      head: "ဈေးဆိုင် အ",
      tail: "ရောင်းစာရင်း",
    });
  });
});
