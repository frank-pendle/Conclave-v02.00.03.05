import { GeneratedFile } from '../types';

export function getFileExtension(filename: string): string {
  return (filename.split('.').pop() || '').toLowerCase();
}

export function getFileCategory(filename: string): GeneratedFile['fileType'] {
  const ext = getFileExtension(filename);
  if (['html', 'htm'].includes(ext)) return 'html';
  if (['md', 'markdown'].includes(ext)) return 'md';
  if (['pdf'].includes(ext)) return 'pdf';
  if (['docx', 'doc'].includes(ext)) return 'docx';
  if (['pptx', 'ppt'].includes(ext)) return 'pptx';
  if (['xlsx', 'xls'].includes(ext)) return 'xlsx';
  if (['csv', 'tsv'].includes(ext)) return 'csv';
  if (['json'].includes(ext)) return 'json';
  if (['txt', 'xml', 'yaml', 'yml', 'log', 'rtf'].includes(ext)) return 'txt';
  return 'other';
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/**
 * Converts a File object to a Base64 string
 */
export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
  });
}

/**
 * Reads a File as plain text
 */
export function fileToText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsText(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
  });
}

/**
 * Parses any document (HTML, MD, PDF, DOCX, PPTX, XLSX, etc.)
 * by sending it to the server parser API or parsing simple text files locally.
 */
export async function parseUploadFile(
  file: File,
  createdBy: string = 'User'
): Promise<GeneratedFile> {
  const ext = getFileExtension(file.name);
  const fileType = getFileCategory(file.name);
  const id = Date.now().toString() + '_' + Math.random().toString(36).substring(2, 7);

  // For complex binary documents (PDF, DOCX, PPTX, XLSX, HTML), use the server parser
  const requiresServerParsing = ['pdf', 'docx', 'doc', 'pptx', 'ppt', 'xlsx', 'xls', 'html', 'htm'].includes(ext);

  if (requiresServerParsing) {
    try {
      const fileBase64 = await fileToBase64(file);
      const res = await fetch('/api/parse-file', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          fileBase64,
          mimeType: file.type
        })
      });

      if (!res.ok) {
        throw new Error(`Server returned ${res.status}: ${res.statusText}`);
      }

      const data = await res.json();
      if (data.result) {
        return {
          id,
          name: file.name,
          content: data.result.content,
          createdAt: new Date(),
          createdBy,
          type: 'uploaded',
          fileType: data.result.fileType || fileType,
          size: file.size,
          metadata: data.result.metadata
        };
      }
    } catch (err) {
      console.warn(`Server parse failed for ${file.name}, trying text fallback:`, err);
    }
  }

  // Fallback or text/code formats: read as plain text
  try {
    const content = await fileToText(file);
    const wordCount = content.split(/\s+/).filter(Boolean).length;
    return {
      id,
      name: file.name,
      content,
      createdAt: new Date(),
      createdBy,
      type: 'uploaded',
      fileType,
      size: file.size,
      metadata: {
        wordCount,
        summary: `${ext.toUpperCase()} document with ${wordCount} words`
      }
    };
  } catch (err: any) {
    console.error(`Failed to read file ${file.name}:`, err);
    return {
      id,
      name: file.name,
      content: `[Failed to read content from ${file.name}]`,
      createdAt: new Date(),
      createdBy,
      type: 'uploaded',
      fileType: 'other',
      size: file.size,
      metadata: {
        summary: 'Unreadable file'
      }
    };
  }
}

/**
 * Batch parses multiple files concurrently with progress callback
 */
export async function parseMultipleFiles(
  files: File[],
  createdBy: string = 'User',
  onProgress?: (completed: number, total: number) => void
): Promise<GeneratedFile[]> {
  const results: GeneratedFile[] = [];
  let completed = 0;

  for (const file of files) {
    try {
      const parsed = await parseUploadFile(file, createdBy);
      results.push(parsed);
    } catch (err) {
      console.error(`Error parsing ${file.name}:`, err);
    } finally {
      completed++;
      if (onProgress) onProgress(completed, files.length);
    }
  }

  return results;
}
