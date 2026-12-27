import type { Manifest, OfflineHome, OpResult, PackItem, PartKind } from '../lib/offline';
export type Pack = {
  key: string;
  user: string;
  lesson: string;
  title: string;
  course: string;
  courseTitle: string;
  topic: number;
  /** tayyor nusxa versiyasi; yo'q bo'lsa — hali to'liq yuklanmagan */
  ver?: string;
  n?: number;
  verAt?: number;
  at: number;
  slides?: number;
  questions?: number;
  parts?: PartKind[];
  bytes?: number;
  /** serverdagi eng yangi versiya */
  fresh?: string;
  next?: { ver: string; n: number; parts: PartKind[]; total: number; got: number };
};
export type Op = {
  id: string;
  user: string;
  seq: number;
  at: number;
  kind: 'test' | 'seen' | 'place';
  lesson: string;
  title?: string;
  attempt?: number;
  total?: number;
  state: 'saved' | 'sending' | 'accepted' | 'review';
  result?: Omit<OpResult, 'id' | 'state'>;
  doneAt?: number;
};
export class OfflineError extends Error {
  code: string;
}
export function supported(): boolean;
export function getMeta<T = unknown>(key: string): Promise<T | undefined>;
export function setMeta(key: string, value: unknown): Promise<unknown>;
export function onChange(fn: () => void): () => void;
export function setOwner(user: string | null): Promise<void>;
export function packsOf(user: string): Promise<Pack[]>;
export function wipe(user?: string): Promise<void>;
export function removePack(user: string, lesson: string): Promise<void>;
export function manifest(lesson: string): Promise<Manifest>;
export function home(have?: string[]): Promise<OfflineHome>;
export function wanted(m: Manifest, parts: PartKind[]): PackItem[];
export function sizeOf(list: { bytes: number }[]): number;
export function savePack(
  user: string,
  lesson: string,
  parts: PartKind[],
  onProgress?: (got: number, total: number) => void,
  signal?: AbortSignal,
): Promise<{ ver: string; n: number; updated: boolean }>;
export function opsOf(user: string): Promise<Op[]>;
export function waiting(list: Op[]): Op[];
export function dropOp(user: string, id: string): Promise<void>;
export function sync(user: string): Promise<{ sent: number; left: number }>;
export function refresh(user: string): Promise<OfflineHome>;
export function unsent(user: string): Promise<{ tests: number; marks: number; drafts: number }>;
