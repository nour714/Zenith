import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  extractYtInitialData,
  parsePlaylistContinuation,
  parsePlaylistFromInitialData,
  parsePlaylistFromRssXml,
  parseYouTubeUrl,
} from '@/lib/youtube';

const MAX_PLAYLIST_ITEMS = 200;
const REQUEST_TIMEOUT_MS = 10_000;
const YOUTUBE_OEMBED_URL = 'https://www.youtube.com/oembed';
const YOUTUBE_BROWSE_URL = 'https://www.youtube.com/youtubei/v1/browse';

const BROWSER_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Accept-Language': 'en-US,en;q=0.9',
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

async function fetchText(url: string, headers: Record<string, string>) {
  const response = await fetch(url, {
    method: 'GET',
    headers,
    cache: 'no-store',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new UpstreamError(response.status, `Upstream HTTP ${response.status}`);
  }

  return await response.text();
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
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

async function fetchContinuationPage(
  continuationToken: string,
  remainingSlots: number,
) {
  const response = await fetch(YOUTUBE_BROWSE_URL, {
    method: 'POST',
    headers: {
      ...BROWSER_HEADERS,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      context: {
        client: {
          clientName: 'WEB',
          clientVersion: '2.20250101.00.00',
          hl: 'en',
        },
      },
      continuation: continuationToken,
    }),
    cache: 'no-store',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    return null;
  }

  const json = (await response.json()) as unknown;
  return parsePlaylistContinuation(json, remainingSlots);
}

async function importPlaylistTier1(
  playlistId: string,
  sourceUrl: string,
): Promise<ImportYouTubeResponse | null> {
  const playlistUrl = `https://www.youtube.com/playlist?list=${encodeURIComponent(playlistId)}&hl=en`;
  const html = await fetchText(playlistUrl, {
    ...BROWSER_HEADERS,
    Accept: 'text/html,application/xhtml+xml',
  });

  const initialData = extractYtInitialData(html);
  if (!initialData) return null;

  const parsed = parsePlaylistFromInitialData(
    initialData,
    playlistId,
    MAX_PLAYLIST_ITEMS,
  );
  if (!parsed || parsed.videos.length === 0) return null;

  const videos: ImportedVideoDTO[] = [...parsed.videos];
  const seenIds = new Set(videos.map((v) => v.youtubeId));
  let token = parsed.continuationToken;
  let pagesFetched = 0;

  while (token && videos.length < MAX_PLAYLIST_ITEMS && pagesFetched < 3) {
    pagesFetched += 1;
    try {
      const nextPage = await fetchContinuationPage(
        token,
        MAX_PLAYLIST_ITEMS - videos.length,
      );
      if (!nextPage || nextPage.videos.length === 0) break;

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

async function importPlaylistTier2Rss(
  playlistId: string,
  sourceUrl: string,
): Promise<ImportYouTubeResponse | null> {
  const rssUrl = `https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`;
  const xml = await fetchText(rssUrl, {
    ...BROWSER_HEADERS,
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

  // Public Playlist: Tier 1 (ytInitialData + InnerTube) -> Tier 2 (Public RSS)
  if (parsed.playlistId) {
    let sawUpstreamFailure = false;
    let sawNotFound = false;

    try {
      const tier1 = await importPlaylistTier1(
        parsed.playlistId,
        parsed.canonicalUrl,
      );
      if (tier1) {
        return NextResponse.json(tier1, { status: 200 });
      }
    } catch (err) {
      if (err instanceof UpstreamError && err.status === 404) {
        sawNotFound = true;
      } else {
        sawUpstreamFailure = true;
      }
    }

    try {
      const tier2 = await importPlaylistTier2Rss(
        parsed.playlistId,
        parsed.canonicalUrl,
      );
      if (tier2) {
        return NextResponse.json(tier2, { status: 200 });
      }
    } catch (err) {
      if (err instanceof UpstreamError && err.status === 404) {
        sawNotFound = true;
      } else {
        sawUpstreamFailure = true;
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
