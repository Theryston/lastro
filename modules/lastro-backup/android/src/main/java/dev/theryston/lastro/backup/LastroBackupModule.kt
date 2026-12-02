package dev.theryston.lastro.backup

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import android.system.Os
import expo.modules.kotlin.activityresult.AppContextActivityResultContract
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.Serializable

private data class BackupDocument(val saveAs: String? = null) : Serializable

private class BackupDocumentContract : AppContextActivityResultContract<BackupDocument, Uri?> {
  override fun createIntent(context: Context, input: BackupDocument): Intent =
    Intent(if (input.saveAs == null) Intent.ACTION_OPEN_DOCUMENT else Intent.ACTION_CREATE_DOCUMENT).apply {
      addCategory(Intent.CATEGORY_OPENABLE)
      type = if (input.saveAs == null) "*/*" else "application/vnd.sqlite3"
      input.saveAs?.let { putExtra(Intent.EXTRA_TITLE, it) }
    }

  override fun parseResult(input: BackupDocument, resultCode: Int, intent: Intent?): Uri? =
    if (resultCode == Activity.RESULT_OK) intent?.data else null
}

class LastroBackupModule : Module() {
  private val context get() = requireNotNull(appContext.reactContext)
  private val preferences get() = context.getSharedPreferences("lastro-database", Context.MODE_PRIVATE)

  override fun definition() = ModuleDefinition {
    Name("LastroBackup")

    lateinit var picker: AppContextActivityResultLauncher<BackupDocument, Uri?>
    RegisterActivityContracts {
      picker = registerForActivityResult(BackupDocumentContract())
    }

    AsyncFunction("saveBackup") Coroutine { name: String, suggestedName: String ->
      val uri = picker.launch(BackupDocument(suggestedName)) ?: return@Coroutine false
      withContext(Dispatchers.IO) {
        val resolver = context.contentResolver
        try {
          checkNotNull(resolver.openOutputStream(uri, "wt")).use { output ->
            databaseFile(name).inputStream().use { it.copyTo(output) }
          }
          true
        } catch (error: Exception) {
          runCatching { DocumentsContract.deleteDocument(resolver, uri) }
          throw error
        }
      }
    }

    AsyncFunction("pickBackup") Coroutine { name: String ->
      val uri = picker.launch(BackupDocument()) ?: return@Coroutine null
      withContext(Dispatchers.IO) {
        val resolver = context.contentResolver
        val destination = databaseFile(name)
        try {
          checkNotNull(resolver.openInputStream(uri)).use { input ->
            destination.outputStream().use { output ->
              input.copyTo(output)
              output.fd.sync()
            }
          }
        } catch (error: Exception) {
          destination.delete()
          throw error
        }
        runCatching {
          resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) cursor.getString(0) else null
          }
        }.getOrNull() ?: "Selected backup"
      }
    }

    AsyncFunction("getDatabaseSelection") { baseName: String ->
      val activeSlot = preferences.getBoolean("$baseName.alternate", false)
      val pending = preferences.getBoolean("$baseName.pending", false)
      mapOf(
        "active" to databaseName(baseName, activeSlot),
        "pending" to if (pending) databaseName(baseName, !activeSlot) else null
      )
    }

    AsyncFunction("scheduleRestore") { baseName: String, stagedName: String ->
      check(!preferences.getBoolean("$baseName.pending", false))
      val activeSlot = preferences.getBoolean("$baseName.alternate", false)
      val replacement = databaseFile(databaseName(baseName, !activeSlot))
      val staged = databaseFile(stagedName)
      check(staged != replacement && staged != databaseFile(databaseName(baseName, activeSlot)))
      removeDatabase(replacement)
      // Both files are in the SQLite directory. Rename installs the complete candidate at once.
      Os.rename(staged.path, replacement.path)
      if (!preferences.edit().putBoolean("$baseName.pending", true).commit()) {
        preferences.edit().remove("$baseName.pending").commit()
        removeDatabase(replacement)
        error("Could not schedule the database restore.")
      }
    }

    AsyncFunction("finishRestore") { baseName: String, succeeded: Boolean ->
      if (!preferences.getBoolean("$baseName.pending", false)) return@AsyncFunction
      val oldSlot = preferences.getBoolean("$baseName.alternate", false)
      val activeSlot = if (succeeded) !oldSlot else oldSlot
      if (!preferences.edit()
          .putBoolean("$baseName.alternate", activeSlot)
          .remove("$baseName.pending")
          .commit()
      ) {
        preferences.edit()
          .putBoolean("$baseName.alternate", oldSlot)
          .putBoolean("$baseName.pending", true)
          .commit()
        error("Could not update the active database.")
      }
      removeDatabase(databaseFile(databaseName(baseName, !activeSlot)))
    }
  }

  private fun databaseName(baseName: String, alternate: Boolean) =
    if (alternate) "$baseName.restored" else baseName

  private fun databaseFile(name: String): File {
    require(name.matches(Regex("[A-Za-z0-9][A-Za-z0-9._-]*")))
    // Expo SQLite's default directory on Android.
    val directory = File(context.filesDir, "SQLite")
    check(directory.isDirectory || directory.mkdirs())
    return File(directory, name)
  }

  private fun removeDatabase(file: File) {
    for (suffix in listOf("-journal", "-wal", "-shm", "")) {
      File(file.path + suffix).delete()
    }
  }
}
