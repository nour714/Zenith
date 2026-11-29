import { describe, expect, it } from 'vitest';
import {
  BACKUP_SCHEMA_VERSION,
  createBackupPayload,
  parseBackupJson,
  serializeBackup,
} from '@/lib/backup';

describe('Masar JSON backup utilities', () => {
  it('creates, serializes, and parses a valid round-trip backup', () => {
    const payload = createBackupPayload({
      exportedAt: '2026-11-27T18:00:00.000Z',
      playlists: [
        {
          id: 'PL123456',
          sourceUrl: 'https://www.youtube.com/playlist?list=PL123456',
          title: 'TypeScript Mastery',
          channelTitle: 'Masar',
          createdAt: 1700000000000,
          updatedAt: 1700000001000,
        },
      ],
      videos: [
        {
          id: 'PL123456:vid1',
          playlistId: 'PL123456',
          youtubeId: 'vid1',
          title: 'Generics Deep Dive',
          durationSec: 720,
          position: 0,
          completed: true,
          completedAt: 1700000002000,
        },
      ],
      notes: [
        {
          id: 'note-1',
          title: 'Generics Notes',
          content: '# Generics\n- `Record<K, V>`',
          playlistId: 'PL123456',
          videoId: 'PL123456:vid1',
          tags: ['ts', 'generics'],
          createdAt: 1700000000000,
          updatedAt: 1700000003000,
        },
      ],
      tasks: [
        {
          id: 'task-1',
          title: 'Finish Lesson 1 exercises',
          status: 'in_progress',
          priority: 'high',
          playlistId: 'PL123456',
          dueDate: '2026-12-01',
          createdAt: 1700000000000,
          updatedAt: 1700000004000,
        },
      ],
    });

    expect(payload.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    const json = serializeBackup(payload);
    const restored = parseBackupJson(json);
    expect(restored).toEqual(payload);
  });

  it('creates, serializes, and parses custom subjects with empty sourceUrl and youtubeId', () => {
    const payload = createBackupPayload({
      exportedAt: '2026-11-29T15:00:00.000Z',
      playlists: [
        {
          id: 'custom-1',
          kind: 'custom',
          unitLabel: 'Lecture',
          sourceUrl: '',
          title: 'Data Analysis',
          createdAt: 1700000000000,
          updatedAt: 1700000001000,
        },
      ],
      videos: [
        {
          id: 'custom-1:1',
          playlistId: 'custom-1',
          youtubeId: '',
          title: 'Lecture 1',
          position: 0,
          completed: false,
        },
      ],
      notes: [],
      tasks: [],
    });

    const json = serializeBackup(payload);
    const restored = parseBackupJson(json);
    expect(restored).toEqual(payload);
  });

  it('rejects malformed JSON and invalid backup schemas', () => {
    expect(() => parseBackupJson('{not valid json')).toThrow(
      'Invalid JSON syntax.',
    );

    expect(() =>
      parseBackupJson(
        JSON.stringify({
          schemaVersion: 99,
          exportedAt: '2026-11-27T18:00:00.000Z',
          data: { playlists: [], videos: [], notes: [], tasks: [] },
        }),
      ),
    ).toThrow('Backup schema validation failed.');

    expect(() =>
      parseBackupJson(
        JSON.stringify({
          schemaVersion: 1,
          exportedAt: '2026-11-27T18:00:00.000Z',
          data: {
            playlists: [],
            videos: [],
            notes: [],
            tasks: [
              {
                id: 't1',
                title: 'Bad status task',
                status: 'invalid_status',
                priority: 'high',
                createdAt: 1,
                updatedAt: 1,
              },
            ],
          },
        }),
      ),
    ).toThrow('Backup schema validation failed.');
  });
});
