export interface ParsedYouTubeUrl {
  kind: 'playlist' | 'video';
  playlistId?: string;
  videoId?: string;
  canonicalUrl: string;
}

const ALLOWED_YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
]);

const ID_PATTERN = /^[a-zA-Z0-9_-]{6,128}$/;

function isValidId(value: string | null | undefined): value is string {
  return Boolean(value && ID_PATTERN.test(value));
}

/**
 * Parses a YouTube playlist or video URL into normalized identifiers.
 * Returns null if the URL is not a valid YouTube playlist or video URL.
 */
export function parseYouTubeUrl(rawUrl: string): ParsedYouTubeUrl | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  const listParam = parsed.searchParams.get('list');
  const playlistId = isValidId(listParam) ? listParam : undefined;

  let videoId: string | undefined;
  if (host === 'youtu.be') {
    const firstSegment = parsed.pathname.split('/').filter(Boolean)[0];
    if (isValidId(firstSegment)) {
      videoId = firstSegment;
    }
  } else {
    const vParam = parsed.searchParams.get('v');
    if (isValidId(vParam)) {
      videoId = vParam;
    } else {
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        segments.length >= 2 &&
        (segments[0] === 'shorts' ||
          segments[0] === 'embed' ||
          segments[0] === 'live') &&
        isValidId(segments[1])
      ) {
        videoId = segments[1];
      }
    }
  }

  if (playlistId) {
    return {
      kind: 'playlist',
      playlistId,
      videoId,
      canonicalUrl: `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}`,
    };
  }

  if (videoId) {
    return {
      kind: 'video',
      videoId,
      canonicalUrl: `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
    };
  }

  return null;
}

/**
 * Converts an ISO 8601 YouTube duration string (e.g. `PT1H2M3S`) into seconds.
 */
export function parseIsoDuration(duration?: string | null): number | undefined {
  if (!duration) return undefined;
  const match = duration.match(
    /^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i,
  );
  if (!match) return undefined;

  const days = Number(match[1] ?? 0);
  const hours = Number(match[2] ?? 0);
  const minutes = Number(match[3] ?? 0);
  const seconds = Number(match[4] ?? 0);

  if (!match[1] && !match[2] && !match[3] && !match[4]) {
    return undefined;
  }

  const total = days * 86400 + hours * 3600 + minutes * 60 + seconds;
  return Number.isFinite(total) ? total : undefined;
}

/**
 * Formats seconds as `MM:SS` or `H:MM:SS` for checklist badges.
 */
export function formatDuration(seconds?: number): string | null {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return null;
  }

  const rounded = Math.floor(seconds);
  const hrs = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secs = rounded % 60;

  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export interface ParsedPlaylistVideo {
  youtubeId: string;
  title: string;
  position: number;
  durationSec?: number;
}

export interface ParsedPlaylistData {
  title: string;
  channelTitle?: string;
  thumbnailUrl?: string;
  videos: ParsedPlaylistVideo[];
  continuationToken?: string;
}

function readTextField(field: unknown): string | undefined {
  if (!field || typeof field !== 'object') return undefined;
  const obj = field as Record<string, unknown>;
  if (typeof obj.simpleText === 'string') {
    return obj.simpleText.trim() || undefined;
  }
  if (Array.isArray(obj.runs)) {
    const joined = obj.runs
      .map((run) =>
        run && typeof run === 'object' && typeof (run as { text?: unknown }).text === 'string'
          ? (run as { text: string }).text
          : '',
      )
      .join('')
      .trim();
    return joined || undefined;
  }
  return undefined;
}

function pickLastThumbnailUrl(container: unknown): string | undefined {
  if (!container || typeof container !== 'object') return undefined;
  const thumbnails = (container as { thumbnails?: unknown }).thumbnails;
  if (!Array.isArray(thumbnails) || thumbnails.length === 0) return undefined;
  const last = thumbnails[thumbnails.length - 1];
  if (last && typeof last === 'object' && typeof (last as { url?: unknown }).url === 'string') {
    return (last as { url: string }).url;
  }
  return undefined;
}

/**
 * Extracts `ytInitialData` JSON from a YouTube HTML page using balanced-brace scanning.
 */
export function extractYtInitialData(html: string): unknown | null {
  const markers = [
    'var ytInitialData = ',
    'window["ytInitialData"] = ',
    'ytInitialData = ',
  ];

  let startIdx = -1;
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx !== -1) {
      startIdx = idx + marker.length;
      break;
    }
  }
  if (startIdx === -1) return null;

  const braceStart = html.indexOf('{', startIdx);
  if (braceStart === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = braceStart; i < html.length; i += 1) {
    const ch = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        const jsonSlice = html.slice(braceStart, i + 1);
        try {
          return JSON.parse(jsonSlice) as unknown;
        } catch {
          return null;
        }
      }
    }
  }

  return null;
}

function collectVideosAndContinuation(
  root: unknown,
  maxItems = 250,
): { videos: ParsedPlaylistVideo[]; continuationToken?: string } {
  const videos: ParsedPlaylistVideo[] = [];
  const seenIds = new Set<string>();
  let continuationToken: string | undefined;

  const stack: unknown[] = [root];

  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;

    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i -= 1) {
        stack.push(node[i]);
      }
      continue;
    }

    const record = node as Record<string, unknown>;

    if (record.playlistVideoRenderer && typeof record.playlistVideoRenderer === 'object') {
      const renderer = record.playlistVideoRenderer as Record<string, unknown>;
      const videoId =
        typeof renderer.videoId === 'string' && isValidId(renderer.videoId)
          ? renderer.videoId
          : undefined;
      const title = readTextField(renderer.title);
      const isUnavailable =
        title === 'Deleted video' ||
        title === 'Private video' ||
        title === '[Deleted video]' ||
        title === '[Private video]';

      if (videoId && title && !isUnavailable && !seenIds.has(videoId)) {
        seenIds.add(videoId);
        let durationSec: number | undefined;
        if (typeof renderer.lengthSeconds === 'string' || typeof renderer.lengthSeconds === 'number') {
          const parsedSec = Number(renderer.lengthSeconds);
          if (Number.isFinite(parsedSec) && parsedSec >= 0) {
            durationSec = Math.floor(parsedSec);
          }
        }

        if (videos.length < maxItems) {
          videos.push({
            youtubeId: videoId,
            title,
            position: videos.length,
            ...(durationSec !== undefined ? { durationSec } : {}),
          });
        }
      }
      continue;
    }

    if (
      !continuationToken &&
      record.continuationItemRenderer &&
      typeof record.continuationItemRenderer === 'object'
    ) {
      const cont = record.continuationItemRenderer as Record<string, unknown>;
      const endpoint = cont.continuationEndpoint as Record<string, unknown> | undefined;
      const command = endpoint?.continuationCommand as Record<string, unknown> | undefined;
      if (typeof command?.token === 'string' && command.token.trim()) {
        continuationToken = command.token.trim();
      }
      continue;
    }

    const keys = Object.keys(record);
    for (let i = keys.length - 1; i >= 0; i -= 1) {
      stack.push(record[keys[i]]);
    }
  }

  return { videos, continuationToken };
}

/**
 * Parses playlist metadata, video items, and optional continuation token from `ytInitialData`
 * (or a `youtubei/v1/browse` continuation response).
 */
export function parsePlaylistFromInitialData(
  data: unknown,
  playlistId: string,
  maxItems = 250,
): ParsedPlaylistData | null {
  if (!data || typeof data !== 'object') return null;
  const root = data as Record<string, unknown>;

  const header = (root.header as Record<string, unknown> | undefined)
    ?.playlistHeaderRenderer as Record<string, unknown> | undefined;
  const metadata = (root.metadata as Record<string, unknown> | undefined)
    ?.playlistMetadataRenderer as Record<string, unknown> | undefined;
  const microformat = (root.microformat as Record<string, unknown> | undefined)
    ?.microformatDataRenderer as Record<string, unknown> | undefined;

  const sidebarItems = (
    (root.sidebar as Record<string, unknown> | undefined)
      ?.playlistSidebarRenderer as Record<string, unknown> | undefined
  )?.items as Array<Record<string, unknown>> | undefined;

  const sidebarPrimary = sidebarItems?.[0]
    ?.playlistSidebarPrimaryInfoRenderer as Record<string, unknown> | undefined;
  const sidebarSecondary = sidebarItems?.[1]
    ?.playlistSidebarSecondaryInfoRenderer as Record<string, unknown> | undefined;
  const sidebarOwner = (
    sidebarSecondary?.videoOwner as Record<string, unknown> | undefined
  )?.videoOwnerRenderer as Record<string, unknown> | undefined;

  const { videos, continuationToken } = collectVideosAndContinuation(root, maxItems);

  const title =
    readTextField(header?.title) ||
    readTextField(sidebarPrimary?.title) ||
    (typeof metadata?.title === 'string' ? metadata.title.trim() : undefined) ||
    (typeof microformat?.title === 'string' ? microformat.title.trim() : undefined) ||
    (videos.length > 0 ? `Playlist ${playlistId}` : undefined);

  if (!title || videos.length === 0) {
    return null;
  }

  const channelTitle =
    readTextField(header?.ownerText) ||
    readTextField(header?.subtitle) ||
    readTextField(sidebarOwner?.title);

  const bannerThumb = pickLastThumbnailUrl(
    (
      (header?.playlistHeaderBanner as Record<string, unknown> | undefined)
        ?.heroPlaylistThumbnailRenderer as Record<string, unknown> | undefined
    )?.thumbnail,
  );
  const sidebarThumb = pickLastThumbnailUrl(
    (
      sidebarPrimary?.thumbnailRenderer as Record<string, unknown> | undefined
    )?.playlistVideoThumbnailRenderer
      ? (
          (
            sidebarPrimary?.thumbnailRenderer as Record<string, unknown> | undefined
          )?.playlistVideoThumbnailRenderer as Record<string, unknown> | undefined
        )?.thumbnail
      : undefined,
  );
  const microformatThumb = pickLastThumbnailUrl(microformat?.thumbnail);
  const firstVideoThumb = videos[0]
    ? `https://i.ytimg.com/vi/${encodeURIComponent(videos[0].youtubeId)}/hqdefault.jpg`
    : undefined;

  return {
    title,
    ...(channelTitle ? { channelTitle } : {}),
    thumbnailUrl: bannerThumb || sidebarThumb || microformatThumb || firstVideoThumb,
    videos,
    ...(continuationToken ? { continuationToken } : {}),
  };
}

/**
 * Extracts additional video items and next continuation token from a `youtubei/v1/browse` response.
 */
export function parsePlaylistContinuation(
  data: unknown,
  maxItems = 250,
): { videos: ParsedPlaylistVideo[]; continuationToken?: string } {
  return collectVideosAndContinuation(data, maxItems);
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
}

function extractXmlTag(block: string, tagName: string): string | undefined {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)</${tagName}>`, 'i');
  const match = block.match(regex);
  if (!match?.[1]) return undefined;
  const cleaned = decodeXmlEntities(match[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).trim();
  return cleaned || undefined;
}

/**
 * Parses a public YouTube playlist RSS/Atom feed (`feeds/videos.xml?playlist_id=...`).
 */
export function parsePlaylistFromRssXml(
  xml: string,
  playlistId: string,
  maxItems = 200,
): ParsedPlaylistData | null {
  if (!xml || !xml.includes('<entry>')) return null;

  const firstEntryIdx = xml.indexOf('<entry>');
  const feedHeader = firstEntryIdx > 0 ? xml.slice(0, firstEntryIdx) : xml;

  const title = extractXmlTag(feedHeader, 'title') || `Playlist ${playlistId}`;
  const authorBlock = feedHeader.match(/<author>([\s\S]*?)<\/author>/i)?.[1];
  const channelTitle = authorBlock ? extractXmlTag(authorBlock, 'name') : undefined;

  const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
  const videos: ParsedPlaylistVideo[] = [];
  let firstThumbnail: string | undefined;

  let match: RegExpExecArray | null;
  while ((match = entryRegex.exec(xml)) !== null && videos.length < maxItems) {
    const entry = match[1];
    const videoId = extractXmlTag(entry, 'yt:videoId');
    const videoTitle = extractXmlTag(entry, 'title');

    if (!videoId || !isValidId(videoId) || !videoTitle) continue;

    if (!firstThumbnail) {
      const thumbMatch = entry.match(/<media:thumbnail[^>]+url="([^"]+)"/i);
      firstThumbnail = thumbMatch?.[1]
        ? decodeXmlEntities(thumbMatch[1])
        : `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
    }

    videos.push({
      youtubeId: videoId,
      title: videoTitle,
      position: videos.length,
    });
  }

  if (videos.length === 0) return null;

  return {
    title,
    ...(channelTitle ? { channelTitle } : {}),
    ...(firstThumbnail ? { thumbnailUrl: firstThumbnail } : {}),
    videos,
  };
}

function extractVideoIdFromPipedUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  const match = rawUrl.match(/[?&]v=([a-zA-Z0-9_-]{6,128})/);
  if (match?.[1] && isValidId(match[1])) {
    return match[1];
  }
  const shortMatch = rawUrl.match(/youtu\.be\/([a-zA-Z0-9_-]{6,128})/);
  if (shortMatch?.[1] && isValidId(shortMatch[1])) {
    return shortMatch[1];
  }
  return undefined;
}

/**
 * Parses a Piped playlist or nextpage JSON response (`relatedStreams`, `nextpage`).
 */
export function parsePlaylistFromPiped(
  data: unknown,
  playlistId: string,
  maxItems = 250,
): ParsedPlaylistData | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;

  const streams = Array.isArray(record.relatedStreams)
    ? record.relatedStreams
    : [];

  const videos: ParsedPlaylistVideo[] = [];
  const seenIds = new Set<string>();

  for (const item of streams) {
    if (!item || typeof item !== 'object') continue;
    const stream = item as Record<string, unknown>;
    const videoId = extractVideoIdFromPipedUrl(
      typeof stream.url === 'string' ? stream.url : undefined,
    );
    const title =
      typeof stream.title === 'string' ? stream.title.trim() : undefined;

    if (
      !videoId ||
      !title ||
      title === 'Deleted video' ||
      title === 'Private video' ||
      seenIds.has(videoId)
    ) {
      continue;
    }

    seenIds.add(videoId);
    let durationSec: number | undefined;
    if (typeof stream.duration === 'number' && Number.isFinite(stream.duration) && stream.duration >= 0) {
      durationSec = Math.floor(stream.duration);
    }

    if (videos.length < maxItems) {
      videos.push({
        youtubeId: videoId,
        title,
        position: videos.length,
        ...(durationSec !== undefined ? { durationSec } : {}),
      });
    }
  }

  if (videos.length === 0) return null;

  const title =
    (typeof record.name === 'string' && record.name.trim()) ||
    `Playlist ${playlistId}`;
  const channelTitle =
    typeof record.uploader === 'string' && record.uploader.trim()
      ? record.uploader.trim()
      : undefined;
  const thumbnailUrl =
    (typeof record.thumbnailUrl === 'string' && record.thumbnailUrl.trim()) ||
    `https://i.ytimg.com/vi/${encodeURIComponent(videos[0].youtubeId)}/hqdefault.jpg`;
  const continuationToken =
    typeof record.nextpage === 'string' && record.nextpage.trim()
      ? record.nextpage.trim()
      : undefined;

  return {
    title,
    ...(channelTitle ? { channelTitle } : {}),
    thumbnailUrl,
    videos,
    ...(continuationToken ? { continuationToken } : {}),
  };
}

/**
 * Parses an Invidious `/api/v1/playlists/:id` JSON response.
 */
export function parsePlaylistFromInvidious(
  data: unknown,
  playlistId: string,
  maxItems = 250,
): ParsedPlaylistData | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;

  const rawVideos = Array.isArray(record.videos) ? record.videos : [];
  const videos: ParsedPlaylistVideo[] = [];
  const seenIds = new Set<string>();

  for (const item of rawVideos) {
    if (!item || typeof item !== 'object') continue;
    const video = item as Record<string, unknown>;
    const videoId =
      typeof video.videoId === 'string' && isValidId(video.videoId)
        ? video.videoId
        : undefined;
    const title =
      typeof video.title === 'string' ? video.title.trim() : undefined;

    if (
      !videoId ||
      !title ||
      title === '[Deleted video]' ||
      title === '[Private video]' ||
      title === 'Deleted video' ||
      title === 'Private video' ||
      seenIds.has(videoId)
    ) {
      continue;
    }

    seenIds.add(videoId);
    let durationSec: number | undefined;
    if (
      typeof video.lengthSeconds === 'number' &&
      Number.isFinite(video.lengthSeconds) &&
      video.lengthSeconds >= 0
    ) {
      durationSec = Math.floor(video.lengthSeconds);
    }

    if (videos.length < maxItems) {
      videos.push({
        youtubeId: videoId,
        title,
        position: videos.length,
        ...(durationSec !== undefined ? { durationSec } : {}),
      });
    }
  }

  if (videos.length === 0) return null;

  const title =
    (typeof record.title === 'string' && record.title.trim()) ||
    `Playlist ${playlistId}`;
  const channelTitle =
    typeof record.author === 'string' && record.author.trim()
      ? record.author.trim()
      : undefined;
  const thumbnailUrl =
    (typeof record.playlistThumbnail === 'string' &&
      record.playlistThumbnail.trim()) ||
    `https://i.ytimg.com/vi/${encodeURIComponent(videos[0].youtubeId)}/hqdefault.jpg`;

  return {
    title,
    ...(channelTitle ? { channelTitle } : {}),
    thumbnailUrl,
    videos,
  };
}
