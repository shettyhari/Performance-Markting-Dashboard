package com.example.data.remote

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.core.content.FileProvider
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import kotlin.coroutines.coroutineContext

/**
 * Downloads a self-hosted Qlarity APK update into app-private cache storage (no storage permissions)
 * and hands it off to Android's standard system package installer via FileProvider.
 */
object AppUpdateInstaller {

    private const val UPDATE_DIR = "updates"
    private const val UPDATE_FILE = "qlarity-update.apk"
    private const val TEMP_FILE = "qlarity-update.apk.part"
    private const val MAX_REDIRECTS = 5
    private const val CONNECT_TIMEOUT_MS = 15_000
    private const val READ_TIMEOUT_MS = 60_000
    private const val BUFFER_BYTES = 16 * 1024

    fun updateFile(context: Context): File =
        File(File(context.applicationContext.cacheDir, UPDATE_DIR), UPDATE_FILE)

    fun clearCachedApk(context: Context) {
        val dir = File(context.applicationContext.cacheDir, UPDATE_DIR)
        File(dir, UPDATE_FILE).delete()
        File(dir, TEMP_FILE).delete()
    }

    fun canInstallPackages(context: Context): Boolean =
        context.applicationContext.packageManager.canRequestPackageInstalls()

    fun openInstallPermissionSettings(context: Context): Boolean {
        val intent = Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:${context.applicationContext.packageName}")
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            context.startActivity(intent)
            true
        } catch (_: ActivityNotFoundException) {
            false
        }
    }

    fun launchInstaller(context: Context, apkFile: File): Result<Unit> = runCatching {
        if (!apkFile.exists() || apkFile.length() <= 0L) {
            throw IOException("Downloaded update file is missing.")
        }
        val authority = "${context.applicationContext.packageName}.fileprovider"
        val apkUri = FileProvider.getUriForFile(context.applicationContext, authority, apkFile)
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    suspend fun downloadApk(
        context: Context,
        downloadUrl: String,
        expectedSizeBytes: Long?,
        onProgress: (downloadedBytes: Long, totalBytes: Long?) -> Unit
    ): File = withContext(Dispatchers.IO) {
        val dir = File(context.applicationContext.cacheDir, UPDATE_DIR).apply { mkdirs() }
        val tempFile = File(dir, TEMP_FILE)
        val finalFile = File(dir, UPDATE_FILE)
        tempFile.delete()
        finalFile.delete()

        val conn = openWithRedirects(downloadUrl)
        try {
            val code = conn.responseCode
            if (code !in 200..299) {
                throw LiveApiException("Couldn't download update (HTTP $code).", code)
            }
            val contentType = conn.contentType.orEmpty().lowercase()
            if (contentType.contains("text/html")) {
                throw LiveApiException("The server returned a web page instead of an APK file.")
            }

            val headerLen = conn.contentLengthLong.takeIf { it > 0L }
            val totalBytes = headerLen ?: expectedSizeBytes?.takeIf { it > 0L }
            var downloaded = 0L
            var lastEmitMs = 0L

            conn.inputStream.use { input ->
                FileOutputStream(tempFile).use { output ->
                    val buf = ByteArray(BUFFER_BYTES)
                    while (true) {
                        coroutineContext.ensureActive()
                        val read = input.read(buf)
                        if (read == -1) break
                        output.write(buf, 0, read)
                        downloaded += read
                        val now = System.currentTimeMillis()
                        if (now - lastEmitMs >= 120L) {
                            lastEmitMs = now
                            onProgress(downloaded, totalBytes)
                        }
                    }
                    output.flush()
                }
            }
            onProgress(downloaded, totalBytes ?: downloaded)

            if (!isValidApkZip(tempFile)) {
                tempFile.delete()
                throw LiveApiException("Downloaded file isn't a valid Android APK package.")
            }
            if (!tempFile.renameTo(finalFile)) {
                tempFile.copyTo(finalFile, overwrite = true)
                tempFile.delete()
            }
            finalFile
        } catch (e: CancellationException) {
            tempFile.delete()
            throw e
        } catch (e: LiveApiException) {
            tempFile.delete()
            throw e
        } catch (e: IOException) {
            tempFile.delete()
            throw LiveApiException("Update download failed. Check your connection and try again.")
        } finally {
            conn.disconnect()
        }
    }

    private fun openWithRedirects(initialUrl: String): HttpURLConnection {
        var current = initialUrl.trim()
        repeat(MAX_REDIRECTS + 1) {
            val parsed = URL(current)
            val isLocalHttp = parsed.protocol.equals("http", ignoreCase = true) &&
                (parsed.host.equals("localhost", ignoreCase = true) || parsed.host == "127.0.0.1")
            if (!parsed.protocol.equals("https", ignoreCase = true) && !isLocalHttp) {
                throw LiveApiException("Update downloads must use a secure HTTPS link.")
            }
            val conn = (parsed.openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                requestMethod = "GET"
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = READ_TIMEOUT_MS
                useCaches = false
                setRequestProperty("accept", "application/vnd.android.package-archive,application/octet-stream,*/*")
            }
            val code = conn.responseCode
            if (code in listOf(301, 302, 303, 307, 308)) {
                val loc = conn.getHeaderField("Location").orEmpty().trim()
                conn.disconnect()
                if (loc.isBlank()) {
                    throw LiveApiException("The update server sent an empty redirect.")
                }
                // Handles relative redirects like /downloads/qlarity-android.apk
                current = URL(parsed, loc).toString()
            } else {
                return conn
            }
        }
        throw LiveApiException("Too many redirects while downloading the update.")
    }

    private fun isValidApkZip(file: File): Boolean {
        if (!file.exists() || file.length() < 4L) return false
        val header = ByteArray(4)
        file.inputStream().use { if (it.read(header) != 4) return false }
        // APK files are ZIP archives starting with PK\x03\x04
        return header[0] == 0x50.toByte() &&
            header[1] == 0x4B.toByte() &&
            header[2] == 0x03.toByte() &&
            header[3] == 0x04.toByte()
    }
}
