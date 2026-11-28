import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/youtube/import/route';
import {
  formatDuration,
  parseIsoDuration,
  parseYouTubeUrl,
} from '@/lib/youtube';

describe('youtube helpers', () => {
  it('parses playlist, watch, short, and youtu.be URLs', () => {
    expect(
      parseYouTubeUrl('https://www.youtube.com/playlist?list=PL1234567890'),
    ).toEqual({
      kind: 'playlist',
      playlistId: 'PL1234567890',
      videoId: undefined,
      canonicalUrl: 'https://www.youtube.com/playlist?list=PL1234567890',
    });

    expect(
      parseYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
    ).toEqual({
      kind: 'video',
      videoId: 'dQw4w9WgXcQ',
      canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    });

    expect(
      parseYouTubeUrl(
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1234567890',
      ),
    ).toEqual({
      kind: 'playlist',
      playlistId: 'PL1234567890',
      videoId: 'dQw4w9WgXcQ',
      canonicalUrl: 'https://www.youtube.com/playlist?list=PL1234567890',
    });

    expect(parseYouTubeUrl('https://youtu.be/abcDEF12345?t=12')).toEqual({
      kind: 'video',
      videoId: 'abcDEF12345',
      canonicalUrl: 'https://www.youtube.com/watch?v=abcDEF12345',
    });

    expect(
      parseYouTubeUrl('https://www.youtube.com/shorts/shortVid123'),
    ).toEqual({
      kind: 'video',
      videoId: 'shortVid123',
      canonicalUrl: 'https://www.youtube.com/watch?v=shortVid123',
    });
  });

  it('rejects non-YouTube or malformed URLs', () => {
    expect(parseYouTubeUrl('')).toBeNull();
    expect(parseYouTubeUrl('not a url')).toBeNull();
    expect(parseYouTubeUrl('https://vimeo.com/123456')).toBeNull();
    expect(parseYouTubeUrl('ftp://youtube.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  });

  it('converts ISO 8601 durations and formats timestamps', () => {
    expect(parseIsoDuration('PT1H2M3S')).toBe(3723);
    expect(parseIsoDuration('PT15M')).toBe(900);
    expect(parseIsoDuration('PT45S')).toBe(45);
    expect(parseIsoDuration('PT0S')).toBe(0);
    expect(parseIsoDuration('P1DT2H')).toBe(93600);
    expect(parseIsoDuration('invalid')).toBeUndefined();
    expect(parseIsoDuration(null)).toBeUndefined();

    expect(formatDuration(3723)).toBe('1:02:03');
    expect(formatDuration(65)).toBe('1:05');
    expect(formatDuration(undefined)).toBeNull();
  });
});

describe('POST /api/youtube/import', () => {
  const originalEnv = process.env.YOUTUBE_API_KEY;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    if (originalEnv === undefined) {
      delete process.env.YOUTUBE_API_KEY;
    } else {
      process.env.YOUTUBE_API_KEY = originalEnv;
    }
  });

  it('returns 400 on invalid URL or invalid JSON', async () => {
    const badJsonReq = new Request('http://localhost/api/youtube/import', {
      method: 'POST',
      body: '{invalid',
    });
    const badJsonRes = await POST(badJsonReq);
    expect(badJsonRes.status).toBe(400);

    const nonYoutubeReq = new Request('http://localhost/api/youtube/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com/video' }),
    });
    const nonYoutubeRes = await POST(nonYoutubeReq);
    expect(nonYoutubeRes.status).toBe(400);

    const mixReq = new Request('http://localhost/api/youtube/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ',
      }),
    });
    const mixRes = await POST(mixReq);
    expect(mixRes.status).toBe(400);
    const mixData = (await mixRes.json()) as { errorCode?: string };
    expect(mixData.errorCode).toBe('MIX_NOT_SUPPORTED');
  });

  it('imports a paginated playlist via YouTube Data API v3', async () => {
    process.env.YOUTUBE_API_KEY = 'secret-yt-key';

    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);

      if (url.includes('/youtube/v3/playlists?')) {
        return Response.json({
          items: [
            {
              snippet: {
                title: 'Next.js Full Course',
                channelTitle: 'Masar Academy',
                thumbnails: {
                  high: { url: 'https://i.ytimg.com/vi/v1/hqdefault.jpg' },
                },
              },
            },
          ],
        });
      }

      if (url.includes('/youtube/v3/playlistItems?') && !url.includes('pageToken=page2')) {
        return Response.json({
          nextPageToken: 'page2',
          items: [
            {
              snippet: { title: 'Lesson 1: Intro' },
              contentDetails: { videoId: 'vid000001' },
            },
            {
              snippet: { title: 'Deleted video' },
              contentDetails: { videoId: 'deleted01' },
            },
          ],
        });
      }

      if (url.includes('/youtube/v3/playlistItems?') && url.includes('pageToken=page2')) {
        return Response.json({
          items: [
            {
              snippet: { title: 'Lesson 2: Routing' },
              contentDetails: { videoId: 'vid000002' },
            },
          ],
        });
      }

      if (url.includes('/youtube/v3/videos?')) {
        return Response.json({
          items: [
            { id: 'vid000001', contentDetails: { duration: 'PT10M5S' } },
            { id: 'vid000002', contentDetails: { duration: 'PT25M' } },
          ],
        });
      }

      return new Response('Not found', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const request = new Request('http://localhost/api/youtube/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://www.youtube.com/playlist?list=PLcourse12345',
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);

    const data = (await response.json()) as {
      playlist: { id: string; title: string; channelTitle?: string };
      videos: Array<{ youtubeId: string; title: string; position: number; durationSec?: number }>;
    };

    expect(data.playlist.id).toBe('PLcourse12345');
    expect(data.playlist.title).toBe('Next.js Full Course');
    expect(data.playlist.channelTitle).toBe('Masar Academy');
    expect(data.videos).toEqual([
      {
        youtubeId: 'vid000001',
        title: 'Lesson 1: Intro',
        position: 0,
        durationSec: 605,
      },
      {
        youtubeId: 'vid000002',
        title: 'Lesson 2: Routing',
        position: 1,
        durationSec: 1500,
      },
    ]);
  });

  it('uses oEmbed fallback for single videos when YOUTUBE_API_KEY is unset', async () => {
    delete process.env.YOUTUBE_API_KEY;

    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith('https://www.youtube.com/oembed')) {
        return Response.json({
          title: 'Single Study Video',
          author_name: 'Tech Channel',
          thumbnail_url: 'https://i.ytimg.com/vi/abc123456/hqdefault.jpg',
        });
      }
      return new Response('Not found', { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const request = new Request('http://localhost/api/youtube/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://youtu.be/abc123456',
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);
    const data = await response.json();

    expect(data).toEqual({
      playlist: {
        id: 'video:abc123456',
        title: 'Single Study Video',
        channelTitle: 'Tech Channel',
        thumbnailUrl: 'https://i.ytimg.com/vi/abc123456/hqdefault.jpg',
        sourceUrl: 'https://www.youtube.com/watch?v=abc123456',
      },
      videos: [
        {
          youtubeId: 'abc123456',
          title: 'Single Study Video',
          position: 0,
        },
      ],
    });
  });

  it('sanitizes errors and falls back to oEmbed when API fails on a watch+list URL', async () => {
    process.env.YOUTUBE_API_KEY = 'sensitive-secret-key';

    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes('googleapis.com')) {
        return new Response('Forbidden: key sensitive-secret-key invalid', {
          status: 403,
        });
      }
      if (url.startsWith('https://www.youtube.com/oembed')) {
        return Response.json({
          title: 'Fallback Video Title',
          author_name: 'Fallback Author',
        });
      }
      return new Response('Error', { status: 500 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const request = new Request('http://localhost/api/youtube/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://www.youtube.com/watch?v=vid999999&list=PLfail12345',
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);
    const bodyText = JSON.stringify(await response.json());
    expect(bodyText).not.toContain('sensitive-secret-key');
    expect(bodyText).toContain('Fallback Video Title');
  });
});
