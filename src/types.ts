export interface BatchItem {
  id: number;
  title: string;
  thumbnail: string;
  category: 'new' | 'old' | string;
}

export interface BatchesResponse {
  new: BatchItem[];
  old: BatchItem[];
  scrape?: {
    status?: string;
    batchesDone?: number;
    batchesTotal?: number;
    foldersDone?: number;
    itemsFound?: number;
    message?: string;
  };
  error?: string;
}

export interface ContentCounts {
  pdf?: { free?: number; paid?: number };
  test?: { free?: number; paid?: number };
  video?: { free?: number; paid?: number };
  links?: { free?: number; paid?: number };
  notes?: { free?: number; paid?: number };
  folders?: { total?: number; direct?: number };
}

export interface FolderData {
  id: number;
  title: string;
  thumbnail?: string | null;
  content_counts?: ContentCounts;
}

export interface FileData {
  id: number;
  file_type?: number; // 1 = PDF, 2 = Video, 3 = Test/other
  video_type?: number;
  vdc_id?: string | null;
  is_live?: number;
  is_drm?: number;
  duration?: number;
  created_at?: number;
  thumbnail?: string | null;
  has_pdf?: string;
  file_url?: string;
}

export interface ContentEntry {
  type: 'folder' | 'file' | 'test' | string;
  entity_id: string;
  title: string;
  data: FolderData & FileData;
}

export interface OverviewSection {
  id: number;
  title: string;
  thumbnail?: string | null;
}

export interface BatchOverview {
  id: number;
  title: string;
  thumbnail?: string | null;
  description?: string;
  sections?: OverviewSection[];
}

export interface RelatedPdf {
  contentId: number;
  title: string;
}

export interface ResolvedMedia {
  title?: string;
  fileUrl?: string;
  thumbnail?: string;
  duration?: number;
  isDrm?: boolean;
  isPdf?: boolean;
  isYouTube?: boolean;
  videoType?: number;
  isLive?: boolean;
}

export interface ResolveResponse {
  ok: boolean;
  reason?: string;
  media?: ResolvedMedia;
  folderId?: number;
  relatedPdfs?: RelatedPdf[];
}

export interface LectureComment {
  id: number;
  authorName: string;
  authorAvatar?: string;
  isBot?: boolean;
  body: string;
  parentId?: number;
  likes: number;
  createdAt: string;
}

export interface KeyStatusResponse {
  key: {
    hasKey: boolean;
    masked: string;
    expiresAt: string | null;
    expired: boolean;
  };
  catalog: {
    batches: number;
    folders: number;
    items: number;
    videos: number;
    pdfs: number;
    tests: number;
    scrape?: {
      status?: string;
      foldersDone?: number;
      itemsFound?: number;
      message?: string;
      finishedAt?: string;
    };
  };
}

export interface SavedDownloadItem {
  id: string; // `${courseId}:${contentId}`
  courseId: number;
  courseTitle: string;
  contentId: number;
  title: string;
  kind: 'video' | 'pdf';
  thumbnail?: string;
  fileUrl?: string;
  duration?: number;
  savedAt: number;
}

export interface WatchProgressEntry {
  courseId: number;
  courseTitle?: string;
  contentId: number;
  title: string;
  thumbnail?: string;
  position: number;
  duration: number;
  completed: boolean;
  updatedAt: number;
}

export type HomeTab = 'latest' | 'enrolled' | 'old' | 'downloads';
export type BatchTab = 'content' | 'live' | 'overview';

export type AppView =
  | { name: 'home'; tab?: HomeTab }
  | { name: 'batch'; courseId: number; tab: BatchTab }
  | {
      name: 'player';
      courseId: number;
      contentId: number;
      title?: string;
      kind?: 'video' | 'pdf';
      folderId?: number;
      live?: boolean;
    }
  | { name: 'test'; courseId: number; contentId: number; title?: string }
  | { name: 'access' };

export function viewToHash(v: AppView): string {
  switch (v.name) {
    case 'batch':
      return `#/batch/${v.courseId}/${v.tab}`;
    case 'player':
      return `#/play/${v.courseId}/${v.contentId}${v.live ? '/live' : ''}`;
    case 'test':
      return `#/test/${v.courseId}/${v.contentId}`;
    case 'access':
      return '#/access';
    case 'home':
    default:
      return v.tab && v.tab !== 'latest' ? `#/${v.tab}` : '#/';
  }
}

export function hashToView(hash: string): AppView {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'batch' && parts[1]) {
    const tab = parts[2];
    return {
      name: 'batch',
      courseId: Number(parts[1]),
      tab: tab === 'overview' || tab === 'live' || tab === 'content' ? tab : 'content',
    };
  }
  if (parts[0] === 'play' && parts[1] && parts[2]) {
    return {
      name: 'player',
      courseId: Number(parts[1]),
      contentId: Number(parts[2]),
      live: parts[3] === 'live',
    };
  }
  if (parts[0] === 'test' && parts[1] && parts[2]) {
    return {
      name: 'test',
      courseId: Number(parts[1]),
      contentId: Number(parts[2]),
    };
  }
  if (parts[0] === 'access') {
    return { name: 'access' };
  }
  if (parts[0] === 'enrolled' || parts[0] === 'old' || parts[0] === 'downloads') {
    return { name: 'home', tab: parts[0] };
  }
  return { name: 'home', tab: 'latest' };
}

export function formatDuration(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}
