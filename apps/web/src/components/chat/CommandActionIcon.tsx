import { memo } from "react";
import { cn } from "~/lib/utils";
import { COMMAND_BRAND_PATHS } from "./commandBrandData";

export type CommandBrandKey = keyof typeof COMMAND_BRAND_PATHS;

const COMMAND_BRAND_BY_TOOL: Readonly<Record<string, CommandBrandKey>> = {
  git: "git",
  gh: "github",
  vp: "vite",
  vite: "vite",
  tsc: "typescript",
  tsgo: "typescript",
  "effect-tsgo": "typescript",
  typescript: "typescript",
  node: "node",
  tsx: "node",
  "ts-node": "node",
  python: "python",
  pip: "python",
  uv: "python",
  uvx: "python",
  poetry: "python",
  pipenv: "python",
  pipx: "python",
  pytest: "python",
  sqlite3: "sqlite",
  pnpm: "pnpm",
  pnpx: "pnpm",
  npm: "npm",
  npx: "npm",
  yarn: "yarn",
  bun: "bun",
  bunx: "bun",
  deno: "deno",
  eslint: "eslint",
  oxlint: "oxc",
  oxc: "oxc",
  biome: "biome",
  vitest: "vitest",
  powershell: "powershell",
  bash: "bash",
  docker: "docker",
  "docker-compose": "docker",
  kubectl: "kubernetes",
  helm: "kubernetes",
  terraform: "terraform",
  tofu: "terraform",
  psql: "postgresql",
  postgresql: "postgresql",
  mysql: "mysql",
  cargo: "rust",
  rustc: "rust",
  rustup: "rust",
  go: "go",
  gofmt: "go",
  dotnet: "dotnet",
  gradle: "gradle",
  gradlew: "gradle",
  mvn: "maven",
  mvnw: "maven",
  cmake: "cmake",
  ruby: "ruby",
  gem: "ruby",
  bundle: "ruby",
  php: "php",
  composer: "php",
  swift: "swift",
  zig: "zig",
};

const COMMAND_BRAND_COLOR_CLASS: Readonly<Record<CommandBrandKey, string>> = {
  git: "text-[#F05032]",
  github: "text-[#181717] dark:text-white",
  vite: "text-[#646CFF]",
  typescript: "text-[#3178C6]",
  node: "text-[#5FA04E]",
  python: "text-[#3776AB]",
  sqlite: "text-[#003B57] dark:text-[#4DA8C9]",
  pnpm: "text-[#F69220]",
  npm: "text-[#CB3837]",
  eslint: "text-[#4B32C3] dark:text-[#8B7CF6]",
  vitest: "text-[#6E9F18]",
  powershell: "text-[#5391FE]",
  bash: "text-[#4EAA25]",
  biome: "text-[#60A5FA]",
  oxc: "text-foreground",
  docker: "text-[#2496ED]",
  kubernetes: "text-[#326CE5]",
  go: "text-[#00ADD8]",
  rust: "text-black dark:text-white",
  terraform: "text-[#844FBA]",
  postgresql: "text-[#4169E1]",
  mysql: "text-[#4479A1]",
  yarn: "text-[#2C8EBB]",
  bun: "text-foreground",
  deno: "text-foreground",
  dotnet: "text-[#512BD4] dark:text-[#9A86F5]",
  gradle: "text-[#02303A] dark:text-[#4DC9E6]",
  maven: "text-[#C71A36]",
  cmake: "text-[#064F8C] dark:text-[#3FA9F5]",
  ruby: "text-[#CC342D]",
  php: "text-[#777BB4]",
  swift: "text-[#F05138]",
  zig: "text-[#F7A41D]",
};

// Tools without a recognized brand mark fall back to a generic action glyph.
export function commandBrandForTool(tool: string | null | undefined): CommandBrandKey | null {
  if (!tool) return null;
  return COMMAND_BRAND_BY_TOOL[tool] ?? null;
}

export const CommandActionIcon = memo(function CommandActionIcon(props: {
  brand: CommandBrandKey;
  className?: string | undefined;
}) {
  const paths = COMMAND_BRAND_PATHS[props.brand];
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={cn("size-4 shrink-0", COMMAND_BRAND_COLOR_CLASS[props.brand], props.className)}
    >
      {paths.map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  );
});
