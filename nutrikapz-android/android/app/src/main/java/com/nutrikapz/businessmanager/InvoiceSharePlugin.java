package com.nutrikapz.businessmanager;

import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.UUID;

@CapacitorPlugin(name = "InvoiceShare")
public class InvoiceSharePlugin extends Plugin {
    @PluginMethod
    public void sharePdf(PluginCall call) {
        String data = call.getString("data", "");
        String name = call.getString("name", "Invoice.pdf");
        if (data.isEmpty() || data.length() > 32_000_000
                || !name.matches("[\\p{L}\\p{N}-]{1,120}\\.pdf")) {
            call.reject("Invalid PDF attachment");
            return;
        }

        try {
            byte[] bytes = Base64.decode(data, Base64.DEFAULT);
            File directory = new File(getContext().getCacheDir(), "invoice-share/" + UUID.randomUUID());
            if (!directory.mkdirs()) throw new IOException("Could not create attachment directory");
            File file = new File(directory, name);
            try (FileOutputStream output = new FileOutputStream(file)) {
                output.write(bytes);
            }
            Uri uri = FileProvider.getUriForFile(
                getContext(), getContext().getPackageName() + ".fileprovider", file
            );
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("application/pdf");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.setClipData(ClipData.newRawUri(name, uri));
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().runOnUiThread(() -> openShare(call, send));
        } catch (IOException | IllegalArgumentException error) {
            call.reject("Could not prepare the PDF attachment", error);
        }
    }

    private void openShare(PluginCall call, Intent send) {
        try {
            getActivity().startActivity(Intent.createChooser(send, "Share PDF"));
            call.resolve();
        } catch (ActivityNotFoundException error) {
            call.reject("No PDF sharing app is available", error);
        }
    }
}
