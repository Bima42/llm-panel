import { MarkItDown } from "markitdown-ts";

const CONVERTIBLE_EXTENSIONS = ["pdf", "docx", "doc", "xlsx", "pptx"];
const DOCX_EXTENSIONS = ["docx", "doc"];

const IMAGE_PATTERN = /!\[[^\]]*\]\([^)]*\)\n?/g;
const HTML_TAG_PATTERN = /<[^>]+>/g;

const markitdown = new MarkItDown();

function cleanDocx(markdown: string): string {
  const stripped = markdown.replace(IMAGE_PATTERN, "").replace(HTML_TAG_PATTERN, "");
  return stripped.replace(/\n{3,}/g, "\n\n").trim();
}

function normalizeExtension(extension: string): string {
  return extension.toLowerCase().replace(/^\./, "");
}

export function isConvertible(extension: string): boolean {
  return CONVERTIBLE_EXTENSIONS.includes(normalizeExtension(extension));
}

export async function convertDocument(filePath: string, extension: string): Promise<string> {
  const result = await markitdown.convert(filePath);

  if (!result?.markdown) {
    throw new Error(`Document conversion produced no content: ${filePath}`);
  }

  const normalized = normalizeExtension(extension);

  if (DOCX_EXTENSIONS.includes(normalized)) {
    const cleaned = cleanDocx(result.markdown);
    if (!cleaned) {
      throw new Error(`Document conversion produced no usable content: ${filePath}`);
    }
    return cleaned;
  }

  return result.markdown;
}