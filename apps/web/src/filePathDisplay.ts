import {
  stripSlashPrefixedWindowsDrive,
  isHostPath,
  isWindowsAbsolutePath,
} from "@t3tools/shared/path";
import { formatFilePathPosition, splitFilePathPosition } from "@t3tools/shared/fileLinks";

function normalizePathSeparators(path: string): string {
  return path.replaceAll("\\", "/");
}

function stripRelativePrefixes(path: string): string {
  return path.replace(/^\.\/+/, "").replace(/^\/+/, "");
}

function shortenHomePath(normalizedPath: string): string {
  if (/^(?:[A-Za-z]:)?\/Users\/[^/]+\//u.test(normalizedPath)) {
    return normalizedPath.replace(/^(?:[A-Za-z]:)?\/Users\/[^/]+\//u, "~/");
  }
  if (/^\/(?:home|Users)\/[^/]+\//u.test(normalizedPath)) {
    return normalizedPath.replace(/^\/(?:home|Users)\/[^/]+\//u, "~/");
  }
  return normalizedPath;
}

/** Action labels already live inside the workspace, so the workspace folder name is redundant. */
export function formatActionPath(
  pathWithPosition: string,
  workspaceRoot: string | undefined,
): string {
  const position = splitFilePathPosition(pathWithPosition);
  const windows =
    !workspaceRoot ||
    isWindowsAbsolutePath(stripSlashPrefixedWindowsDrive(workspaceRoot)) ||
    workspaceRoot.startsWith("//");
  const normalize = (path: string) =>
    windows ? stripSlashPrefixedWindowsDrive(normalizePathSeparators(path)) : path;
  const normalizedPath = normalize(position.path).replace(
    /^(?:\/\/\?|\/\?)\/+(?=[A-Za-z]:\/)/u,
    "",
  );

  let displayPath = normalizedPath;
  if (workspaceRoot) {
    const normalizedWorkspaceRoot = normalize(workspaceRoot)
      .replace(/^(?:\/\/\?|\/\?)\/+(?=[A-Za-z]:\/)/u, "")
      .replace(/\/+$/u, "");
    const workspaceLabel = normalizedWorkspaceRoot.split("/").pop() ?? "";
    const pathForCompare = windows ? normalizedPath.toLowerCase() : normalizedPath;
    const workspaceForCompare = windows
      ? normalizedWorkspaceRoot.toLowerCase()
      : normalizedWorkspaceRoot;

    if (pathForCompare === workspaceForCompare) {
      displayPath = ".";
    } else if (pathForCompare.startsWith(`${workspaceForCompare}/`)) {
      displayPath = normalizedPath.slice(normalizedWorkspaceRoot.length + 1);
    } else if (!isHostPath(normalizedPath)) {
      const relativePath = stripRelativePrefixes(normalizedPath);
      displayPath =
        workspaceLabel && relativePath.startsWith(`${workspaceLabel}/`)
          ? relativePath.slice(workspaceLabel.length + 1)
          : relativePath;
    } else {
      displayPath = shortenHomePath(normalizedPath);
    }
  } else if (!isHostPath(normalizedPath)) {
    displayPath = stripRelativePrefixes(normalizedPath);
  }

  return formatFilePathPosition({ ...position, path: displayPath });
}

export function formatWorkspaceRelativePath(
  pathWithPosition: string,
  workspaceRoot: string | undefined,
): string {
  const position = splitFilePathPosition(pathWithPosition);
  // A POSIX file name may contain `\`, so only Windows roots fold it into a separator.
  const windows =
    !workspaceRoot ||
    isWindowsAbsolutePath(stripSlashPrefixedWindowsDrive(workspaceRoot)) ||
    workspaceRoot.startsWith("//");
  const normalize = (path: string) =>
    windows ? stripSlashPrefixedWindowsDrive(normalizePathSeparators(path)) : path;
  const normalizedPath = normalize(position.path);

  let displayPath = normalizedPath;
  if (workspaceRoot) {
    const normalizedWorkspaceRoot = normalize(workspaceRoot).replace(/\/+$/, "");
    const workspaceLabel = normalizedWorkspaceRoot.split("/").pop() ?? "";
    const pathForCompare = windows ? normalizedPath.toLowerCase() : normalizedPath;
    const workspaceForCompare = windows
      ? normalizedWorkspaceRoot.toLowerCase()
      : normalizedWorkspaceRoot;
    const workspaceWithSeparator = `${workspaceForCompare}/`;
    const workspaceLabelWithSeparator = `${windows ? workspaceLabel.toLowerCase() : workspaceLabel}/`;

    if (pathForCompare === workspaceForCompare) {
      displayPath = workspaceLabel;
    } else if (pathForCompare.startsWith(workspaceWithSeparator)) {
      const relativeSuffix = normalizedPath.slice(normalizedWorkspaceRoot.length + 1);
      displayPath = `${workspaceLabel}/${relativeSuffix}`;
    } else if (!isHostPath(normalizedPath)) {
      const relativePath = stripRelativePrefixes(normalizedPath);
      displayPath = pathForCompare.startsWith(workspaceLabelWithSeparator)
        ? normalizedPath
        : `${workspaceLabel}/${relativePath}`;
    }
  }

  return formatFilePathPosition({ ...position, path: displayPath });
}
