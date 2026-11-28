import { NextResponse } from 'next/server';
import { z } from 'zod';
import { parseIsoDuration, parseYouTubeUrl } from '@/lib/youtube';

const MAX_PLAYLIST_ITEMS = 200;
const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';
const YOUTUBE_OEMBED_URL = 'https://www.youtube.com/oembed';

const ImportRequestSchema = z.object({
  url: z.string().trim().min(1).max(2048),
});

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

interface YouTubeThumbnailSet {
  maxres?: { url?: string };
  standard?: { url?: string };
  high?: { url?: string };
  medium?: { url?: string };
  default?: { url?: string };
}

interface YouTubePlaylistResponse {
  items?: Array<{
    snippet?: {
      title?: string;
      channelTitle?: string;
      thumbnails?: YouTubeThumbnailSet;
    };
  }>;
}

interface YouTubePlaylistItemsResponse {
  nextPageToken?: string;
  items?: Array<{
    snippet?: {
      title?: string;
      position?: number;
      resourceId?: { videoId?: string };
    };
    contentDetails?: {
      videoId?: string;
    };
  }>;
}

interface YouTubeVideosResponse {
  items?: Array<{
    id?: string;
    snippet?: {
      title?: string;
      channelTitle?: string;
      thumbnails?: YouTubeThumbnailSet;
    };
    contentDetails?: {
      duration?: string;
    };
  }>;
}

interface YouTubeOEmbedResponse {
  title?: string;
  author_name?: string;
  thumbnail_url?: string;
}

function pickBestThumbnail(thumbnails?: YouTubeThumbnailSet): string | undefined {
  if (!thumbnails) return undefined;
  return (
    thumbnails.high?.url ||
    thumbnails.medium?.url ||
    thumbnails.standard?.url ||
    thumbnails.maxres?.url ||
    thumbnails.default?.url
  );
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });

  if (!response.ok) {
    throw new Error(`Upstream HTTP ${response.status}`);
  }

  return (await response.json()) as T;
}

async function fetchDurationsByVideoIds(
  videoIds: string[],
  apiKey: string,
): Promise<Map<string, number>> {
  const durations = new Map<string, number>();

  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50);
    const params = new URLSearchParams({
      part: 'contentDetails',
      id: chunk.join(','),
      key: apiKey,
    });
    try {
      const data = await fetchJson<YouTubeVideosResponse>(
        `${YOUTUBE_API_BASE}/videos?${params.toString()}`,
      );
      for (const item of data.items ?? []) {
        const seconds = parseIsoDuration(item.contentDetails?.duration);
        if (item.id && seconds !== undefined) {
          durations.set(item.id, seconds);
        }
      }
    } catch {
      // Duration metadata is optional; keep playlist import resilient.
    }
  }

  return durations;
}

async function importPlaylistWithApi(
  playlistId: string,
  sourceUrl: string,
  apiKey: string,
): Promise<ImportYouTubeResponse> {
  const playlistParams = new URLSearchParams({
    part: 'snippet',
    id: playlistId,
    key: apiKey,
  });

  const playlistData = await fetchJson<YouTubePlaylistResponse>(
    `${YOUTUBE_API_BASE}/playlists?${playlistParams.toString()}`,
  );
  const playlistMeta = playlistData.items?.[0]?.snippet;
  if (!playlistMeta?.title) {
    throw new Error('Playlist not found');
  }

  const rawItems: Array<{ youtubeId: string; title: string; position: number }> = [];
  let pageToken: string | undefined;

  while (rawItems.length < MAX_PLAYLIST_ITEMS) {
    const itemsParams = new URLSearchParams({
      part: 'snippet,contentDetails',
      playlistId,
      maxResults: '50',
      key: apiKey,
    });
    if (pageToken) {
      itemsParams.set('pageToken', pageToken);
    }

    const page = await fetchJson<YouTubePlaylistItemsResponse>(
      `${YOUTUBE_API_BASE}/playlistItems?${itemsParams.toString()}`,
    );

    for (const item of page.items ?? []) {
      const videoId = item.contentDetails?.videoId ?? item.snippet?.resourceId?.videoId;
      const title = item.snippet?.title?.trim();

      if (
        !videoId ||
        !title ||
        title === 'Deleted video' ||
        title === 'Private video'
      ) {
        continue;
      }

      rawItems.push({
        youtubeId: videoId,
        title,
        position: rawItems.length,
      });

      if (rawItems.length >= MAX_PLAYLIST_ITEMS) {
        break;
      }
    }

    if (!page.nextPageToken || rawItems.length >= MAX_PLAYLIST_ITEMS) {
      break;
    }
    pageToken = page.nextPageToken;
  }

  const durations = await fetchDurationsByVideoIds(
    rawItems.map((item) => item.youtubeId),
    apiKey,
  );

  return {
    playlist: {
      id: playlistId,
      title: playlistMeta.title,
      channelTitle: playlistMeta.channelTitle,
      thumbnailUrl: pickBestThumbnail(playlistMeta.thumbnails),
      sourceUrl,
    },
    videos: rawItems.map((item) => ({
      ...item,
      durationSec: durations.get(item.youtubeId),
    })),
  };
}

async function importSingleVideoWithApi(
  videoId: string,
  sourceUrl: string,
  apiKey: string,
): Promise<ImportYouTubeResponse> {
  const params = new URLSearchParams({
    part: 'snippet,contentDetails',
    id: videoId,
    key: apiKey,
  });

  const data = await fetchJson<YouTubeVideosResponse>(
    `${YOUTUBE_API_BASE}/videos?${params.toString()}`,
  );
  const item = data.items?.[0];
  if (!item?.snippet?.title) {
    throw new Error('Video not found');
  }

  return {
    playlist: {
      id: `video:${videoId}`,
      title: item.snippet.title,
      channelTitle: item.snippet.channelTitle,
      thumbnailUrl: pickBestThumbnail(item.snippet.thumbnails),
      sourceUrl,
    },
    videos: [
      {
        youtubeId: videoId,
        title: item.snippet.title,
        position: 0,
        durationSec: parseIsoDuration(item.contentDetails?.duration),
      },
    ],
  };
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
    throw new Error('Video metadata unavailable');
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

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 },
    );
  }

  const validation = ImportRequestSchema.safeParse(body);
  if (!validation.success) {
    return NextResponse.json(
      { error: 'Please provide a valid YouTube URL.' },
      { status: 400 },
    );
  }

  const parsed = parseYouTubeUrl(validation.data.url);
  if (!parsed) {
    return NextResponse.json(
      { error: 'Unsupported or invalid YouTube playlist/video URL.' },
      { status: 400 },
    );
  }

  const apiKey = process.env.YOUTUBE_API_KEY?.trim();

  if (parsed.playlistId?.startsWith('RD')) {
    return NextResponse.json(
      {
        errorCode: 'MIX_NOT_SUPPORTED',
        error:
          'YouTube Mix playlists (RD...) are auto-generated and are not fixed playlists. Please use a regular playlist link (PL...) or a single video URL.',
      },
      { status: 400 },
    );
  }

  if (parsed.playlistId) {
    if (apiKey) {
      try {
        const result = await importPlaylistWithApi(
          parsed.playlistId,
          parsed.canonicalUrl,
          apiKey,
        );
        return NextResponse.json(result, { status: 200 });
      } catch {
        if (parsed.videoId) {
          try {
            const fallback = await importSingleVideoWithOEmbed(
              parsed.videoId,
              `https://www.youtube.com/watch?v=${encodeURIComponent(parsed.videoId)}`,
            );
            return NextResponse.json(fallback, { status: 200 });
          } catch {
            // Fall through to sanitized error below
          }
        }

        return NextResponse.json(
          { error: 'Unable to import this YouTube playlist right now.' },
          { status: 502 },
        );
      }
    }

    if (parsed.videoId) {
      try {
        const fallback = await importSingleVideoWithOEmbed(
          parsed.videoId,
          `https://www.youtube.com/watch?v=${encodeURIComponent(parsed.videoId)}`,
        );
        return NextResponse.json(fallback, { status: 200 });
      } catch {
        return NextResponse.json(
          { error: 'Unable to fetch video metadata from YouTube.' },
          { status: 502 },
        );
      }
    }

    return NextResponse.json(
      {
        error:
          'Full playlist import requires YOUTUBE_API_KEY on the server. Paste a single video URL to import via oEmbed.',
      },
      { status: 400 },
    );
  }

  if (parsed.videoId) {
    if (apiKey) {
      try {
        const result = await importSingleVideoWithApi(
          parsed.videoId,
          parsed.canonicalUrl,
          apiKey,
        );
        return NextResponse.json(result, { status: 200 });
      } catch {
        // Fallback cleanly to oEmbed if Data API key is restricted or quota-limited.
      }
    }

    try {
      const result = await importSingleVideoWithOEmbed(
        parsed.videoId,
        parsed.canonicalUrl,
      );
      return NextResponse.json(result, { status: 200 });
    } catch {
      return NextResponse.json(
        { error: 'Unable to fetch video metadata from YouTube.' },
        { status: 502 },
      );
    }
  }

  return NextResponse.json(
    { error: 'Unsupported YouTube URL.' },
    { status: 400 },
  );
}
