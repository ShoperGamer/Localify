import Dexie, { type Table } from 'dexie';
import type { Track, Playlist, PersistedPlayerState } from '../types/music';

export class MusicDatabase extends Dexie {
  tracks!: Table<Track, string>;
  playlists!: Table<Playlist, string>;
  playerState!: Table<PersistedPlayerState, string>;

  constructor() {
    super('LocalifyDB');

    this.version(1).stores({
      tracks: 'id, title, artist, album, isLiked, dateAdded, duration, fileName',
      playlists: 'id, name, createdAt, updatedAt',
      playerState: 'id'
    });

    this.version(2)
      .stores({
        tracks: 'id, title, artist, album, isLiked, dateAdded, duration, fileName, playCount, lastPlayed',
        playlists: 'id, name, createdAt, updatedAt',
        playerState: 'id'
      })
      .upgrade((tx) => {
        return tx
          .table('tracks')
          .toCollection()
          .modify((track: Track) => {
            if (track.playCount === undefined) track.playCount = 0;
            if (track.lastPlayed === undefined) track.lastPlayed = null;
          });
      });
  }
}

export const db = new MusicDatabase();

export const dbHelpers = {
  async getAllTracks(): Promise<Track[]> {
    return db.tracks.orderBy('dateAdded').reverse().toArray();
  },

  async bulkSaveTracks(tracks: Track[]): Promise<void> {
    await db.tracks.bulkPut(tracks);
  },

  async deleteTrack(trackId: string): Promise<void> {
    await this.bulkDeleteTracks([trackId]);
  },

  async bulkDeleteTracks(trackIds: string[]): Promise<void> {
    if (trackIds.length === 0) return;
    const removeSet = new Set(trackIds);

    await db.transaction('rw', db.tracks, db.playlists, async () => {
      await db.tracks.bulkDelete(trackIds);
      const allPlaylists = await db.playlists.toArray();
      for (const pl of allPlaylists) {
        if (pl.trackIds.some((id) => removeSet.has(id))) {
          await db.playlists.update(pl.id, {
            trackIds: pl.trackIds.filter((id) => !removeSet.has(id)),
            updatedAt: Date.now()
          });
        }
      }
    });
  },

  async clearAllTracks(): Promise<void> {
    await db.transaction('rw', db.tracks, db.playlists, async () => {
      await db.tracks.clear();
      const allPlaylists = await db.playlists.toArray();
      for (const pl of allPlaylists) {
        if (pl.trackIds.length > 0) {
          await db.playlists.update(pl.id, {
            trackIds: [],
            updatedAt: Date.now()
          });
        }
      }
    });
  },

  async toggleLike(trackId: string): Promise<boolean> {
    const track = await db.tracks.get(trackId);
    if (!track) return false;
    const nextLiked = !track.isLiked;
    await db.tracks.update(trackId, { isLiked: nextLiked });
    return nextLiked;
  },

  async incrementPlayStats(trackId: string): Promise<{ playCount: number; lastPlayed: number } | null> {
    const track = await db.tracks.get(trackId);
    if (!track) return null;
    const playCount = (track.playCount ?? 0) + 1;
    const lastPlayed = Date.now();
    await db.tracks.update(trackId, { playCount, lastPlayed });
    return { playCount, lastPlayed };
  },

  async updateTrackMetadata(
    trackId: string,
    patch: {
      title: string;
      artist: string;
      album: string;
      lrcContent: string | null;
      coverBlob?: Blob | null;
    }
  ): Promise<void> {
    const updateData: Partial<Track> = {
      title: patch.title.trim() || 'ไม่มีชื่อเพลง',
      artist: patch.artist.trim() || 'ไม่ทราบศิลปิน',
      album: patch.album.trim() || 'อัลบั้มไม่ระบุ',
      lrcContent: patch.lrcContent?.trim() ? patch.lrcContent : null
    };
    if (patch.coverBlob !== undefined) {
      updateData.coverBlob = patch.coverBlob;
    }
    await db.tracks.update(trackId, updateData);
  },

  async attachLyricsByBaseName(baseName: string, lrcContent: string): Promise<number> {
    const all = await db.tracks.toArray();
    let updated = 0;
    const normalizedTarget = baseName.toLowerCase().trim();
    for (const track of all) {
      const trackBase = track.fileName.replace(/\.[^/.]+$/, '').toLowerCase().trim();
      if (trackBase === normalizedTarget) {
        await db.tracks.update(track.id, { lrcContent });
        updated++;
      }
    }
    return updated;
  },

  async getAllPlaylists(): Promise<Playlist[]> {
    return db.playlists.orderBy('updatedAt').reverse().toArray();
  },

  async createPlaylist(name: string): Promise<Playlist> {
    const now = Date.now();
    const playlist: Playlist = {
      id: crypto.randomUUID(),
      name: name.trim() || 'เพลย์ลิสต์ใหม่',
      trackIds: [],
      createdAt: now,
      updatedAt: now
    };
    await db.playlists.add(playlist);
    return playlist;
  },

  async renamePlaylist(id: string, name: string): Promise<void> {
    await db.playlists.update(id, {
      name: name.trim() || 'เพลย์ลิสต์ไม่มีชื่อ',
      updatedAt: Date.now()
    });
  },

  async deletePlaylist(id: string): Promise<void> {
    await db.playlists.delete(id);
  },

  async addTrackToPlaylist(playlistId: string, trackId: string): Promise<void> {
    const pl = await db.playlists.get(playlistId);
    if (!pl) return;
    if (!pl.trackIds.includes(trackId)) {
      await db.playlists.update(playlistId, {
        trackIds: [...pl.trackIds, trackId],
        updatedAt: Date.now()
      });
    }
  },

  async removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<void> {
    const pl = await db.playlists.get(playlistId);
    if (!pl) return;
    await db.playlists.update(playlistId, {
      trackIds: pl.trackIds.filter((id) => id !== trackId),
      updatedAt: Date.now()
    });
  },

  async savePlayerState(state: PersistedPlayerState): Promise<void> {
    await db.playerState.put(state);
  },

  async loadPlayerState(): Promise<PersistedPlayerState | undefined> {
    return db.playerState.get('singleton');
  }
};
