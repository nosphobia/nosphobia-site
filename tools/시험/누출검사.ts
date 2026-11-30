import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** 폴더 아래 모든 파일의 경로를 재귀로 모은다(확장자·크기로 거르지 않는다). */
export async function listFiles(root: string): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) out.push(...await listFiles(path));
    else out.push(path);
  }
  return out.sort();
}

/** JSON·JS의 \uNNNN, \u{N}, \xNN 이스케이프를 풀어 원래 글자로 되돌린다. */
function unescapeText(text: string): string {
  return text
    .replace(/\\u\{([0-9a-fA-F]{1,6})\}/g, (m, h: string) => {
      const code = Number.parseInt(h, 16);
      return code <= 0x10ffff ? String.fromCodePoint(code) : m;
    })
    .replace(/\\u([0-9a-fA-F]{4})/g, (_m, h: string) => String.fromCharCode(Number.parseInt(h, 16)))
    .replace(/\\x([0-9a-fA-F]{2})/g, (_m, h: string) => String.fromCharCode(Number.parseInt(h, 16)));
}

/**
 * 폴더의 모든 파일에서 표식을 찾는다. 원 바이트, UTF-8 텍스트, 이스케이프를 푼 텍스트를 모두 검색한다.
 * 같은 파일의 같은 표식은 한 번만 보고한다.
 */
export async function scanDist(root: string, forbidden: string[]): Promise<{ file: string; marker: string }[]> {
  const hits: { file: string; marker: string }[] = [];
  for (const file of await listFiles(root)) {
    const bytes = await readFile(file);
    const text = bytes.toString('utf8');
    const unescaped = unescapeText(text);
    for (const marker of forbidden) {
      if (bytes.includes(Buffer.from(marker, 'utf8')) || text.includes(marker) || unescaped.includes(marker)) {
        hits.push({ file, marker });
      }
    }
  }
  return hits;
}
