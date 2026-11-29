import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  extractYtInitialData,
  parsePlaylistContinuation,
  parsePlaylistFromInitialData,
  parsePlaylistFromInvidious,
  parsePlaylistFromPiped,
  parsePlaylistFromRssXml,
  parseYouTubeUrl,
  type ParsedPlaylistData,
} from '@/lib/youtube';

const MAX_PLAYLIST_ITEMS = 250;
const MAX_CONTINUATION_PAGES = 4;
const PUBLIC_INSTANCE_TIMEOUT_MS = 4_500;
const REQUEST_TIMEOUT_MS = 10_000;
const YOUTUBE_OEMBED_URL = 'https://www.youtube.com/oembed';
const YOUTUBE_BROWSE_URL =
  'https://www.youtube.com/youtubei/v1/browse?prettyPrint=false';
const INNERTUBE_CLIENT_VERSION = '2.20250101.00.00';

const PIPED_INSTANCES = [
  'https://pipedapi.kavin.rocks',
  'https://api.piped.private.coffee',
  'https://pipedapi.adminforge.de',
] as const;

const INVIDIOUS_INSTANCES = [
  'https://inv.nadeko.net',
  'https://yewtu.be',
] as const;

const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const INNERTUBE_HEADERS = {
  'Content-Type': 'application/json',
  'User-Agent': BROWSER_USER_AGENT,
  Origin: 'https://www.youtube.com',
  Referer: 'https://www.youtube.com/',
  'X-YouTube-Client-Name': '1',
  'X-YouTube-Client-Version': INNERTUBE_CLIENT_VERSION,
};

const INNERTUBE_CONTEXT = {
  client: {
    clientName: 'WEB',
    clientVersion: INNERTUBE_CLIENT_VERSION,
    hl: 'en',
    gl: 'US',
  },
};

const ImportRequestSchema = z.object({
  url: z.string().trim().min(1).max(2048),
});

export type YouTubeImportErrorCode =
  | 'INVALID_URL'
  | 'YOUTUBE_MIX_UNSUPPORTED'
  | 'PLAYLIST_PRIVATE_OR_NOT_FOUND'
  | 'YOUTUBE_UNAVAILABLE';

export interface ImportedVideoDTO {
  youtubeId: string;
  title: string;
  position: number;
  durationSec?: number;
}

export interface ImportYouTubeResponse {
  playlist: {
    id: string;
    title: string;
    channelTitle?: string;
    thumbnailUrl?: string;
    sourceUrl: string;
  };
  videos: ImportedVideoDTO[];
  partial?: boolean;
}

interface YouTubeOEmbedResponse {
  title?: string;
  author_name?: string;
  thumbnail_url?: string;
}

class UpstreamError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function errorResponse(
  code: YouTubeImportErrorCode,
  error: string,
  status: number,
) {
  return NextResponse.json({ code, error }, { status });
}

async function fetchText(
  url: string,
  headers: Record<string, string>,
  timeoutMs = REQUEST_TIMEOUT_MS,
) {
  const response = await fetch(url, {
    method: 'GET',
    headers,
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new UpstreamError(response.status, `Upstream HTTP ${response.status}`);
  }

  return await response.text();
}

async function fetchJson<T>(
  url: string,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new UpstreamError(response.status, `Upstream HTTP ${response.status}`);
  }

  return (await response.json()) as T;
}

async function importSingleVideoWithOEmbed(
  videoId: string,
  sourceUrl: string,
): Promise<ImportYouTubeResponse> {
  const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  const oembedParams = new URLSearchParams({
    url: watchUrl,
    format: 'json',
  });

  const data = await fetchJson<YouTubeOEmbedResponse>(
    `${YOUTUBE_OEMBED_URL}?${oembedParams.toString()}`,
  );

  const title = data.title?.trim();
  if (!title) {
    throw new UpstreamError(404, 'Video metadata unavailable');
  }

  return {
    playlist: {
      id: `video:${videoId}`,
      title,
      channelTitle: data.author_name?.trim() || undefined,
      thumbnailUrl:
        data.thumbnail_url ||
        `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`,
      sourceUrl,
    },
    videos: [
      {
        youtubeId: videoId,
        title,
        position: 0,
      },
    ],
  };
}

async function importFromPipedInstance(
  baseUrl: string,
  playlistId: string,
  sourceUrl: string,
): Promise<ImportYouTubeResponse | null> {
  const firstJson = await fetchJson<unknown>(
    `${baseUrl}/playlists/${encodeURIComponent(playlistId)}`,
    PUBLIC_INSTANCE_TIMEOUT_MS,
  );
  const parsed = parsePlaylistFromPiped(
    firstJson,
    playlistId,
    MAX_PLAYLIST_ITEMS,
  );
  if (!parsed || parsed.videos.length === 0) return null;

  const videos: ImportedVideoDTO[] = [...parsed.videos];
  const seenIds = new Set(videos.map((v) => v.youtubeId));
  let nextpage = parsed.continuationToken;
  let pagesFetched = 0;

  while (
    nextpage &&
    videos.length < MAX_PLAYLIST_ITEMS &&
    pagesFetched < MAX_CONTINUATION_PAGES
  ) {
    pagesFetched += 1;
    try {
      const nextJson = await fetchJson<unknown>(
        `${baseUrl}/nextpage/playlists/${encodeURIComponent(playlistId)}?nextpage=${encodeURIComponent(nextpage)}`,
        PUBLIC_INSTANCE_TIMEOUT_MS,
      );
      const nextParsed = parsePlaylistFromPiped(
        nextJson,
        playlistId,
        MAX_PLAYLIST_ITEMS - videos.length,
      );
      if (!nextParsed || nextParsed.videos.length === 0) break;

      for (const item of nextParsed.videos) {
        if (seenIds.has(item.youtubeId)) continue;
        seenIds.add(item.youtubeId);
        videos.push({
          ...item,
          position: videos.length,
        });
        if (videos.length >= MAX_PLAYLIST_ITEMS) break;
      }

      nextpage = nextParsed.continuationToken;
    } catch {
      break;
    }
  }

  return {
    playlist: {
      id: playlistId,
      title: parsed.title,
      ...(parsed.channelTitle ? { channelTitle: parsed.channelTitle } : {}),
      ...(parsed.thumbnailUrl ? { thumbnailUrl: parsed.thumbnailUrl } : {}),
      sourceUrl,
    },
    videos,
  };
}

async function importFromInvidiousInstance(
  baseUrl: string,
  playlistId: string,
  sourceUrl: string,
): Promise<ImportYouTubeResponse | null> {
  const firstJson = await fetchJson<unknown>(
    `${baseUrl}/api/v1/playlists/${encodeURIComponent(playlistId)}?page=1`,
    PUBLIC_INSTANCE_TIMEOUT_MS,
  );
  const parsed = parsePlaylistFromInvidious(
    firstJson,
    playlistId,
    MAX_PLAYLIST_ITEMS,
  );
  if (!parsed || parsed.videos.length === 0) return null;

  const videos: ImportedVideoDTO[] = [...parsed.videos];
  const seenIds = new Set(videos.map((v) => v.youtubeId));
  let lastPageCount = parsed.videos.length;
  let page = 2;

  while (
    lastPageCount === 100 &&
    videos.length < MAX_PLAYLIST_ITEMS &&
    page <= 3
  ) {
    try {
      const nextJson = await fetchJson<unknown>(
        `${baseUrl}/api/v1/playlists/${encodeURIComponent(playlistId)}?page=${page}`,
        PUBLIC_INSTANCE_TIMEOUT_MS,
      );
      const nextParsed = parsePlaylistFromInvidious(
        nextJson,
        playlistId,
        MAX_PLAYLIST_ITEMS - videos.length,
      );
      if (!nextParsed || nextParsed.videos.length === 0) break;

      lastPageCount = nextParsed.videos.length;
      for (const item of nextParsed.videos) {
        if (seenIds.has(item.youtubeId)) continue;
        seenIds.add(item.youtubeId);
        videos.push({
          ...item,
          position: videos.length,
        });
        if (videos.length >= MAX_PLAYLIST_ITEMS) break;
      }
      page += 1;
    } catch {
      break;
    }
  }

  return {
    playlist: {
      id: playlistId,
      title: parsed.title,
      ...(parsed.channelTitle ? { channelTitle: parsed.channelTitle } : {}),
      ...(parsed.thumbnailUrl ? { thumbnailUrl: parsed.thumbnailUrl } : {}),
      sourceUrl,
    },
    videos,
  };
}

/**
 * Tier 1: Keyless public Piped & Invidious JSON APIs with instance failover.
 */
async function importPlaylistTier1PublicInstances(
  playlistId: string,
  sourceUrl: string,
): Promise<ImportYouTubeResponse | null> {
  for (const baseUrl of PIPED_INSTANCES) {
    try {
      const result = await importFromPipedInstance(
        baseUrl,
        playlistId,
        sourceUrl,
      );
      if (result) return result;
    } catch {
      // Try next public instance
    }
  }

  for (const baseUrl of INVIDIOUS_INSTANCES) {
    try {
      const result = await importFromInvidiousInstance(
        baseUrl,
        playlistId,
        sourceUrl,
      );
      if (result) return result;
    } catch {
      // Try next public instance
    }
  }

  return null;
}

async function fetchBrowsePayload(body: Record<string, unknown>): Promise<unknown> {
  const response = await fetch(YOUTUBE_BROWSE_URL, {
    method: 'POST',
    headers: {
      ...INNERTUBE_HEADERS,
      Accept: 'application/json',
    },
    body: JSON.stringify({
      context: INNERTUBE_CONTEXT,
      ...body,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new UpstreamError(response.status, `Upstream HTTP ${response.status}`);
  }

  return (await response.json()) as unknown;
}

async function paginatePlaylistWithContinuation(
  parsed: ParsedPlaylistData,
  playlistId: string,
  sourceUrl: string,
): Promise<ImportYouTubeResponse> {
  const videos: ImportedVideoDTO[] = [...parsed.videos];
  const seenIds = new Set(videos.map((v) => v.youtubeId));
  let token = parsed.continuationToken;
  let pagesFetched = 0;

  while (
    token &&
    videos.length < MAX_PLAYLIST_ITEMS &&
    pagesFetched < MAX_CONTINUATION_PAGES
  ) {
    pagesFetched += 1;
    try {
      const json = await fetchBrowsePayload({ continuation: token });
      const nextPage = parsePlaylistContinuation(
        json,
        MAX_PLAYLIST_ITEMS - videos.length,
      );
      if (nextPage.videos.length === 0) break;

      for (const item of nextPage.videos) {
        if (seenIds.has(item.youtubeId)) continue;
        seenIds.add(item.youtubeId);
        videos.push({
          ...item,
          position: videos.length,
        });
        if (videos.length >= MAX_PLAYLIST_ITEMS) break;
      }

      token = nextPage.continuationToken;
    } catch {
      break;
    }
  }

  return {
    playlist: {
      id: playlistId,
      title: parsed.title,
      ...(parsed.channelTitle ? { channelTitle: parsed.channelTitle } : {}),
      ...(parsed.thumbnailUrl ? { thumbnailUrl: parsed.thumbnailUrl } : {}),
      sourceUrl,
    },
    videos,
  };
}

/**
 * Tier 2: Direct InnerTube JSON API (`POST /youtubei/v1/browse?prettyPrint=false`).
 */
async function importPlaylistTier2InnerTube(
  playlistId: string,
  sourceUrl: string,
): Promise<ImportYouTubeResponse | null> {
  const browseId = playlistId.startsWith('VL') ? playlistId : `VL${playlistId}`;
  const json = await fetchBrowsePayload({ browseId });

  const parsed = parsePlaylistFromInitialData(
    json,
    playlistId,
    MAX_PLAYLIST_ITEMS,
  );
  if (!parsed || parsed.videos.length === 0) return null;

  return paginatePlaylistWithContinuation(parsed, playlistId, sourceUrl);
}

/**
 * Tier 3: HTML `ytInitialData` fallback with consent bypass cookie.
 */
async function importPlaylistTier3Html(
  playlistId: string,
  sourceUrl: string,
): Promise<ImportYouTubeResponse | null> {
  const playlistUrl = `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}&hl=en`;
  const html = await fetchText(playlistUrl, {
    'User-Agent': BROWSER_USER_AGENT,
    'Accept-Language': 'en-US,en;q=0.9',
    Accept: 'text/html,application/xhtml+xml',
    Cookie: 'SOCS=CAI; CONSENT=YES+cb',
  });

  const initialData = extractYtInitialData(html);
  if (!initialData) return null;

  const parsed = parsePlaylistFromInitialData(
    initialData,
    playlistId,
    MAX_PLAYLIST_ITEMS,
  );
  if (!parsed || parsed.videos.length === 0) return null;

  return paginatePlaylistWithContinuation(parsed, playlistId, sourceUrl);
}

/**
 * Tier 4: Last-resort public RSS feed (`feeds/videos.xml`, limited to 15 items).
 */
async function importPlaylistTier4Rss(
  playlistId: string,
  sourceUrl: string,
): Promise<ImportYouTubeResponse | null> {
  const rssUrl = `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`;
  const xml = await fetchText(rssUrl, {
    'User-Agent': BROWSER_USER_AGENT,
    'Accept-Language': 'en-US,en;q=0.9',
    Accept: 'application/xml,text/xml',
  });

  const parsed = parsePlaylistFromRssXml(xml, playlistId, MAX_PLAYLIST_ITEMS);
  if (!parsed || parsed.videos.length === 0) return null;

  return {
    playlist: {
      id: playlistId,
      title: parsed.title,
      ...(parsed.channelTitle ? { channelTitle: parsed.channelTitle } : {}),
      ...(parsed.thumbnailUrl ? { thumbnailUrl: parsed.thumbnailUrl } : {}),
      sourceUrl,
    },
    videos: parsed.videos,
    partial: true,
  };
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse('INVALID_URL', 'Please provide a valid YouTube URL.', 400);
  }

  const validation = ImportRequestSchema.safeParse(body);
  if (!validation.success) {
    return errorResponse('INVALID_URL', 'Please provide a valid YouTube URL.', 400);
  }

  const parsed = parseYouTubeUrl(validation.data.url);
  if (!parsed) {
    return errorResponse(
      'INVALID_URL',
      'Unsupported or invalid YouTube link.',
      400,
    );
  }

  // Auto-Mix (RD... / RDEM...): import the single video if present, else reject cleanly.
  if (parsed.playlistId?.startsWith('RD')) {
    if (parsed.videoId) {
      try {
        const videoResult = await importSingleVideoWithOEmbed(
          parsed.videoId,
          `https://www.youtube.com/watch?v=${encodeURIComponent(parsed.videoId)}`,
        );
        return NextResponse.json(videoResult, { status: 200 });
      } catch (err) {
        if (err instanceof UpstreamError && (err.status === 404 || err.status === 401)) {
          return errorResponse(
            'PLAYLIST_PRIVATE_OR_NOT_FOUND',
            'This video is private or unavailable.',
            404,
          );
        }
        return errorResponse(
          'YOUTUBE_UNAVAILABLE',
          'YouTube is temporarily unavailable. Please try again.',
          502,
        );
      }
    }

    return errorResponse(
      'YOUTUBE_MIX_UNSUPPORTED',
      'YouTube Mix playlists cannot be imported. Paste a regular playlist or single video link.',
      400,
    );
  }

  // Public Playlist: Tier 1 (Piped/Invidious) -> Tier 2 (InnerTube) -> Tier 3 (HTML) -> Tier 4 (RSS)
  if (parsed.playlistId) {
    let sawUpstreamFailure = false;
    let sawNotFound = false;

    const tiers = [
      importPlaylistTier1PublicInstances,
      importPlaylistTier2InnerTube,
      importPlaylistTier3Html,
      importPlaylistTier4Rss,
    ];

    for (const runTier of tiers) {
      try {
        const result = await runTier(parsed.playlistId, parsed.canonicalUrl);
        if (result) {
          return NextResponse.json(result, { status: 200 });
        }
      } catch (err) {
        if (err instanceof UpstreamError && err.status === 404) {
          sawNotFound = true;
        } else {
          sawUpstreamFailure = true;
        }
      }
    }

    // If URL also carried a single video ID, fall back to importing that video.
    if (parsed.videoId) {
      try {
        const fallback = await importSingleVideoWithOEmbed(
          parsed.videoId,
          `https://www.youtube.com/watch?v=${encodeURIComponent(parsed.videoId)}`,
        );
        return NextResponse.json(fallback, { status: 200 });
      } catch {
        // Fall through to structured error
      }
    }

    if (sawUpstreamFailure && !sawNotFound) {
      return errorResponse(
        'YOUTUBE_UNAVAILABLE',
        'YouTube is temporarily unavailable. Please try again.',
        502,
      );
    }

    return errorResponse(
      'PLAYLIST_PRIVATE_OR_NOT_FOUND',
      'This playlist is private, empty, or could not be found.',
      404,
    );
  }

  // Single Video: Keyless oEmbed
  if (parsed.videoId) {
    try {
      const result = await importSingleVideoWithOEmbed(
        parsed.videoId,
        parsed.canonicalUrl,
      );
      return NextResponse.json(result, { status: 200 });
    } catch (err) {
      if (err instanceof UpstreamError && (err.status === 404 || err.status === 401)) {
        return errorResponse(
          'PLAYLIST_PRIVATE_OR_NOT_FOUND',
          'This video is private or could not be found.',
          404,
        );
      }
      return errorResponse(
        'YOUTUBE_UNAVAILABLE',
        'YouTube is temporarily unavailable. Please try again.',
        502,
      );
    }
  }

  return errorResponse('INVALID_URL', 'Unsupported YouTube link.', 400);
}
