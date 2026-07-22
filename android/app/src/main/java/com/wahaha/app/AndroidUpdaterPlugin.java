package com.wahaha.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(name = "AndroidUpdater")
public class AndroidUpdaterPlugin extends Plugin {
    private static final long PROGRESS_EMIT_INTERVAL_MS = 200L;

    @PluginMethod
    public void installApk(PluginCall call) {
        String apkUrl = call.getString("apkUrl");
        String fileName = call.getString("fileName", "wahaha-release.apk");

        if (apkUrl == null || apkUrl.isEmpty()) {
            call.reject("缺少 apkUrl");
            return;
        }

        bridge.execute(() -> {
            HttpURLConnection connection = null;
            InputStream inputStream = null;
            FileOutputStream outputStream = null;

            try {
                URL url = new URL(apkUrl);
                connection = (HttpURLConnection) url.openConnection();
                connection.setInstanceFollowRedirects(true);
                connection.setConnectTimeout(15000);
                connection.setReadTimeout(30000);
                connection.connect();

                int responseCode = connection.getResponseCode();
                if (responseCode < 200 || responseCode >= 300) {
                    call.reject("下载 APK 失败: " + responseCode);
                    return;
                }

                long totalBytes = connection.getContentLengthLong();
                File apkFile = new File(getContext().getCacheDir(), fileName);
                inputStream = connection.getInputStream();
                outputStream = new FileOutputStream(apkFile, false);

                byte[] buffer = new byte[8192];
                int length;
                long downloadedBytes = 0L;
                long lastEmitAt = 0L;
                int lastPercent = -1;

                notifyDownloadProgress(0L, totalBytes, 0, "downloading");

                while ((length = inputStream.read(buffer)) != -1) {
                    outputStream.write(buffer, 0, length);
                    downloadedBytes += length;

                    int percent = totalBytes > 0
                        ? (int) Math.min(100, (downloadedBytes * 100L) / totalBytes)
                        : -1;
                    long now = System.currentTimeMillis();
                    boolean shouldEmit = percent != lastPercent
                        || now - lastEmitAt >= PROGRESS_EMIT_INTERVAL_MS
                        || (totalBytes > 0 && downloadedBytes >= totalBytes);

                    if (shouldEmit) {
                        notifyDownloadProgress(downloadedBytes, totalBytes, percent, "downloading");
                        lastEmitAt = now;
                        lastPercent = percent;
                    }
                }

                outputStream.flush();
                notifyDownloadProgress(downloadedBytes, totalBytes > 0 ? totalBytes : downloadedBytes, 100, "installing");

                Uri apkUri = FileProvider.getUriForFile(
                    getContext(),
                    getContext().getPackageName() + ".fileprovider",
                    apkFile
                );

                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                try {
                    getContext().startActivity(intent);
                } catch (ActivityNotFoundException exception) {
                    call.reject("系统无法打开安装器", exception);
                    return;
                }

                JSObject result = new JSObject();
                result.put("fileName", fileName);
                result.put("downloadedBytes", downloadedBytes);
                result.put("totalBytes", totalBytes > 0 ? totalBytes : downloadedBytes);
                call.resolve(result);
            } catch (Exception exception) {
                call.reject("安装更新失败", exception);
            } finally {
                try {
                    if (inputStream != null) inputStream.close();
                } catch (Exception ignored) {
                }
                try {
                    if (outputStream != null) outputStream.close();
                } catch (Exception ignored) {
                }
                if (connection != null) {
                    connection.disconnect();
                }
            }
        });
    }

    private void notifyDownloadProgress(long downloadedBytes, long totalBytes, int percent, String stage) {
        JSObject progress = new JSObject();
        progress.put("downloadedBytes", downloadedBytes);
        progress.put("totalBytes", totalBytes);
        progress.put("percent", percent);
        progress.put("stage", stage);
        progress.put("indeterminate", totalBytes <= 0 && percent < 0);
        notifyListeners("downloadProgress", progress);
    }
}
