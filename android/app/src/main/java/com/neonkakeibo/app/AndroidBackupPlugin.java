package com.neonkakeibo.app;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "AndroidBackup")
public class AndroidBackupPlugin extends Plugin {

    @PluginMethod
    public void saveJson(PluginCall call) {
        String fileName = call.getString("fileName");
        String content = call.getString("content");
        if (fileName == null || fileName.trim().isEmpty() || content == null) {
            call.reject("Falta el nombre o el contenido del respaldo JSON.");
            return;
        }

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, fileName);
        startActivityForResult(call, intent, "handleCreateDocumentResult");
    }

    @ActivityCallback
    private void handleCreateDocumentResult(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }

        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (result.getResultCode() != Activity.RESULT_OK || uri == null) {
            JSObject cancelled = new JSObject();
            cancelled.put("cancelled", true);
            call.resolve(cancelled);
            return;
        }

        String content = call.getString("content");
        if (content == null) {
            call.reject("No se pudo recuperar el contenido del respaldo JSON.");
            return;
        }

        try (OutputStream output = getContext().getContentResolver().openOutputStream(uri, "w")) {
            if (output == null) {
                throw new IOException("Android no pudo abrir el archivo seleccionado.");
            }
            output.write(content.getBytes(StandardCharsets.UTF_8));
            output.flush();

            JSObject saved = new JSObject();
            saved.put("cancelled", false);
            call.resolve(saved);
        } catch (Exception error) {
            call.reject("No se pudo guardar el respaldo JSON en la ubicación elegida.", error);
        }
    }
}
