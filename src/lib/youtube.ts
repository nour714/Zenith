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
