package com.localify.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.IBinder;
import android.os.SystemClock;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import android.util.Base64;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.media.session.MediaButtonReceiver;

public class MediaPlaybackService extends Service {
    public static final String ACTION_UPDATE = "com.localify.app.ACTION_UPDATE_MEDIA";
    public static final String ACTION_STOP = "com.localify.app.ACTION_STOP_MEDIA";
    private static final String CHANNEL_ID = "localify_media_playback";
    private static final int NOTIFICATION_ID = 7788;

    private MediaSessionCompat mediaSession;
    private Bitmap cachedCover;
    private String currentTrackId = "";

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();

        mediaSession = new MediaSessionCompat(this, "LocalifyMediaSession");
        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() {
                MainActivity.emitMediaAction("play", 0);
            }

            @Override
            public void onPause() {
                MainActivity.emitMediaAction("pause", 0);
            }

            @Override
            public void onSkipToNext() {
                MainActivity.emitMediaAction("next", 0);
            }

            @Override
            public void onSkipToPrevious() {
                MainActivity.emitMediaAction("previous", 0);
            }

            @Override
            public void onSeekTo(long pos) {
                MainActivity.emitMediaAction("seek", pos);
            }
        });
        mediaSession.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        MediaButtonReceiver.handleIntent(mediaSession, intent);

        if (intent != null) {
            String action = intent.getAction();
            if (ACTION_STOP.equals(action)) {
                stopForeground(true);
                stopSelf();
                return START_NOT_STICKY;
            }
            if (ACTION_UPDATE.equals(action)) {
                String trackId = intent.getStringExtra("trackId");
                String title = intent.getStringExtra("title");
                String artist = intent.getStringExtra("artist");
                String album = intent.getStringExtra("album");
                String coverBase64 = intent.getStringExtra("coverBase64");
                boolean isPlaying = intent.getBooleanExtra("isPlaying", false);
                long positionMs = intent.getLongExtra("positionMs", 0L);
                long durationMs = intent.getLongExtra("durationMs", 0L);
                float playbackRate = intent.getFloatExtra("playbackRate", 1.0f);

                updateMediaSessionAndNotification(
                        trackId, title, artist, album, coverBase64, isPlaying, positionMs, durationMs, playbackRate
                );
            }
        }
        return START_NOT_STICKY;
    }

    private void updateMediaSessionAndNotification(
            String trackId, String title, String artist, String album, String coverBase64,
            boolean isPlaying, long positionMs, long durationMs, float playbackRate
    ) {
        Bitmap art = resolveBitmap(trackId, coverBase64);

        MediaMetadataCompat.Builder metaBuilder = new MediaMetadataCompat.Builder()
                .putString(MediaMetadataCompat.METADATA_KEY_TITLE, title != null ? title : "Localify")
                .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, artist != null ? artist : "Unknown Artist")
                .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, album != null ? album : "Localify")
                .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, Math.max(durationMs, 0L));

        if (art != null) {
            metaBuilder.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, art);
        }
        mediaSession.setMetadata(metaBuilder.build());

        long actions = PlaybackStateCompat.ACTION_PLAY
                | PlaybackStateCompat.ACTION_PAUSE
                | PlaybackStateCompat.ACTION_PLAY_PAUSE
                | PlaybackStateCompat.ACTION_SKIP_TO_NEXT
                | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS
                | PlaybackStateCompat.ACTION_SEEK_TO;

        int state = isPlaying ? PlaybackStateCompat.STATE_PLAYING : PlaybackStateCompat.STATE_PAUSED;
        float speed = isPlaying ? Math.max(playbackRate, 0.25f) : 0.0f;

        PlaybackStateCompat playbackState = new PlaybackStateCompat.Builder()
                .setActions(actions)
                .setState(state, Math.max(positionMs, 0L), speed, SystemClock.elapsedRealtime())
                .build();
        mediaSession.setPlaybackState(playbackState);

        Intent openAppIntent = new Intent(this, MainActivity.class);
        openAppIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
                this, 0, openAppIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(this, MediaPlaybackService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent deleteIntent = PendingIntent.getService(
                this, 1, stopIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Action prevAction = new NotificationCompat.Action(
                android.R.drawable.ic_media_previous, "Previous",
                MediaButtonReceiver.buildMediaButtonPendingIntent(this, PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS)
        );
        NotificationCompat.Action playPauseAction = new NotificationCompat.Action(
                isPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                isPlaying ? "Pause" : "Play",
                MediaButtonReceiver.buildMediaButtonPendingIntent(this, PlaybackStateCompat.ACTION_PLAY_PAUSE)
        );
        NotificationCompat.Action nextAction = new NotificationCompat.Action(
                android.R.drawable.ic_media_next, "Next",
                MediaButtonReceiver.buildMediaButtonPendingIntent(this, PlaybackStateCompat.ACTION_SKIP_TO_NEXT)
        );

        Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle(title != null ? title : "Localify")
                .setContentText(artist != null ? artist : "Unknown Artist")
                .setSubText(album)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setLargeIcon(art)
                .setContentIntent(contentIntent)
                .setDeleteIntent(deleteIntent)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOnlyAlertOnce(true)
                .setOngoing(isPlaying)
                .addAction(prevAction)
                .addAction(playPauseAction)
                .addAction(nextAction)
                .setStyle(new androidx.media.app.NotificationCompat.MediaStyle()
                        .setMediaSession(mediaSession.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2))
                .build();

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private Bitmap resolveBitmap(String trackId, String coverBase64) {
        String safeTrackId = trackId != null ? trackId : "";
        String sourceBase64 = (coverBase64 != null && !coverBase64.isEmpty())
                ? coverBase64
                : (safeTrackId.equals(MainActivity.latestTrackId) ? MainActivity.latestCoverBase64 : "");

        if (safeTrackId.equals(currentTrackId) && (sourceBase64 == null || sourceBase64.isEmpty()) && cachedCover != null) {
            return cachedCover;
        }

        currentTrackId = safeTrackId;
        if (sourceBase64 != null && !sourceBase64.isEmpty()) {
            try {
                String pureBase64 = sourceBase64.contains(",")
                        ? sourceBase64.substring(sourceBase64.indexOf(",") + 1)
                        : sourceBase64;
                byte[] decoded = Base64.decode(pureBase64, Base64.DEFAULT);
                Bitmap bmp = BitmapFactory.decodeByteArray(decoded, 0, decoded.length);
                if (bmp != null) {
                    cachedCover = bmp;
                    return bmp;
                }
            } catch (Exception ignored) {}
        }

        cachedCover = getFallbackAppIconBitmap();
        return cachedCover;
    }

    private Bitmap getFallbackAppIconBitmap() {
        try {
            Drawable drawable = ContextCompat.getDrawable(this, R.mipmap.ic_launcher);
            if (drawable == null) return null;
            int w = drawable.getIntrinsicWidth() > 0 ? drawable.getIntrinsicWidth() : 256;
            int h = drawable.getIntrinsicHeight() > 0 ? drawable.getIntrinsicHeight() : 256;
            Bitmap bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
            Canvas canvas = new Canvas(bitmap);
            drawable.setBounds(0, 0, canvas.getWidth(), canvas.getHeight());
            drawable.draw(canvas);
            return bitmap;
        } catch (Exception e) {
            return null;
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Localify Music Playback",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("แสดงแถบควบคุมการเล่นเพลงบนหน้าจอล็อกและแถบแจ้งเตือน");
            channel.setShowBadge(false);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) manager.createNotificationChannel(channel);
        }
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopForeground(true);
        stopSelf();
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}