import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/youtube/import/route';
import {
  extractYtInitialData,
  formatDuration,
  parseIsoDuration,
  parsePlaylistFromInitialData,
  parsePlaylistFromInvidious,
  parsePlaylistFromPiped,
  parsePlaylistFromRssXml,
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

  it('extracts and parses ytInitialData with durations, deleted filtering, and continuation', () => {
    const sampleData = {
      header: {
        playlistHeaderRenderer: {
          title: { simpleText: 'Next.js Full Course' },
          ownerText: { runs: [{ text: 'Masar Academy' }] },
          playlistHeaderBanner: {
            heroPlaylistThumbnailRenderer: {
              thumbnail: {
                thumbnails: [
                  { url: 'https://i.ytimg.com/vi/vid000001/hqdefault.jpg' },
                ],
              },
            },
          },
        },
      },
      contents: {
        twoColumnBrowseResultsRenderer: {
          tabs: [
            {
              tabRenderer: {
                content: {
                  sectionListRenderer: {
                    contents: [
                      {
                        itemSectionRenderer: {
                          contents: [
                            {
                              playlistVideoListRenderer: {
                                contents: [
                                  {
                                    playlistVideoRenderer: {
                                      videoId: 'vid000001',
                                      title: { runs: [{ text: 'Lesson 1: Intro' }] },
                                      lengthSeconds: '605',
                                    },
                                  },
                                  {
                                    playlistVideoRenderer: {
                                      videoId: 'deleted01',
                                      title: { simpleText: 'Deleted video' },
                                    },
                                  },
                                  {
                                    continuationItemRenderer: {
                                      continuationEndpoint: {
                                        continuationCommand: {
                                          token: 'cont_token_page2',
                                        },
                                      },
                                    },
                                  },
                                ],
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                },
              },
            },
          ],
        },
      },
    };

    const html = `<html><script>var ytInitialData = ${JSON.stringify(sampleData)};</script></html>`;
    const extracted = extractYtInitialData(html);
    expect(extracted).not.toBeNull();

    const parsed = parsePlaylistFromInitialData(extracted, 'PLcourse12345');
    expect(parsed).toEqual({
      title: 'Next.js Full Course',
      channelTitle: 'Masar Academy',
      thumbnailUrl: 'https://i.ytimg.com/vi/vid000001/hqdefault.jpg',
      continuationToken: 'cont_token_page2',
      videos: [
        {
          youtubeId: 'vid000001',
          title: 'Lesson 1: Intro',
          position: 0,
          durationSec: 605,
        },
      ],
    });
  });

  it('parses public YouTube playlist RSS XML feed', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
        <title>TypeScript &amp; React</title>
        <author><name>Dev Studio</name></author>
        <entry>
          <yt:videoId>rssVid001</yt:videoId>
          <title>Part 1 &amp; Setup</title>
          <media:thumbnail url="https://i.ytimg.com/vi/rssVid001/hqdefault.jpg" />
        </entry>
        <entry>
          <yt:videoId>rssVid002</yt:videoId>
          <title>Part 2: Hooks</title>
        </entry>
      </feed>`;

    const parsed = parsePlaylistFromRssXml(xml, 'PLrss12345');
    expect(parsed).toEqual({
      title: 'TypeScript & React',
      channelTitle: 'Dev Studio',
      thumbnailUrl: 'https://i.ytimg.com/vi/rssVid001/hqdefault.jpg',
      videos: [
        { youtubeId: 'rssVid001', title: 'Part 1 & Setup', position: 0 },
        { youtubeId: 'rssVid002', title: 'Part 2: Hooks', position: 1 },
      ],
    });
  });

  it('parses Piped and Invidious playlist JSON payloads', () => {
    const piped = parsePlaylistFromPiped(
      {
        name: 'Piped Playlist',
        uploader: 'Piped Creator',
        thumbnailUrl: 'https://piped.img/thumb.jpg',
        nextpage: 'next_token_abc',
        relatedStreams: [
          { url: '/watch?v=pipedVid1', title: 'Piped Lesson 1', duration: 420 },
          { url: '/watch?v=deleted1', title: 'Deleted video', duration: 0 },
        ],
      },
      'PLpiped123',
    );

    expect(piped).toEqual({
      title: 'Piped Playlist',
      channelTitle: 'Piped Creator',
      thumbnailUrl: 'https://piped.img/thumb.jpg',
      continuationToken: 'next_token_abc',
      videos: [
        {
          youtubeId: 'pipedVid1',
          title: 'Piped Lesson 1',
          position: 0,
          durationSec: 420,
        },
      ],
    });

    const invidious = parsePlaylistFromInvidious(
      {
        title: 'Invidious Playlist',
        author: 'Inv Creator',
        playlistThumbnail: 'https://inv.img/thumb.jpg',
        videos: [
          { videoId: 'invVid001', title: 'Inv Lesson 1', lengthSeconds: 185 },
          { videoId: 'priv001', title: '[Private video]', lengthSeconds: 0 },
        ],
      },
      'PLinv123',
    );

    expect(invidious).toEqual({
      title: 'Invidious Playlist',
      channelTitle: 'Inv Creator',
      thumbnailUrl: 'https://inv.img/thumb.jpg',
      videos: [
        {
          youtubeId: 'invVid001',
          title: 'Inv Lesson 1',
          position: 0,
          durationSec: 185,
        },
      ],
    });
  });
});

describe('POST /api/youtube/import (100% keyless)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 400 INVALID_URL on invalid JSON or non-YouTube URL', async () => {
    const badJsonReq = new Request('http://localhost/api/youtube/import', {
      method: 'POST',
      body: '{invalid',
    });
    const badJsonRes = await POST(badJsonReq);
    expect(badJsonRes.status).toBe(400);
    expect(((await badJsonRes.json()) as { code?: string }).code).toBe(
      'INVALID_URL',
    );

    const nonYoutubeReq = new Request('http://localhost/api/youtube/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://example.com/video' }),
    });
    const nonYoutubeRes = await POST(nonYoutubeReq);
    expect(nonYoutubeRes.status).toBe(400);
    expect(((await nonYoutubeRes.json()) as { code?: string }).code).toBe(
      'INVALID_URL',
    );
  });

  it('handles RD Mix URLs: rejects playlist-only Mix and imports single video via oEmbed when v= is present', async () => {
    const mixOnlyReq = new Request('http://localhost/api/youtube/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://www.youtube.com/playlist?list=RDdQw4w9WgXcQ',
      }),
    });
    const mixOnlyRes = await POST(mixOnlyReq);
    expect(mixOnlyRes.status).toBe(400);
    expect(((await mixOnlyRes.json()) as { code?: string }).code).toBe(
      'YOUTUBE_MIX_UNSUPPORTED',
    );

    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith('https://www.youtube.com/oembed')) {
        return Response.json({
          title: 'Mix Video Single',
          author_name: 'Music Channel',
          thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
        });
      }
      return new Response('Not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    const mixWithVideoReq = new Request('http://localhost/api/youtube/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RDdQw4w9WgXcQ',
      }),
    });
    const mixWithVideoRes = await POST(mixWithVideoReq);
    expect(mixWithVideoRes.status).toBe(200);
    const mixVideoData = (await mixWithVideoRes.json()) as {
      playlist: { id: string; title: string };
      videos: Array<{ youtubeId: string }>;
    };
    expect(mixVideoData.playlist.id).toBe('video:dQw4w9WgXcQ');
    expect(mixVideoData.playlist.title).toBe('Mix Video Single');
    expect(mixVideoData.videos).toHaveLength(1);
  });

  it('imports a paginated playlist via Tier 1 Piped failover when first instance returns 500', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith('https://pipedapi.kavin.rocks')) {
        return new Response('Upstream error', { status: 500 });
      }
      if (url === 'https://api.piped.private.coffee/playlists/PLpiped82') {
        return Response.json({
          name: '82-Video Course',
          uploader: 'Masar Academy',
          nextpage: 'page_2_cursor',
          relatedStreams: [
            { url: '/watch?v=pipedV1', title: 'Lesson 1', duration: 300 },
          ],
        });
      }
      if (
        url ===
        'https://api.piped.private.coffee/nextpage/playlists/PLpiped82?nextpage=page_2_cursor'
      ) {
        return Response.json({
          nextpage: null,
          relatedStreams: [
            { url: '/watch?v=pipedV2', title: 'Lesson 2', duration: 600 },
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
        url: 'https://www.youtube.com/playlist?list=PLpiped82',
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);
    const data = (await response.json()) as {
      playlist: { id: string; title: string; channelTitle?: string };
      videos: Array<{ youtubeId: string; title: string; position: number; durationSec?: number }>;
      partial?: boolean;
    };

    expect(data.partial).toBeUndefined();
    expect(data.playlist.id).toBe('PLpiped82');
    expect(data.playlist.title).toBe('82-Video Course');
    expect(data.videos).toEqual([
      { youtubeId: 'pipedV1', title: 'Lesson 1', position: 0, durationSec: 300 },
      { youtubeId: 'pipedV2', title: 'Lesson 2', position: 1, durationSec: 600 },
    ]);
  });

  it('falls back to Tier 2 Direct InnerTube browse API with VL prefix when public instances fail', async () => {
    const browseFirstPage = {
      sidebar: {
        playlistSidebarRenderer: {
          items: [
            {
              playlistSidebarPrimaryInfoRenderer: {
                title: { runs: [{ text: 'Keyless Next.js Course' }] },
              },
            },
            {
              playlistSidebarSecondaryInfoRenderer: {
                videoOwner: {
                  videoOwnerRenderer: {
                    title: { runs: [{ text: 'Masar Academy' }] },
                  },
                },
              },
            },
          ],
        },
      },
      contents: {
        playlistVideoListRenderer: {
          contents: [
            {
              playlistVideoRenderer: {
                videoId: 'vid000001',
                title: { runs: [{ text: 'Lesson 1: Intro' }] },
                lengthSeconds: '605',
              },
            },
            {
              continuationItemRenderer: {
                continuationEndpoint: {
                  continuationCommand: { token: 'page2_token' },
                },
              },
            },
          ],
        },
      },
    };

    const fetchMock = vi.fn(
      async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        if (url === 'https://www.youtube.com/youtubei/v1/browse?prettyPrint=false') {
          const headers = init?.headers as Record<string, string> | undefined;
          expect(headers?.['X-YouTube-Client-Name']).toBe('1');
          expect(headers?.Origin).toBe('https://www.youtube.com');

          const body = JSON.parse(String(init?.body)) as {
            browseId?: string;
            continuation?: string;
          };

          if (body.browseId === 'VLPLcourse12345') {
            return Response.json(browseFirstPage);
          }

          if (body.continuation === 'page2_token') {
            return Response.json({
              onResponseReceivedActions: [
                {
                  appendContinuationItemsAction: {
                    continuationItems: [
                      {
                        playlistVideoRenderer: {
                          videoId: 'vid000002',
                          title: { simpleText: 'Lesson 2: Routing' },
                          lengthSeconds: '1500',
                        },
                      },
                    ],
                  },
                },
              ],
            });
          }
        }
        return new Response('Not found', { status: 404 });
      },
    );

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
      videos: Array<{
        youtubeId: string;
        title: string;
        position: number;
        durationSec?: number;
      }>;
    };

    expect(data.playlist.id).toBe('PLcourse12345');
    expect(data.playlist.title).toBe('Keyless Next.js Course');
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

  it('falls back to Tier 2 HTML with consent cookie when Tier 1 InnerTube fails', async () => {
    const htmlData = {
      header: {
        playlistHeaderRenderer: {
          title: { simpleText: 'HTML Consent Bypass Playlist' },
          ownerText: { runs: [{ text: 'HTML Channel' }] },
        },
      },
      contents: {
        playlistVideoListRenderer: {
          contents: [
            {
              playlistVideoRenderer: {
                videoId: 'htmlVid01',
                title: { simpleText: 'HTML Lesson 1' },
                lengthSeconds: '320',
              },
            },
          ],
        },
      },
    };

    const fetchMock = vi.fn(
      async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        if (url.startsWith('https://www.youtube.com/youtubei/v1/browse')) {
          return new Response('Forbidden', { status: 403 });
        }
        if (url.startsWith('https://www.youtube.com/playlist?')) {
          const headers = init?.headers as Record<string, string> | undefined;
          expect(headers?.Cookie).toBe('SOCS=CAI; CONSENT=YES+cb');
          return new Response(
            `<html><script>var ytInitialData = ${JSON.stringify(htmlData)};</script></html>`,
            { status: 200 },
          );
        }
        return new Response('Not found', { status: 404 });
      },
    );

    vi.stubGlobal('fetch', fetchMock);

    const request = new Request('http://localhost/api/youtube/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://www.youtube.com/playlist?list=PLhtml12345',
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);
    const data = (await response.json()) as {
      playlist: { id: string; title: string; channelTitle?: string };
      videos: Array<{ youtubeId: string; title: string; durationSec?: number }>;
    };

    expect(data.playlist.id).toBe('PLhtml12345');
    expect(data.playlist.title).toBe('HTML Consent Bypass Playlist');
    expect(data.videos).toEqual([
      {
        youtubeId: 'htmlVid01',
        title: 'HTML Lesson 1',
        position: 0,
        durationSec: 320,
      },
    ]);
  });

  it('falls back to Tier 4 public RSS feed with partial: true when Tiers 1-3 fail', async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.startsWith('https://www.youtube.com/feeds/videos.xml')) {
        return new Response(
          `<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015">
            <title>RSS Fallback Playlist</title>
            <author><name>RSS Channel</name></author>
            <entry>
              <yt:videoId>rssVid101</yt:videoId>
              <title>RSS Video 1</title>
            </entry>
          </feed>`,
          { status: 200 },
        );
      }
      if (url.startsWith('https://www.youtube.com/playlist?')) {
        return new Response('<html><body>Consent blocked</body></html>', {
          status: 200,
        });
      }
      return new Response('Error', { status: 500 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const request = new Request('http://localhost/api/youtube/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://www.youtube.com/playlist?list=PLfallback123',
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);
    const data = (await response.json()) as {
      playlist: { id: string; title: string; channelTitle?: string };
      videos: Array<{ youtubeId: string; title: string }>;
      partial?: boolean;
    };

    expect(data.partial).toBe(true);
    expect(data.playlist.id).toBe('PLfallback123');
    expect(data.playlist.title).toBe('RSS Fallback Playlist');
    expect(data.playlist.channelTitle).toBe('RSS Channel');
    expect(data.videos).toEqual([
      { youtubeId: 'rssVid101', title: 'RSS Video 1', position: 0 },
    ]);
  });

  it('imports single videos via keyless oEmbed', async () => {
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
    expect(await response.json()).toEqual({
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

  it('returns 404 PLAYLIST_PRIVATE_OR_NOT_FOUND when both Tier 1 and Tier 2 return 404', async () => {
    const fetchMock = vi.fn(async () => new Response('Not found', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);

    const request = new Request('http://localhost/api/youtube/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://www.youtube.com/playlist?list=PLprivate1234',
      }),
    });

    const response = await POST(request);
    expect(response.status).toBe(404);
    expect(((await response.json()) as { code?: string }).code).toBe(
      'PLAYLIST_PRIVATE_OR_NOT_FOUND',
    );
  });
});
