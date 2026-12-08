import type { SavedDownloadItem, WatchProgressEntry } from '../types';

const KEYS = {
  enrolled: 'hiru_stydy_enrolled_v1',
  downloads: 'hiru_stydy_downloads_v1',
  progress: 'hiru_stydy_progress_v1',
  likes: 'hiru_stydy_likes_v1',
  studentName: 'hiru_stydy_student_name_v1',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export function getEnrolledIds(): number[] {
  return readJson<number[]>(KEYS.enrolled, []);
}

export function toggleEnrolledId(courseId: number): number[] {
  const curr = getEnrolledIds();
  const next = curr.includes(courseId)
    ? curr.filter((id) => id !== courseId)
    : [courseId, ...curr];
  writeJson(KEYS.enrolled, next);
  return next;
}

export function getSavedDownloads(): SavedDownloadItem[] {
  return readJson<SavedDownloadItem[]>(KEYS.downloads, []);
}

export function saveDownloadItem(item: SavedDownloadItem): SavedDownloadItem[] {
  const curr = getSavedDownloads().filter((x) => x.id !== item.id);
  const next = [item, ...curr];
  writeJson(KEYS.downloads, next);
  return next;
}

export function removeDownloadItem(id: string): SavedDownloadItem[] {
  const next = getSavedDownloads().filter((x) => x.id !== id);
  writeJson(KEYS.downloads, next);
  return next;
}

export function getAllWatchProgress(): Record<string, WatchProgressEntry> {
  return readJson<Record<string, WatchProgressEntry>>(KEYS.progress, {});
}

export function getWatchProgress(courseId: number, contentId: number): WatchProgressEntry | null {
  const all = getAllWatchProgress();
  return all[`${courseId}:${contentId}`] ?? null;
}

export function saveWatchProgress(entry: WatchProgressEntry): void {
  const all = getAllWatchProgress();
  all[`${entry.courseId}:${entry.contentId}`] = entry;
  writeJson(KEYS.progress, all);
}

export function getRecentWatched(limit = 6): WatchProgressEntry[] {
  const all = Object.values(getAllWatchProgress());
  return all
    .filter((x) => x.position > 5 || x.completed)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, limit);
}

export function getLikedCommentIds(): number[] {
  return readJson<number[]>(KEYS.likes, []);
}

export function toggleLikedComment(id: number): number[] {
  const curr = getLikedCommentIds();
  const next = curr.includes(id) ? curr.filter((x) => x !== id) : [...curr, id];
  writeJson(KEYS.likes, next);
  return next;
}

export function getStudentName(): string {
  try {
    return localStorage.getItem(KEYS.studentName) || '';
  } catch {
    return '';
  }
}

export function setStudentName(name: string): void {
  try {
    localStorage.setItem(KEYS.studentName, name);
  } catch {
    // ignore
  }
}
