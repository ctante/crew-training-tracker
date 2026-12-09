export type DriveFile = {
  kind: "file";
  id: string;
  href: string;
  embed: string;
};

export type DriveFolder = {
  kind: "folder";
  id: string;
  href: string;
};

export type ParsedLinks = {
  files: DriveFile[];
  folders: DriveFolder[];
  other: string[];
};

const FILE_ID = /^[a-zA-Z0-9_-]+$/;

function asUrl(value: string): URL | null {
  const trimmed = value.trim();
  const withScheme = /^(?:drive\.google\.com|docs\.google\.com|drive\.usercontent\.google\.com)\//i.test(trimmed)
    ? `https://${trimmed}`
    : trimmed;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url;
  } catch {
    return null;
  }
}

function isDriveHost(url: URL): boolean {
  return url.hostname === "drive.google.com" || url.hostname === "docs.google.com" || url.hostname === "drive.usercontent.google.com";
}

function resourceQuery(url: URL): string {
  const key = url.searchParams.get("resourcekey");
  return key ? `?resourcekey=${encodeURIComponent(key)}` : "";
}

function folderId(url: URL): string | null {
  const match = url.pathname.match(/\/folders\/([^/]+)/);
  if (match && FILE_ID.test(match[1])) return match[1];
  if (url.pathname.includes("folderview")) {
    const id = url.searchParams.get("id");
    if (id && FILE_ID.test(id)) return id;
  }
  return null;
}

function fileId(url: URL): string | null {
  if (url.hostname === "docs.google.com" && url.pathname.includes("/presentation/")) return null;
  const match = url.pathname.match(/\/file\/(?:u\/\d+\/)?d\/([^/]+)/);
  if (match && FILE_ID.test(match[1])) return match[1];
  const id = url.searchParams.get("id");
  if (!id || !FILE_ID.test(id)) return null;
  if (url.hostname === "drive.usercontent.google.com" && url.pathname.includes("/download")) return id;
  if (url.pathname.includes("/open") || url.pathname.includes("/uc") || url.pathname.endsWith("/file")) return id;
  return null;
}

export function parseModuleLinks(raw: string): ParsedLinks {
  const files: DriveFile[] = [];
  const folders: DriveFolder[] = [];
  const other: string[] = [];
  const seen = new Set<string>();
  for (const piece of raw.split(/\s+/)) {
    const value = piece.trim();
    if (!value) continue;
    const url = asUrl(value);
    if (!url) continue;
    if (isDriveHost(url)) {
      const folder = folderId(url);
      if (folder && !seen.has(`folder:${folder}`)) {
        seen.add(`folder:${folder}`);
        const key = resourceQuery(url);
        folders.push({
          kind: "folder",
          id: folder,
          href: `https://drive.google.com/drive/folders/${folder}${key}`,
        });
        continue;
      }
      const file = fileId(url);
      if (file && !seen.has(`file:${file}`)) {
        seen.add(`file:${file}`);
        const key = resourceQuery(url);
        files.push({
          kind: "file",
          id: file,
          href: `https://drive.google.com/file/d/${file}/view${key}`,
          embed: `https://drive.google.com/file/d/${file}/preview${key}`,
        });
        continue;
      }
    }
    if (!seen.has(url.href)) {
      seen.add(url.href);
      other.push(url.href);
    }
  }
  return { files, folders, other };
}

export function driveFileIds(raw: string): string[] {
  return parseModuleLinks(raw).files.map((file) => file.id);
}

export function sameDriveFile(left: string, right: string): boolean {
  const ids = new Set(driveFileIds(left));
  return driveFileIds(right).some((id) => ids.has(id));
}

export function linkHasDriveFolder(raw: string): boolean {
  return parseModuleLinks(raw).folders.length > 0;
}

export function linkHasDriveResource(raw: string): boolean {
  const parsed = parseModuleLinks(raw);
  return parsed.files.length > 0 || parsed.folders.length > 0;
}
