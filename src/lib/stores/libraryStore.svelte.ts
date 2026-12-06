// src/lib/stores/libraryStore.svelte.ts
import { audioEngine } from '../audio/audioEngine';
import { dbHelpers } from '../db/database';
import { importAudioAndLyricsFiles, type ImportProgress } from '../services/metadataImporter';
import type { Playlist, SortKey, Track } from '../types/music';

export interface PendingDeleteRequest {
  mode: 'single' | 'multiple' | 'all';
  trackIds: string[];
  titleText: string;
  detailText: string;
}

class LibraryStore {
  tracks = $state.raw<Track[]>([]);
  playlists = $state.raw<Playlist[]>([]);
  searchQuery = $state<string>('');
  sortKey = $state<SortKey>('dateAdded');
  isImporting = $state<boolean>(false);
  importProgress = $state<ImportProgress | null>(null);

  editingTrack = $state<Track | null>(null);
  lrcMakerTrack = $state<Track | null>(null);
  pendingDelete = $state<PendingDeleteRequest | null>(null);

  private coverUrlMap = new Map<string, string>();
  private deleteListeners: Array<(deletedIds: string[]) => void | Promise<void>> = [];

  likedTracks = $derived(this.tracks.filter((t) => t.isLiked));

  mostPlayedTracks = $derived.by(() =>
    this.tracks
      .filter((t) => (t.playCount ?? 0) > 0)
      .sort((a, b) => (b.playCount ?? 0) - (a.playCount ?? 0))
      .slice(0, 25)
  );

  recentlyPlayedTracks = $derived.by(() =>
    this.tracks
      .filter((t) => Boolean(t.lastPlayed))
      .sort((a, b) => (b.lastPlayed ?? 0) - (a.lastPlayed ?? 0))
      .slice(0, 25)
  );

  addedThisWeekTracks = $derived.by(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return this.tracks
      .filter((t) => t.dateAdded >= sevenDaysAgo)
      .sort((a, b) => b.dateAdded - a.dateAdded);
  });

  sortedTracks = $derived.by(() => {
    const copy = [...this.tracks];
    switch (this.sortKey) {
      case 'title':
        return copy.sort((a, b) => a.title.localeCompare(b.title, 'th'));
      case 'artist':
        return copy.sort((a, b) => a.artist.localeCompare(b.artist, 'th'));
      case 'duration':
        return copy.sort((a, b) => b.duration - a.duration);
      case 'playCount':
        return copy.sort((a, b) => (b.playCount ?? 0) - (a.playCount ?? 0));
      case 'dateAdded':
      default:
        return copy.sort((a, b) => b.dateAdded - a.dateAdded);
    }
  });

  filteredTracks = $derived.by(() => {
    const q = this.searchQuery.trim().toLowerCase();
    if (!q) return this.sortedTracks;
    return this.sortedTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q)
    );
  });

  artistsGroup = $derived.by(() => {
    const map = new Map<string, Track[]>();
    for (const t of this.tracks) {
      const list = map.get(t.artist) ?? [];
      list.push(t);
      map.set(t.artist, list);
    }
    return Array.from(map.entries()).map(([artist, items]) => ({
      name: artist,
      tracks: items
    }));
  });

  albumsGroup = $derived.by(() => {
    const map = new Map<string, Track[]>();
    for (const t of this.tracks) {
      const list = map.get(t.album) ?? [];
      list.push(t);
      map.set(t.album, list);
    }
    return Array.from(map.entries()).map(([album, items]) => ({
      name: album,
      artist: items[0]?.artist ?? '',
      tracks: items
    }));
  });

  onTracksDeleted(listener: (deletedIds: string[]) => void | Promise<void>): void {
    this.deleteListeners.push(listener);
  }

  async init(): Promise<void> {
    await this.refreshAll();
  }

  async refreshAll(): Promise<void> {
    const [loadedTracks, loadedPlaylists] = await Promise.all([
      dbHelpers.getAllTracks(),
      dbHelpers.getAllPlaylists()
    ]);

    const currentIds = new Set(loadedTracks.map((t) => t.id));
    for (const [id, url] of this.coverUrlMap.entries()) {
      if (!currentIds.has(id)) {
        URL.revokeObjectURL(url);
        this.coverUrlMap.delete(id);
      }
    }

    this.tracks = loadedTracks;
    this.playlists = loadedPlaylists;
  }

  getCoverUrl(track: Track | null | undefined): string | null {
    if (!track || !track.coverBlob) return null;
    const cached = this.coverUrlMap.get(track.id);
    if (cached) return cached;
    const created = URL.createObjectURL(track.coverBlob);
    this.coverUrlMap.set(track.id, created);
    return created;
  }

  getPlaylistTracks(playlistId: string): Track[] {
    const playlist = this.playlists.find((p) => p.id === playlistId);
    if (!playlist) return [];
    const trackMap = new Map(this.tracks.map((t) => [t.id, t]));
    return playlist.trackIds
      .map((id) => trackMap.get(id))
      .filter((t): t is Track => Boolean(t));
  }

  getShuffledPlaylistTracks(playlistId: string): Track[] {
    const list = [...this.getPlaylistTracks(playlistId)];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  async recordTrackPlay(trackId: string): Promise<void> {
    const updated = await dbHelpers.incrementPlayStats(trackId);
    if (!updated) return;
    this.tracks = this.tracks.map((t) =>
      t.id === trackId ? { ...t, playCount: updated.playCount, lastPlayed: updated.lastPlayed } : t
    );
  }

  openMetadataEditor(track: Track): void {
    this.editingTrack = track;
  }

  closeMetadataEditor(): void {
    this.editingTrack = null;
  }

  openLrcMaker(track: Track): void {
    this.lrcMakerTrack = track;
  }

  closeLrcMaker(): void {
    this.lrcMakerTrack = null;
  }

  async saveTrackMetadata(
    trackId: string,
    patch: {
      title: string;
      artist: string;
      album: string;
      lrcContent: string | null;
      coverBlob?: Blob | null;
    },
    isCurrentlyPlayingTrack = false
  ): Promise<void> {
    await dbHelpers.updateTrackMetadata(trackId, patch);

    if (patch.coverBlob !== undefined) {
      const oldUrl = this.coverUrlMap.get(trackId);
      if (oldUrl) {
        URL.revokeObjectURL(oldUrl);
        this.coverUrlMap.delete(trackId);
      }
    }

    await this.refreshAll();

    if (isCurrentlyPlayingTrack) {
      const refreshed = this.tracks.find((t) => t.id === trackId);
      if (refreshed) {
        audioEngine.updateMediaSessionMetadata(refreshed);
      }
    }
    this.editingTrack = null;
  }

  async importFiles(
    files: FileList | File[]
  ): Promise<{ imported: number; skipped: number; duplicatesSkipped: number; lyricsMatched: number }> {
    this.isImporting = true;
    this.importProgress = {
      processed: 0,
      total: files.length,
      imported: 0,
      skipped: 0,
      duplicatesSkipped: 0,
      currentFile: ''
    };
    try {
      const summary = await importAudioAndLyricsFiles(files, (prog) => {
        this.importProgress = prog;
      });
      await this.refreshAll();
      return summary;
    } finally {
      this.isImporting = false;
      this.importProgress = null;
    }
  }

  async toggleLike(trackId: string): Promise<void> {
    const nextState = await dbHelpers.toggleLike(trackId);
    this.tracks = this.tracks.map((t) => (t.id === trackId ? { ...t, isLiked: nextState } : t));
  }

  requestDeleteTrack(track: Track): void {
    this.pendingDelete = {
      mode: 'single',
      trackIds: [track.id],
      titleText: 'ลบเพลงออกจากคลังเพลง?',
      detailText: `"${track.title}" (${track.artist}) จะถูกลบออกจากแอปและเพลย์ลิสต์ทั้งหมด (ไม่กระทบไฟล์ต้นฉบับในเครื่อง)`
    };
  }

  requestDeleteMultiple(trackIds: string[]): void {
    if (trackIds.length === 0) return;
    this.pendingDelete = {
      mode: 'multiple',
      trackIds: [...trackIds],
      titleText: `ลบเพลงที่เลือก ${trackIds.length} เพลง?`,
      detailText: 'เพลงที่เลือกทั้งหมดจะถูกลบออกจากคลังเพลงและเพลย์ลิสต์ในแอป Localify'
    };
  }

  requestClearAllTracks(): void {
    if (this.tracks.length === 0) return;
    this.pendingDelete = {
      mode: 'all',
      trackIds: this.tracks.map((t) => t.id),
      titleText: `ล้างเพลงทั้งหมด (${this.tracks.length} เพลง)?`,
      detailText: 'เพลงทั้งหมดที่นำเข้าไว้จะถูกลบออกจากแอป Localify ทันที (ไม่กระทบไฟล์เพลงต้นฉบับในโฟลเดอร์เครื่อง)'
    };
  }

  cancelPendingDelete(): void {
    this.pendingDelete = null;
  }

  async confirmPendingDelete(): Promise<number> {
    const req = this.pendingDelete;
    if (!req) return 0;
    this.pendingDelete = null;

    if (req.mode === 'all') {
      await this.clearAllTracks();
      return req.trackIds.length;
    }

    await this.deleteTracks(req.trackIds);
    return req.trackIds.length;
  }

  async deleteTrack(trackId: string): Promise<void> {
    await this.deleteTracks([trackId]);
  }

  async deleteTracks(trackIds: string[]): Promise<void> {
    if (trackIds.length === 0) return;
    await dbHelpers.bulkDeleteTracks(trackIds);

    for (const id of trackIds) {
      const cachedUrl = this.coverUrlMap.get(id);
      if (cachedUrl) {
        URL.revokeObjectURL(cachedUrl);
        this.coverUrlMap.delete(id);
      }
    }

    await this.refreshAll();
    for (const listener of this.deleteListeners) {
      await listener(trackIds);
    }
  }

  async clearAllTracks(): Promise<void> {
    const allIds = this.tracks.map((t) => t.id);
    await dbHelpers.clearAllTracks();
    this.revokeAllCovers();
    await this.refreshAll();
    for (const listener of this.deleteListeners) {
      await listener(allIds);
    }
  }

  async createPlaylist(name: string): Promise<Playlist> {
    const created = await dbHelpers.createPlaylist(name);
    this.playlists = [created, ...this.playlists];
    return created;
  }

  async renamePlaylist(id: string, name: string): Promise<void> {
    await dbHelpers.renamePlaylist(id, name);
    await this.refreshAll();
  }

  async deletePlaylist(id: string): Promise<void> {
    await dbHelpers.deletePlaylist(id);
    this.playlists = this.playlists.filter((p) => p.id !== id);
  }

  async addTrackToPlaylist(playlistId: string, trackId: string): Promise<void> {
    await dbHelpers.addTrackToPlaylist(playlistId, trackId);
    await this.refreshAll();
  }

  async removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<void> {
    await dbHelpers.removeTrackFromPlaylist(playlistId, trackId);
    await this.refreshAll();
  }

  revokeAllCovers(): void {
    for (const url of this.coverUrlMap.values()) {
      URL.revokeObjectURL(url);
    }
    this.coverUrlMap.clear();
  }
}

export const libraryStore = new LibraryStore();