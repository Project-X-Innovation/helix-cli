import { readFileSync } from "node:fs";
import { basename, extname } from "node:path";
import type { HxConfig } from "../lib/config.js";
import { delegationsRequest, type FetchLike } from "./http.js";

type You = { address: string; label: string };
type Line = { id: string; status: string; title: string; takenLabel?: string | null };
type MineResult = { you: You; delegations: Line[] };

/** What the server takes in one answer (it checks again, authoritatively). */
export const FILES_MAX = 5;
export const FILES_TOTAL_MAX_BYTES = 1_400_000;

/** The file types Helix keeps for an answer, by extension. */
const CONTENT_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".csv": "text/csv",
  ".txt": "text/plain",
  ".md": "text/markdown",
};

export function contentTypeOf(path: string): string {
  const type = CONTENT_TYPES[extname(path).toLowerCase()];
  if (!type) {
    throw new Error(
      `${basename(path)}: Helix keeps PDF, images, Word, Excel, PowerPoint, CSV, text and markdown files in an answer. Send this one as a link (--link).`,
    );
  }
  return type;
}

/**
 * One line for `--count`: how many need this delegate, and for which credential. That is the ones not yet taken, plus,
 * given the label a delegate takes under, the ones taken under that label and not answered: a take left half done (a
 * crash, a timeout) that the next run must finish. The count comes first, so `${n%% *}` reads it.
 */
export function countLine(result: MineResult, label?: string): string {
  const asked = result.delegations.filter((d) => d.status === "ASKED").length;
  const line = (n: number) => `${n} waiting for ${result.you.label}`;
  if (label === undefined) return line(asked);
  const mine = result.delegations.filter((d) => d.status === "TAKEN" && d.takenLabel === label).length;
  return `${line(asked + mine)} (${asked} not taken, ${mine} taken as "${label}" and not answered)`;
}

export async function cmdMine(
  config: HxConfig,
  options: { all?: boolean; count?: boolean; label?: string; fetchImpl?: FetchLike; timeoutMs?: number },
): Promise<string> {
  const result = (await delegationsRequest(config, "GET", "/mine", {
    query: options.all ? { include: "all" } : {},
    fetchImpl: options.fetchImpl,
    timeoutMs: options.timeoutMs,
  })) as MineResult;
  return options.count ? countLine(result, options.label) : JSON.stringify(result, null, 2);
}

export async function cmdTake(config: HxConfig, id: string, options: { label?: string; fetchImpl?: FetchLike }): Promise<string> {
  const result = await delegationsRequest(config, "POST", `/${encodeURIComponent(id)}/take`, {
    body: options.label === undefined ? {} : { label: options.label },
    fetchImpl: options.fetchImpl,
  });
  return JSON.stringify(result, null, 2);
}

export type AnswerOptions = {
  summary: string;
  answerFile?: string;
  files?: string[];
  links?: string[];
  label?: string;
  fetchImpl?: FetchLike;
  /** Injectable for tests. */
  readFile?: (path: string) => Buffer;
};

/** The answer's body as the server takes it: files read and base64-encoded here. */
export function answerBody(options: AnswerOptions): Record<string, unknown> {
  const read = options.readFile ?? ((path: string) => readFileSync(path));
  if (!options.summary.trim()) throw new Error("--summary must say something.");
  const files = options.files ?? [];
  if (files.length > FILES_MAX) throw new Error(`At most ${FILES_MAX} files in one answer; send the others as links (--link).`);
  const contents = files.map((path) => ({ path, contentType: contentTypeOf(path), bytes: read(path) }));
  const total = contents.reduce((sum, file) => sum + file.bytes.length, 0);
  if (total > FILES_TOTAL_MAX_BYTES) {
    throw new Error(`The files come to ${total} bytes; at most ${FILES_TOTAL_MAX_BYTES} go in one answer. Send the bigger ones as links (--link).`);
  }
  const encoded = contents.map((file) => ({ name: basename(file.path), contentType: file.contentType, data: file.bytes.toString("base64") }));

  const body: Record<string, unknown> = { summary: options.summary };
  if (options.answerFile !== undefined) body.answer = read(options.answerFile).toString("utf8");
  if (options.links && options.links.length > 0) body.links = options.links;
  if (encoded.length > 0) body.files = encoded;
  if (options.label !== undefined) body.label = options.label;
  return body;
}

export async function cmdAnswer(config: HxConfig, id: string, options: AnswerOptions): Promise<string> {
  const result = await delegationsRequest(config, "POST", `/${encodeURIComponent(id)}/answer`, {
    body: answerBody(options),
    timeoutMs: 120_000,
    fetchImpl: options.fetchImpl,
  });
  return JSON.stringify(result, null, 2);
}
