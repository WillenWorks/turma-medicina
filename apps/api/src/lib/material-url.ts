import type { MaterialKind } from '@turma/shared'

const DRIVE_ID = String.raw`([A-Za-z0-9_-]{5,})`
const FILE_PATTERNS = [
  new RegExp(String.raw`drive\.google\.com/file/d/` + DRIVE_ID),
  new RegExp(String.raw`drive\.google\.com/open\?id=` + DRIVE_ID),
  new RegExp(String.raw`docs\.google\.com/(?:document|spreadsheets|presentation|forms)/d/` + DRIVE_ID),
]
const FOLDER_PATTERN = new RegExp(String.raw`drive\.google\.com/drive/(?:u/\d+/)?folders/` + DRIVE_ID)

/** Reconhece arquivos e pastas do Google Drive/Docs; o resto é link comum. */
export function parseMaterialUrl(url: string): { kind: MaterialKind; driveFileId: string | null } {
  const folder = url.match(FOLDER_PATTERN)
  if (folder?.[1]) {
    return { kind: 'drive_folder', driveFileId: folder[1] }
  }
  for (const pattern of FILE_PATTERNS) {
    const file = url.match(pattern)
    if (file?.[1]) {
      return { kind: 'drive_file', driveFileId: file[1] }
    }
  }
  return { kind: 'link', driveFileId: null }
}
