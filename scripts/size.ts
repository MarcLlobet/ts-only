// How much ts-only weighs once installed: every file `npm pack` puts in the
// package, measured when the site is built. The numbers go into the
// documentation (docs/reference/size.md) and into the endpoint files that the
// README's badges read, so they change by themselves with the package.
import { spawnSync } from "node:child_process";
import { brotliCompressSync, gzipSync } from "node:zlib";

export type FileSize = {
  path: string;
  bytes: number;
  gzip: number;
  brotli: number;
};

export type PackageSize = {
  version: string;
  /** What npm downloads: the compressed tarball. */
  tarball: number;
  /** What lands in node_modules. */
  unpacked: number;
  files: FileSize[];
};

/** The part of `npm pack --json` that is used. */
export type PackEntry = {
  version: string;
  size: number;
  unpackedSize: number;
  files: { path: string; size: number }[];
};

/** The file list and totals of what `npm publish` would send. Needs `dist/` to be built. */
export const npmPack = (cwd = "."): PackEntry => {
  const { status, stdout, stderr } = spawnSync(
    "npm",
    ["pack", "--dry-run", "--json", "--ignore-scripts"],
    { cwd, encoding: "utf8" },
  );
  if (status !== 0) throw new Error(`npm pack failed: ${stderr}`);
  const [entry] = JSON.parse(stdout) as PackEntry[];
  if (!entry?.files.some(({ path }) => path.startsWith("dist/")))
    throw new Error("the package has no dist/: run `pnpm run build` first");
  return entry;
};

export const packageSize = (
  { version, size, unpackedSize, files }: PackEntry,
  read: (file: string) => Buffer,
): PackageSize => ({
  version,
  tarball: size,
  unpacked: unpackedSize,
  files: files
    .map(({ path }) => {
      const content = read(path);
      return {
        path,
        bytes: content.length,
        gzip: gzipSync(content).length,
        brotli: brotliCompressSync(content).length,
      };
    })
    .sort((a, b) => a.path.localeCompare(b.path)),
});

/** 1,234 bytes is `1.2 kB`, as npm and shields write it. */
export const formatBytes = (bytes: number): string =>
  bytes < 1000 ? `${bytes} B` : `${(bytes / 1000).toFixed(1)} kB`;

/** The Markdown the size page shows: the totals, then every file. */
export const sizeTable = ({
  version,
  tarball,
  unpacked,
  files,
}: PackageSize): string =>
  [
    `Measured on **ts-only ${version}**. npm downloads **${formatBytes(tarball)}** and unpacks it to **${formatBytes(unpacked)}**.`,
    "",
    "| File | Size | Gzip | Brotli |",
    "| --- | --- | --- | --- |",
    ...files.map(
      ({ path, bytes, gzip, brotli }) =>
        `| \`${path}\` | ${formatBytes(bytes)} | ${formatBytes(gzip)} | ${formatBytes(brotli)} |`,
    ),
  ].join("\n");

// ---- badges ---------------------------------------------------------------

/** The JSON that shields.io's endpoint badge reads. */
export type Badge = {
  schemaVersion: 1;
  label: string;
  message: string;
  color: string;
};

const GROUPS: [name: string, label: string, prefix: string][] = [
  ["cli", "CLI", "dist/"],
  ["skill", "agent skill", "skills/"],
];

const badge = (label: string, bytes: number): Badge => ({
  schemaVersion: 1,
  label,
  message: formatBytes(bytes),
  color: "informational",
});

/** `total` is the download; each group is the gzip size of its files. File name -> badge. */
export const badges = ({
  tarball,
  files,
}: PackageSize): Record<string, Badge> => ({
  total: badge("package", tarball),
  ...Object.fromEntries(
    GROUPS.map(([name, label, prefix]) => [
      name,
      badge(
        label,
        files
          .filter(({ path }) => path.startsWith(prefix))
          .reduce((sum, { gzip }) => sum + gzip, 0),
      ),
    ]),
  ),
});
