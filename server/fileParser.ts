import * as mammoth from "mammoth";
import * as xlsx from "xlsx";
import JSZip from "jszip";

export interface ParsedDocumentResult {
  fileName: string;
  fileType: 'html' | 'md' | 'pdf' | 'docx' | 'pptx' | 'xlsx' | 'csv' | 'txt' | 'json' | 'other';
  content: string;
  size: number;
  metadata: {
    pages?: number;
    slides?: number;
    sheets?: string[];
    wordCount?: number;
    summary?: string;
  };
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

export function parseHtmlToMarkdown(html: string): { content: string; title: string; headings: string[] } {
  // Extract Title
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]).trim() : '';

  // Collect headings for metadata
  const headings: string[] = [];
  const headingMatches = html.matchAll(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi);
  for (const match of headingMatches) {
    const text = decodeHtmlEntities(match[1].replace(/<[^>]+>/g, '')).trim();
    if (text) headings.push(text);
  }

  // Remove scripts, styles, svgs, head, and comments
  let cleaned = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
    .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, '')
    .replace(/<head\b[^<]*(?:(?!<\/head>)<[^<]*)*<\/head>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  // Convert common structural tags to Markdown
  cleaned = cleaned
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n# $1\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n## $1\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n### $1\n')
    .replace(/<h[4-6][^>]*>([\s\S]*?)<\/h[4-6]>/gi, '\n#### $1\n')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '\n- $1')
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '\n$1\n')
    .replace(/<br\s*[\/]?>/gi, '\n')
    .replace(/<hr\s*[\/]?>/gi, '\n---\n')
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*')
    .replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, '*$1*')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, '\n> $1\n');

  // Strip all remaining tags
  cleaned = cleaned.replace(/<[^>]+>/g, '');
  cleaned = decodeHtmlEntities(cleaned);

  // Normalize excessive whitespaces & blank lines
  const lines = cleaned.split('\n').map(l => l.trim()).filter(Boolean);
  let finalContent = lines.join('\n\n');

  if (title && !finalContent.startsWith('# ' + title)) {
    finalContent = `# ${title}\n\n` + finalContent;
  }

  return { content: finalContent, title, headings };
}

export async function parsePdfDocument(buffer: Buffer): Promise<{ content: string; pages: number }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const uint8 = new Uint8Array(buffer);
  const loadingTask = pdfjs.getDocument({
    data: uint8,
    useSystemFonts: true,
  } as any);

  const doc = await loadingTask.promise;
  const numPages = doc.numPages;
  const pageTexts: string[] = [];

  for (let i = 1; i <= numPages; i++) {
    const page = await doc.getPage(i);
    const textContent = await page.getTextContent();
    const strings = textContent.items
      .map((item: any) => (item.str !== undefined ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (strings) {
      pageTexts.push(`### Page ${i}\n${strings}`);
    }
  }

  const content = pageTexts.length > 0 ? pageTexts.join('\n\n') : '[Empty PDF document or scanned image without embedded text]';
  return { content, pages: numPages };
}

export async function parseDocxDocument(buffer: Buffer): Promise<{ content: string; wordCount: number }> {
  const result = await mammoth.extractRawText({ buffer });
  const rawText = result.value.trim();
  const wordCount = rawText.split(/\s+/).filter(Boolean).length;
  return { content: rawText, wordCount };
}

export async function parsePptxDocument(buffer: Buffer): Promise<{ content: string; slides: number; slideTitles: string[] }> {
  const zip = await JSZip.loadAsync(buffer);
  const slideFileNames = Object.keys(zip.files)
    .filter(name => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const numA = parseInt(a.match(/\d+/)![0], 10);
      const numB = parseInt(b.match(/\d+/)![0], 10);
      return numA - numB;
    });

  const slideResults: string[] = [];
  const slideTitles: string[] = [];

  for (let i = 0; i < slideFileNames.length; i++) {
    const fileName = slideFileNames[i];
    const xml = await zip.files[fileName].async("text");

    // Match paragraphs <a:p>...</a:p>
    const paragraphs: string[] = [];
    const pMatches = xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/gi);

    for (const pMatch of pMatches) {
      const inner = pMatch[1];
      const textMatches = Array.from(inner.matchAll(/<a:t\b[^>]*>([^<]*)<\/a:t>/gi)).map(m => m[1]);
      const pText = textMatches.join('').trim();
      if (pText) {
        paragraphs.push(pText);
      }
    }

    const slideNum = i + 1;
    const title = paragraphs[0] || `Slide ${slideNum}`;
    if (paragraphs[0]) {
      slideTitles.push(paragraphs[0]);
    }

    const bodyParagraphs = paragraphs.slice(1);
    let slideFormatted = `### Slide ${slideNum}: ${title}`;
    if (bodyParagraphs.length > 0) {
      slideFormatted += '\n' + bodyParagraphs.map(p => `- ${p}`).join('\n');
    }

    slideResults.push(slideFormatted);
  }

  const content = slideResults.length > 0 ? slideResults.join('\n\n') : '[PowerPoint Presentation with no extractable text]';
  return { content, slides: slideFileNames.length, slideTitles };
}

export function parseSpreadsheet(buffer: Buffer): { content: string; sheets: string[]; rowCount: number } {
  const wb = xlsx.read(buffer, { type: 'buffer' });
  const sheets = wb.SheetNames;
  let totalRows = 0;
  const sheetSections: string[] = [];

  for (const sheetName of sheets) {
    const sheet = wb.Sheets[sheetName];
    if (!sheet) continue;

    // Convert sheet to JSON array of arrays
    const data: any[][] = xlsx.utils.sheet_to_json(sheet, { header: 1, blankrows: false });
    if (!data || data.length === 0) continue;

    totalRows += data.length;

    let sheetMd = `### Sheet: ${sheetName} (${data.length} rows)\n`;

    // Limit large sheets to avoid overwhelming token limits while preserving rich context
    const maxRows = 200;
    const rowsToFormat = data.slice(0, maxRows);

    if (rowsToFormat.length > 0) {
      // Header row
      const headers = rowsToFormat[0].map(c => String(c ?? '').replace(/\|/g, '\\|').trim());
      sheetMd += '| ' + headers.join(' | ') + ' |\n';
      sheetMd += '| ' + headers.map(() => '---').join(' | ') + ' |\n';

      // Data rows
      for (let r = 1; r < rowsToFormat.length; r++) {
        const row = rowsToFormat[r];
        // Ensure same length as headers
        const rowCells = headers.map((_, colIdx) => {
          const val = row[colIdx];
          return val !== undefined && val !== null ? String(val).replace(/\|/g, '\\|').trim() : '';
        });
        sheetMd += '| ' + rowCells.join(' | ') + ' |\n';
      }

      if (data.length > maxRows) {
        sheetMd += `\n*... [${data.length - maxRows} additional rows truncated for brevity]*\n`;
      }
    }

    sheetSections.push(sheetMd);
  }

  const content = sheetSections.length > 0 ? sheetSections.join('\n\n') : '[Empty spreadsheet]';
  return { content, sheets, rowCount: totalRows };
}

export async function parseDocument(
  fileName: string,
  buffer: Buffer,
  mimeType?: string
): Promise<ParsedDocumentResult> {
  const ext = (fileName.split('.').pop() || '').toLowerCase();
  const size = buffer.length;

  let fileType: ParsedDocumentResult['fileType'] = 'other';
  let content = '';
  let metadata: ParsedDocumentResult['metadata'] = {};

  try {
    if (ext === 'html' || ext === 'htm') {
      fileType = 'html';
      const htmlText = buffer.toString('utf-8');
      const { content: parsedContent, title, headings } = parseHtmlToMarkdown(htmlText);
      content = parsedContent;
      const wordCount = content.split(/\s+/).filter(Boolean).length;
      metadata = {
        wordCount,
        summary: `Web document with ${wordCount} words${title ? `: "${title}"` : ''}${headings.length > 0 ? ` (${headings.length} sections)` : ''}`
      };
    } else if (ext === 'md' || ext === 'markdown') {
      fileType = 'md';
      content = buffer.toString('utf-8');
      const wordCount = content.split(/\s+/).filter(Boolean).length;
      metadata = {
        wordCount,
        summary: `Markdown document with ${wordCount} words`
      };
    } else if (ext === 'pdf') {
      fileType = 'pdf';
      const { content: pdfContent, pages } = await parsePdfDocument(buffer);
      content = pdfContent;
      const wordCount = content.split(/\s+/).filter(Boolean).length;
      metadata = {
        pages,
        wordCount,
        summary: `PDF document with ${pages} page${pages === 1 ? '' : 's'} (${wordCount} words)`
      };
    } else if (ext === 'docx') {
      fileType = 'docx';
      const { content: docxContent, wordCount } = await parseDocxDocument(buffer);
      content = docxContent;
      metadata = {
        wordCount,
        summary: `Word document (.docx) with ${wordCount} words`
      };
    } else if (ext === 'pptx') {
      fileType = 'pptx';
      const { content: pptxContent, slides, slideTitles } = await parsePptxDocument(buffer);
      content = pptxContent;
      const wordCount = content.split(/\s+/).filter(Boolean).length;
      metadata = {
        slides,
        wordCount,
        summary: `PowerPoint deck with ${slides} slide${slides === 1 ? '' : 's'}${slideTitles[0] ? ` ("${slideTitles[0]}")` : ''}`
      };
    } else if (ext === 'xlsx' || ext === 'xls') {
      fileType = 'xlsx';
      const { content: xlsxContent, sheets, rowCount } = parseSpreadsheet(buffer);
      content = xlsxContent;
      metadata = {
        sheets,
        wordCount: content.split(/\s+/).filter(Boolean).length,
        summary: `Spreadsheet with ${sheets.length} sheet${sheets.length === 1 ? '' : 's'} (${sheets.join(', ')}), ${rowCount} total rows`
      };
    } else if (ext === 'csv' || ext === 'tsv') {
      fileType = 'csv';
      content = buffer.toString('utf-8');
      const rowCount = content.split('\n').filter(Boolean).length;
      metadata = {
        wordCount: content.split(/\s+/).filter(Boolean).length,
        summary: `Tabular data file (${ext.toUpperCase()}) with ${rowCount} rows`
      };
    } else if (ext === 'json') {
      fileType = 'json';
      const jsonStr = buffer.toString('utf-8');
      try {
        const parsed = JSON.parse(jsonStr);
        content = '```json\n' + JSON.stringify(parsed, null, 2) + '\n```';
        metadata = {
          summary: `Structured JSON data file`
        };
      } catch {
        content = jsonStr;
        metadata = { summary: `JSON text file` };
      }
    } else {
      // General text fallback
      fileType = 'txt';
      content = buffer.toString('utf-8');
      const wordCount = content.split(/\s+/).filter(Boolean).length;
      metadata = {
        wordCount,
        summary: `Text document with ${wordCount} words`
      };
    }
  } catch (err: any) {
    console.error(`Error parsing ${fileName} (${ext}):`, err);
    // Fallback to raw text if possible
    try {
      content = buffer.toString('utf-8');
      metadata = { summary: `Raw file content (parser note: ${err?.message || 'standard parse'})` };
    } catch {
      content = `[Unable to extract text from binary file: ${fileName}]`;
      metadata = { summary: `Binary file (${fileName})` };
    }
  }

  return {
    fileName,
    fileType,
    content,
    size,
    metadata
  };
}
