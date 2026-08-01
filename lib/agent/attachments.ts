import type { ImageContent } from '@earendil-works/pi-ai';
import { escapeXml } from '@/lib/utils';
import { RECORDING_SCHEMA_COMMENT } from '@/lib/recorder/schema-doc';

// ─── Attachment types ───

export interface ImageAttachment {
  type: 'image';
  source: 'screenshot' | 'upload' | 'paste';
  data: string;          // base64 without data: prefix
  mimeType: string;
  name?: string;
}

export interface TextFileAttachment {
  type: 'file';
  content: string;
  name: string;
  mimeType: string;
  size: number;          // original bytes
}

export interface ElementAttachment {
  type: 'element';
  selector: string;
  tagName: string;
  path: string;          // full path from html root
  attributes: Record<string, string>;
  textContent?: string;  // first 200 chars of innerText
  rect?: { x: number; y: number; width: number; height: number };
  tabId?: number;
  tabUrl?: string;
  windowId?: number;
  frameId?: number;      // 0 or undefined = top frame
  frameUrl?: string;
}

/**
 * A captured user-interaction recording, stored as a JSON string. The agent
 * receives the raw JSON wrapped in a `<recording>` block; the UI shows a
 * download chip. `truncatedAttachment` is set when `events` had to be cut
 * from the end to fit `MAX_RECORDING_SIZE`.
 */
export interface RecordingAttachment {
  type: 'recording';
  /** Display + download filename, e.g. `recording-20260422-1503.json`. */
  name: string;
  /** UTF-8 byte length of `json`. */
  sizeBytes: number;
  eventCount: number;
  durationMs: number;
  /** Serialized RecordedSession. May reflect a truncated session. */
  json: string;
  /** True when events were dropped from the end to fit the size limit. */
  truncatedAttachment?: boolean;
}

export type Attachment = ImageAttachment | TextFileAttachment | ElementAttachment | RecordingAttachment;

/** MIME type for serialized recording JSON. Used for both the agent-prompt
 *  envelope and browser downloads of recording attachments. */
export const RECORDING_MIME = 'application/x-cebian-recording+json';

// ─── Size / type limits ───

export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;      // 5 MB
export const MAX_TEXT_FILE_SIZE = 100 * 1024;         // 100 KB
/** Cap recording JSON to keep prompt budget reasonable (~80k tokens worst case). */
export const MAX_RECORDING_SIZE = 256 * 1024;         // 256 KB
export const MAX_ATTACHMENT_COUNT = 10;

const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.csv', '.tsv', '.log',
  '.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs',
  '.py', '.java', '.c', '.cpp', '.h', '.hpp',
  '.go', '.rs', '.rb', '.php', '.sh', '.bash',
  '.sql', '.yaml', '.yml', '.toml', '.ini', '.cfg',
  '.json', '.xml', '.html', '.htm', '.css', '.scss', '.less',
  '.env', '.gitignore', '.editorconfig',
]);

const IMAGE_MIME_TYPES = new Set([
  'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml',
]);

export function getFileExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot).toLowerCase() : '';
}

export function isTextFile(name: string): boolean {
  return TEXT_EXTENSIONS.has(getFileExtension(name));
}

export function isImageFile(file: File): boolean {
  return IMAGE_MIME_TYPES.has(file.type);
}

export function hasSendableChatContent(text: string, attachmentCount: number): boolean {
  return text.trim().length > 0 || attachmentCount > 0;
}

export function availableAttachmentSlots(
  committedCount: number,
  pendingCount: number,
  limit = MAX_ATTACHMENT_COUNT,
): number {
  return Math.max(0, limit - committedCount - pendingCount);
}

export function appendAttachmentWithinLimit<T>(
  current: T[],
  attachment: T,
  limit = MAX_ATTACHMENT_COUNT,
): T[] {
  return current.length < limit ? [...current, attachment] : current;
}

export interface PendingAttachmentRead<T> {
  read: () => Promise<T>;
  commit: (value: T) => void;
  onError?: (error: unknown) => void;
}

interface QueuedAttachmentRead<T> extends PendingAttachmentRead<T> {
  generation: number;
  settled: boolean;
  value?: T;
  error?: unknown;
}

/**
 * Reserves attachment slots before asynchronous file reads start, then commits
 * completed reads in selection order. Cancelling advances the generation so
 * late FileReader callbacks from another session are ignored.
 */
export class PendingAttachmentReadQueue<T> {
  private generation = 0;
  private entries: QueuedAttachmentRead<T>[] = [];
  private idleWaiters: Array<{ generation: number; resolve: () => void }> = [];

  constructor(
    private readonly limit: number,
    private readonly onPendingChange?: (count: number) => void,
  ) {}

  get pendingCount(): number {
    return this.entries.length;
  }

  enqueue(committedCount: number, reads: readonly PendingAttachmentRead<T>[]): number {
    const available = availableAttachmentSlots(committedCount, this.entries.length, this.limit);
    const accepted = reads.slice(0, available);
    if (accepted.length === 0) return 0;

    const generation = this.generation;
    const queued = accepted.map<QueuedAttachmentRead<T>>(read => ({
      ...read,
      generation,
      settled: false,
    }));
    this.entries.push(...queued);
    this.onPendingChange?.(this.entries.length);

    for (const entry of queued) {
      void Promise.resolve()
        .then(entry.read)
        .then(
          value => this.settle(entry, value),
          error => this.settle(entry, undefined, error),
        );
    }
    return accepted.length;
  }

  waitForIdle(): Promise<void> {
    if (this.entries.length === 0) return Promise.resolve();
    const generation = this.generation;
    return new Promise(resolve => {
      this.idleWaiters.push({ generation, resolve });
    });
  }

  cancel(): void {
    const cancelledGeneration = this.generation;
    this.generation += 1;
    this.entries = [];
    this.onPendingChange?.(0);
    this.resolveWaiters(cancelledGeneration);
  }

  private settle(entry: QueuedAttachmentRead<T>, value?: T, error?: unknown): void {
    if (entry.generation !== this.generation) return;
    entry.value = value;
    entry.error = error;
    entry.settled = true;
    this.flushSettled();
  }

  private flushSettled(): void {
    while (this.entries[0]?.settled) {
      const entry = this.entries.shift()!;
      try {
        if (entry.error === undefined) entry.commit(entry.value as T);
        else entry.onError?.(entry.error);
      } catch {
        // Consumer callbacks must not strand later reads or idle waiters.
      }
      this.onPendingChange?.(this.entries.length);
    }
    if (this.entries.length === 0) this.resolveWaiters(this.generation);
  }

  private resolveWaiters(generation: number): void {
    const remaining: typeof this.idleWaiters = [];
    for (const waiter of this.idleWaiters) {
      if (waiter.generation === generation) waiter.resolve();
      else remaining.push(waiter);
    }
    this.idleWaiters = remaining;
  }
}

/** Whether a drag payload contains files from the OS file manager. */
export function hasFileDataTransfer(dataTransfer: Pick<DataTransfer, 'types'>): boolean {
  return Array.from(dataTransfer.types).includes('Files');
}

export function updateFileDragDepth(depth: number, event: 'enter' | 'leave'): number {
  return event === 'enter' ? depth + 1 : Math.max(0, depth - 1);
}

export type FileDragEvent = 'enter' | 'over' | 'leave' | 'drop';

export interface FileDragTransition {
  preventDefault: boolean;
  depth: number;
  active: boolean;
  acceptFiles: boolean;
}

export function getFileDragTransition(
  event: FileDragEvent,
  hasFiles: boolean,
  isDispatching: boolean,
  depth: number,
): FileDragTransition {
  if (!hasFiles) {
    return { preventDefault: false, depth, active: depth > 0, acceptFiles: false };
  }

  if (isDispatching) {
    return { preventDefault: true, depth: 0, active: false, acceptFiles: false };
  }

  if (event === 'drop') {
    return { preventDefault: true, depth: 0, active: false, acceptFiles: true };
  }

  const nextDepth = event === 'enter'
    ? updateFileDragDepth(depth, 'enter')
    : event === 'leave'
      ? updateFileDragDepth(depth, 'leave')
      : Math.max(1, depth);

  return {
    preventDefault: true,
    depth: nextDepth,
    active: nextDepth > 0,
    acceptFiles: false,
  };
}

// ─── Build LLM-ready content from attachments ───

/**
 * Build XML text from element and file attachments, wrapped in <attachments>.
 * Returns empty string if there are no element/file attachments.
 */
export function buildTextPrefix(attachments: Attachment[]): string {
  const blocks: string[] = [];

  for (const a of attachments) {
    if (a.type === 'element') {
      const attrs = Object.entries(a.attributes)
        .map(([k, v]) => `${k}="${escapeXml(v, { forAttribute: true })}"`)
        .join(' ');

      const lines = [
        `<selected-element selector="${escapeXml(a.selector, { forAttribute: true })}"${a.frameId ? ` frame-id="${a.frameId}" frame-url="${escapeXml(a.frameUrl ?? '', { forAttribute: true })}"` : ''}>`,
        `  path: ${a.path}`,
        `  tag: ${a.tagName}`,
        `  attributes: ${attrs || '(none)'}`,
      ];
      if (a.textContent) lines.push(`  text: ${a.textContent}`);
      if (a.rect) lines.push(`  rect: ${a.rect.x},${a.rect.y} ${a.rect.width}×${a.rect.height}`);
      lines.push('</selected-element>');
      blocks.push(lines.join('\n'));
    }

    if (a.type === 'file') {
      blocks.push(
        `<attached-file name="${escapeXml(a.name, { forAttribute: true })}" type="${escapeXml(a.mimeType, { forAttribute: true })}">\n${a.content}\n</attached-file>`,
      );
    }

    if (a.type === 'recording') {
      const truncAttr = a.truncatedAttachment ? ' truncated="true"' : '';
      // Element-text-escape the JSON body so arbitrary recorded text
      // (containing `<`, `>`, or `&`) can't break the surrounding XML or
      // the non-greedy <attachments>...</attachments> regex used for
      // parsing. Body is plain readable JSON for the agent (no base64).
      blocks.push(
        `<recording name="${escapeXml(a.name, { forAttribute: true })}" mime="${RECORDING_MIME}" event-count="${a.eventCount}" duration-ms="${a.durationMs}"${truncAttr}>\n${escapeXml(a.json)}\n</recording>`,
      );
    }
  }

  if (blocks.length === 0) return '';

  // When the message carries at least one <recording>, prepend a schema
  // comment so the agent can interpret the JSON body without guessing
  // field meanings. Only inject when relevant to avoid spending tokens
  // on messages that don't need it.
  const hasRecording = attachments.some((a) => a.type === 'recording');
  const body = hasRecording
    ? `${RECORDING_SCHEMA_COMMENT}\n${blocks.join('\n\n')}`
    : blocks.join('\n\n');
  return `<attachments>\n${body}\n</attachments>`;
}

/**
 * Extract ImageContent array from attachments for multi-modal prompt.
 */
export function extractImages(attachments: Attachment[]): ImageContent[] {
  return attachments
    .filter((a): a is ImageAttachment => a.type === 'image')
    .map(a => ({ type: 'image' as const, data: a.data, mimeType: a.mimeType }));
}
