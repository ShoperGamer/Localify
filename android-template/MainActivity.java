package com.localify.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

public class MainActivity extends BridgeActivity {
    private static final List<JSONObject> pendingSharedFiles = new ArrayList<>();
    private static MainActivity instance;

    public static volatile String latestTrackId = "";
    public static volatile String latestCoverBase64 = "";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        instance = this;
        registerPlugin(LocalifyMediaPlugin.class);
        super.onCreate(savedInstanceState);

        cleanupDir(new File(getCacheDir(), "export_temp"));
        if (pendingSharedFiles.isEmpty()) {
            cleanupDir(new File(getCacheDir(), "incoming_audio"));
        }

        requestRuntimePermissions();

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new ExternalAudioBridge(), "LocalifyAndroid");
        }
        handleIncomingIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent);
    }

    private void cleanupDir(File dir) {
        if (dir == null || !dir.exists()) return;
        File[] files = dir.listFiles();
        if (files != null) {
            for (File f : files) {
                if (f.isDirectory()) {
                    cleanupDir(f);
                }
                f.delete();
            }
        }
    }

    private void requestRuntimePermissions() {
        List<String> perms = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                perms.add(Manifest.permission.POST_NOTIFICATIONS);
            }
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_MEDIA_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                perms.add(Manifest.permission.READ_MEDIA_AUDIO);
            }
        } else {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                perms.add(Manifest.permission.READ_EXTERNAL_STORAGE);
            }
            if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P &&
                    ContextCompat.checkSelfPermission(this, Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                perms.add(Manifest.permission.WRITE_EXTERNAL_STORAGE);
            }
        }
        if (!perms.isEmpty()) {
            ActivityCompat.requestPermissions(this, perms.toArray(new String[0]), 1001);
        }
    }

    private void handleIncomingIntent(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        List<Uri> uris = new ArrayList<>();

        if (Intent.ACTION_VIEW.equals(action) && intent.getData() != null) {
            uris.add(intent.getData());
        } else if (Intent.ACTION_SEND.equals(action)) {
            Uri stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (stream != null) uris.add(stream);
        } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            ArrayList<Uri> streams = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
            if (streams != null) uris.addAll(streams);
        }

        if (uris.isEmpty()) return;

        synchronized (pendingSharedFiles) {
            for (Uri uri : uris) {
                try {
                    String name = resolveDisplayName(uri);
                    String mime = getContentResolver().getType(uri);
                    File cachedFile = copyUriToCache(uri, name);

                    JSONObject item = new JSONObject();
                    item.put("uri", cachedFile != null ? Uri.fromFile(cachedFile).toString() : uri.toString());
                    item.put("name", name);
                    item.put("mimeType", mime != null ? mime : "audio/mpeg");
                    pendingSharedFiles.add(item);
                } catch (Exception ignored) {}
            }
        }

        notifyWeb("window.dispatchEvent(new Event('localify:external-audio'));");
    }

    private File copyUriToCache(Uri uri, String displayName) {
        try {
            String safeName = displayName.replaceAll("[^a-zA-Z0-9._\\-\\u0E00-\\u0E7F]", "_");
            File outDir = new File(getCacheDir(), "incoming_audio");
            if (!outDir.exists()) {
                outDir.mkdirs();
            }
            File outFile = new File(outDir, System.currentTimeMillis() + "_" + safeName);

            try (InputStream in = getContentResolver().openInputStream(uri);
                 FileOutputStream out = new FileOutputStream(outFile)) {
                if (in == null) return null;
                byte[] buffer = new byte[8192];
                int bytesRead;
                while ((bytesRead = in.read(buffer)) != -1) {
                    out.write(buffer, 0, bytesRead);
                }
            }
            return outFile;
        } catch (Exception e) {
            return null;
        }
    }

    private String resolveDisplayName(Uri uri) {
        String name = null;
        if ("content".equals(uri.getScheme())) {
            ContentResolver resolver = getContentResolver();
            try (Cursor cursor = resolver.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) {
                    int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (idx >= 0) name = cursor.getString(idx);
                }
            } catch (Exception ignored) {}
        }
        if (name == null || name.trim().isEmpty()) {
            String last = uri.getLastPathSegment();
            name = (last != null && !last.isEmpty()) ? last : "Audio_Track.mp3";
        }
        return name;
    }

    public static void emitMediaAction(String action, long seekPositionMs) {
        String js = String.format(
                "window.dispatchEvent(new CustomEvent('localify:media-action', { detail: { action: '%s', positionMs: %d } }));",
                action, seekPositionMs
        );
        notifyWeb(js);
    }

    private static void notifyWeb(String js) {
        if (instance != null && instance.bridge != null && instance.bridge.getWebView() != null) {
            instance.runOnUiThread(() -> instance.bridge.getWebView().evaluateJavascript(js, null));
        }
    }

    public class ExternalAudioBridge {
        @JavascriptInterface
        public String consumePendingFiles() {
            JSONArray arr = new JSONArray();
            synchronized (pendingSharedFiles) {
                for (JSONObject obj : pendingSharedFiles) {
                    arr.put(obj);
                }
                pendingSharedFiles.clear();
            }
            return arr.toString();
        }

        @JavascriptInterface
        public void cleanupIncomingFiles() {
            cleanupDir(new File(getCacheDir(), "incoming_audio"));
        }

        @JavascriptInterface
        public String startExportFile() {
            try {
                File dir = new File(getCacheDir(), "export_temp");
                if (!dir.exists()) dir.mkdirs();
                String sessionId = UUID.randomUUID().toString();
                File tempFile = new File(dir, sessionId + ".tmp");
                if (tempFile.exists()) tempFile.delete();
                tempFile.createNewFile();
                return sessionId;
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public boolean appendExportChunk(String sessionId, String base64Chunk) {
            if (sessionId == null || sessionId.isEmpty() || base64Chunk == null) return false;
            try {
                File tempFile = new File(new File(getCacheDir(), "export_temp"), sessionId + ".tmp");
                byte[] bytes = Base64.decode(base64Chunk, Base64.DEFAULT);
                try (FileOutputStream fos = new FileOutputStream(tempFile, true)) {
                    fos.write(bytes);
                }
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String finishExportFile(String sessionId, String fileName, String mimeType) {
            if (sessionId == null || sessionId.isEmpty()) return "";
            File tempFile = new File(new File(getCacheDir(), "export_temp"), sessionId + ".tmp");
            if (!tempFile.exists()) return "";

            String safeName = (fileName != null && !fileName.trim().isEmpty())
                    ? fileName.replaceAll("[\\\\/:*?\"<>|]", "_")
                    : "Localify_Track.mp3";
            String safeMime = (mimeType != null && !mimeType.trim().isEmpty()) ? mimeType : "audio/mpeg";

            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, safeMime);
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Localify");
                    values.put(MediaStore.Downloads.IS_PENDING, 1);

                    ContentResolver resolver = getContentResolver();
                    Uri itemUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (itemUri == null) return "";

                    try (InputStream in = new FileInputStream(tempFile);
                         OutputStream out = resolver.openOutputStream(itemUri)) {
                        if (out == null) return "";
                        byte[] buf = new byte[8192];
                        int len;
                        while ((len = in.read(buf)) != -1) {
                            out.write(buf, 0, len);
                        }
                    }

                    values.clear();
                    values.put(MediaStore.Downloads.IS_PENDING, 0);
                    resolver.update(itemUri, values, null, null);
                } else {
                    File downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                    File targetDir = new File(downloadsDir, "Localify");
                    if (!targetDir.exists()) targetDir.mkdirs();

                    File outFile = new File(targetDir, safeName);
                    try (InputStream in = new FileInputStream(tempFile);
                         OutputStream out = new FileOutputStream(outFile)) {
                        byte[] buf = new byte[8192];
                        int len;
                        while ((len = in.read(buf)) != -1) {
                            out.write(buf, 0, len);
                        }
                    }
                    MediaScannerConnection.scanFile(
                            MainActivity.this,
                            new String[]{outFile.getAbsolutePath()},
                            new String[]{safeMime},
                            null
                    );
                }
                return "Download/Localify/" + safeName;
            } catch (Exception e) {
                return "";
            } finally {
                if (tempFile.exists()) tempFile.delete();
            }
        }
    }

    @CapacitorPlugin(name = "LocalifyMedia")
    public static class LocalifyMediaPlugin extends Plugin {
        @PluginMethod
        public void updatePlayback(PluginCall call) {
            String trackId = call.getString("trackId", "");
            String title = call.getString("title", "Localify");
            String artist = call.getString("artist", "Unknown Artist");
            String album = call.getString("album", "Localify");
            String coverBase64 = call.getString("coverBase64", "");
            boolean isPlaying = Boolean.TRUE.equals(call.getBoolean("isPlaying", false));
            long positionMs = call.getLong("positionMs", 0L);
            long durationMs = call.getLong("durationMs", 0L);
            float playbackRate = call.getFloat("playbackRate", 1.0f);

            MainActivity.latestTrackId = trackId != null ? trackId : "";
            if (coverBase64 != null && !coverBase64.isEmpty()) {
                MainActivity.latestCoverBase64 = coverBase64;
            }

            Intent serviceIntent = new Intent(getContext(), MediaPlaybackService.class);
            serviceIntent.setAction(MediaPlaybackService.ACTION_UPDATE);
            serviceIntent.putExtra("trackId", trackId);
            serviceIntent.putExtra("title", title);
            serviceIntent.putExtra("artist", artist);
            serviceIntent.putExtra("album", album);
            serviceIntent.putExtra("isPlaying", isPlaying);
            serviceIntent.putExtra("positionMs", positionMs);
            serviceIntent.putExtra("durationMs", durationMs);
            serviceIntent.putExtra("playbackRate", playbackRate);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(serviceIntent);
            } else {
                getContext().startService(serviceIntent);
            }
            call.resolve(new JSObject());
        }

        @PluginMethod
        public void stopPlayback(PluginCall call) {
            MainActivity.latestTrackId = "";
            MainActivity.latestCoverBase64 = "";
            Intent serviceIntent = new Intent(getContext(), MediaPlaybackService.class);
            getContext().stopService(serviceIntent);
            call.resolve(new JSObject());
        }
    }
}