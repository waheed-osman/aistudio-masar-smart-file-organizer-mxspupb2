package com.masar.organizer.core

import android.content.Context
import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.max
import kotlin.math.roundToInt

enum class VideoCompressionPreset(
    val targetHeight: Int,
    val videoBitrateBps: Int,
    val labelEn: String,
    val labelAr: String
) {
    BALANCED_720P(720, 1_800_000, "Balanced · 720p (1.8 Mbps)", "متوازن · 720p (1.8 ميجابت)"),
    COMPACT_480P(480, 850_000, "Compact · 480p (850 Kbps)", "مضغوط · 480p (850 كيلوبت)"),
    TINY_360P(360, 450_000, "Maximum Save · 360p (450 Kbps)", "أقصى توفير · 360p (450 كيلوبت)"),
    ORIGINAL_BITRATE(0, 1_400_000, "Same Resolution · Low Bitrate", "نفس الدقة · تقليل البت ريت")
}

enum class VideoQueueStatus {
    QUEUED,
    COMPRESSING,
    COMPLETED,
    FAILED,
    CANCELLED
}

data class VideoProbeInfo(
    val sizeBytes: Long,
    val durationMs: Long,
    val width: Int,
    val height: Int
)

data class VideoCompressionResult(
    val outputPath: String,
    val originalBytes: Long,
    val compressedBytes: Long,
    val savedPercent: Int,
    val durationMs: Long
)

data class VideoQueueItem(
    val id: String,
    val uri: Uri,
    val name: String,
    val folderName: String? = null,
    val originalBytes: Long = 0L,
    val durationMs: Long = 0L,
    val width: Int = 0,
    val height: Int = 0,
    val status: VideoQueueStatus = VideoQueueStatus.QUEUED,
    val progressPct: Int = 0,
    val result: VideoCompressionResult? = null,
    val errorMessage: String? = null
)

object VideoCompressor {

    fun probeVideoMetadata(context: Context, uri: Uri): VideoProbeInfo {
        var size = 0L
        if (uri.scheme == "file" && uri.path != null) {
            size = File(uri.path!!).length()
        } else {
            runCatching {
                context.contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { c ->
                    val idx = c.getColumnIndex(OpenableColumns.SIZE)
                    if (c.moveToFirst() && idx >= 0 && !c.isNull(idx)) {
                        size = c.getLong(idx)
                    }
                }
            }
            if (size <= 0L) {
                runCatching {
                    context.contentResolver.openAssetFileDescriptor(uri, "r")?.use { afd ->
                        if (afd.length > 0) size = afd.length
                    }
                }
            }
        }

        var duration = 0L
        var width = 0
        var height = 0
        val retriever = MediaMetadataRetriever()
        runCatching {
            retriever.setDataSource(context, uri)
            duration = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
            width = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: 0
            height = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: 0
        }
        runCatching { retriever.release() }
        return VideoProbeInfo(sizeBytes = size, durationMs = duration, width = width, height = height)
    }

    fun extractThumbnail(context: Context, uri: Uri, maxEdgePx: Int = 240): Bitmap? {
        val retriever = MediaMetadataRetriever()
        return try {
            retriever.setDataSource(context, uri)
            val raw = retriever.getFrameAtTime(1_000_000L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
                ?: retriever.getFrameAtTime(0L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
                ?: return null
            val longest = max(raw.width, raw.height)
            if (longest <= maxEdgePx) {
                raw
            } else {
                val scale = maxEdgePx.toFloat() / longest.toFloat()
                val targetW = max(1, (raw.width * scale).roundToInt())
                val targetH = max(1, (raw.height * scale).roundToInt())
                val scaled = Bitmap.createScaledBitmap(raw, targetW, targetH, true)
                if (scaled != raw) raw.recycle()
                scaled
            }
        } catch (_: Throwable) {
            null
        } finally {
            runCatching { retriever.release() }
        }
    }

    fun extractDisplayName(context: Context, uri: Uri): String {
        var displayName = uri.lastPathSegment?.substringAfterLast('/')?.ifBlank { null } ?: "video.mp4"
        runCatching {
            context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (c.moveToFirst() && idx >= 0) {
                    val found = c.getString(idx)
                    if (!found.isNullOrBlank()) displayName = found
                }
            }
        }
        return displayName
    }

    fun scanFolderTreeVideos(context: Context, treeUri: Uri): Pair<String, List<Pair<Uri, String>>> {
        val rootDocId = DocumentsContract.getTreeDocumentId(treeUri)
        var folderTitle = rootDocId.substringAfterLast(':').substringAfterLast('/').ifBlank { "Folder" }
        runCatching {
            val rootDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, rootDocId)
            context.contentResolver.query(
                rootDocUri,
                arrayOf(DocumentsContract.Document.COLUMN_DISPLAY_NAME),
                null,
                null,
                null
            )?.use { c ->
                if (c.moveToFirst() && !c.isNull(0)) {
                    val name = c.getString(0)
                    if (!name.isNullOrBlank()) folderTitle = name
                }
            }
        }

        val results = mutableListOf<Pair<Uri, String>>()
        val queue = ArrayDeque<String>()
        queue.add(rootDocId)

        val projection = arrayOf(
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE
        )

        while (queue.isNotEmpty()) {
            val currentDocId = queue.removeFirst()
            val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, currentDocId)
            runCatching {
                context.contentResolver.query(childrenUri, projection, null, null, null)?.use { cursor ->
                    val idIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID)
                    val nameIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME)
                    val mimeIdx = cursor.getColumnIndex(DocumentsContract.Document.COLUMN_MIME_TYPE)

                    while (cursor.moveToNext()) {
                        val docId = if (idIdx >= 0) cursor.getString(idIdx) else null
                        val name = if (nameIdx >= 0) cursor.getString(nameIdx) else null
                        val mime = if (mimeIdx >= 0) cursor.getString(mimeIdx) else null
                        if (docId.isNullOrBlank() || name.isNullOrBlank()) continue

                        if (mime == DocumentsContract.Document.MIME_TYPE_DIR) {
                            queue.add(docId)
                        } else {
                            val ext = name.substringAfterLast('.', "").let {
                                if (it.isNotEmpty()) ".$it" else ""
                            }
                            val isVideo = mime?.startsWith("video/") == true ||
                                Classifier.classifyExtension(ext) == FileCategory.VIDEOS
                            if (isVideo) {
                                val docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId)
                                results.add(docUri to name)
                            }
                        }
                    }
                }
            }
        }

        return folderTitle to results
    }

    fun scanFileFolderVideos(folder: File): List<File> {
        if (!folder.exists() || !folder.isDirectory) return emptyList()
        return folder.walkTopDown()
            .filter { file ->
                file.isFile && Classifier.classifyExtension(
                    file.extension.let { if (it.isNotEmpty()) ".$it" else "" }
                ) == FileCategory.VIDEOS
            }
            .toList()
    }

    fun formatDuration(durationMs: Long): String {
        if (durationMs <= 0L) return "--:--"
        val totalSeconds = durationMs / 1000L
        val hours = totalSeconds / 3600L
        val minutes = (totalSeconds % 3600L) / 60L
        val seconds = totalSeconds % 60L
        return if (hours > 0L) {
            String.format(Locale.US, "%d:%02d:%02d", hours, minutes, seconds)
        } else {
            String.format(Locale.US, "%02d:%02d", minutes, seconds)
        }
    }

    fun resolveOutputFile(context: Context, inputName: String, folderName: String? = null): File {
        val canWritePublic = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
            (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && Environment.isExternalStorageManager())
        val baseMovies = if (canWritePublic) {
            File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_MOVIES), "MasarCompressed")
        } else {
            File(context.getExternalFilesDir(Environment.DIRECTORY_MOVIES), "MasarCompressed")
        }
        val targetDir = if (!folderName.isNullOrBlank()) {
            val cleanFolder = folderName.replace(Regex("[^a-zA-Z0-9_\\-\\u0600-\\u06FF ]"), "_").trim()
            if (cleanFolder.isNotEmpty()) File(baseMovies, cleanFolder) else baseMovies
        } else {
            baseMovies
        }
        targetDir.mkdirs()

        val stem = inputName.substringBeforeLast('.').ifEmpty { "video" }
        val stamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(Date())
        var candidate = File(targetDir, "${stem}_compressed_$stamp.mp4")
        var counter = 1
        while (candidate.exists()) {
            candidate = File(targetDir, "${stem}_compressed_${stamp}_$counter.mp4")
            counter++
        }
        return candidate
    }

    private fun registerInMediaStore(context: Context, file: File) {
        runCatching {
            MediaScannerConnection.scanFile(
                context,
                arrayOf(file.absolutePath),
                arrayOf("video/mp4"),
                null
            )
        }
    }

    @OptIn(UnstableApi::class)
    fun compress(
        context: Context,
        inputUri: Uri,
        inputName: String,
        folderName: String?,
        preset: VideoCompressionPreset,
        keepOriginalAudio: Boolean,
        onProgress: (Int) -> Unit,
        onSuccess: (VideoCompressionResult) -> Unit,
        onError: (String) -> Unit
    ): () -> Unit {
        val mainHandler = Handler(Looper.getMainLooper())
        val outputFile = resolveOutputFile(context, inputName, folderName)
        val probe = probeVideoMetadata(context, inputUri)
        val origBytes = probe.sizeBytes
        val startedAt = System.currentTimeMillis()
        var cancelled = false
        var activeTransformer: Transformer? = null

        mainHandler.post {
            if (cancelled) return@post

            val videoSettings = VideoEncoderSettings.Builder()
                .setBitrate(preset.videoBitrateBps)
                .build()

            val encoderFactory = DefaultEncoderFactory.Builder(context)
                .setRequestedVideoEncoderSettings(videoSettings)
                .setEnableFallback(true)
                .build()

            val transformer = Transformer.Builder(context)
                .setEncoderFactory(encoderFactory)
                .addListener(object : Transformer.Listener {
                    override fun onCompleted(composition: Composition, exportResult: ExportResult) {
                        if (cancelled) return
                        registerInMediaStore(context, outputFile)
                        val compressedBytes = outputFile.length()
                        val saved = if (origBytes > 0L) {
                            (((origBytes - compressedBytes).toDouble() / origBytes.toDouble()) * 100.0)
                                .toInt()
                                .coerceIn(0, 99)
                        } else 0
                        onProgress(100)
                        onSuccess(
                            VideoCompressionResult(
                                outputPath = outputFile.absolutePath,
                                originalBytes = origBytes,
                                compressedBytes = compressedBytes,
                                savedPercent = saved,
                                durationMs = System.currentTimeMillis() - startedAt
                            )
                        )
                    }

                    override fun onError(
                        composition: Composition,
                        exportResult: ExportResult,
                        exportException: ExportException
                    ) {
                        if (cancelled) return
                        outputFile.delete()
                        onError(exportException.localizedMessage ?: "Video compression failed")
                    }
                })
                .build()

            activeTransformer = transformer

            val videoEffects = if (preset.targetHeight > 0) {
                listOf(Presentation.createForHeight(preset.targetHeight))
            } else {
                emptyList()
            }

            // Preserve original audio track unless user explicitly disables keepOriginalAudio
            val editedItemBuilder = EditedMediaItem.Builder(MediaItem.fromUri(inputUri))
                .setRemoveAudio(!keepOriginalAudio)
                .setEffects(Effects(emptyList(), videoEffects))

            val composition = Composition.Builder(
                EditedMediaItemSequence(editedItemBuilder.build())
            ).build()

            transformer.start(composition, outputFile.absolutePath)

            val holder = ProgressHolder()
            val pollRunnable = object : Runnable {
                override fun run() {
                    if (cancelled) return
                    val state = transformer.getProgress(holder)
                    if (state == Transformer.PROGRESS_STATE_AVAILABLE) {
                        onProgress(holder.progress.coerceIn(0, 99))
                    }
                    if (state != Transformer.PROGRESS_STATE_NOT_STARTED) {
                        mainHandler.postDelayed(this, 300)
                    }
                }
            }
            mainHandler.postDelayed(pollRunnable, 300)
        }

        return {
            cancelled = true
            mainHandler.post {
                runCatching { activeTransformer?.cancel() }
                outputFile.delete()
            }
        }
    }
}
