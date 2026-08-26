package dev.qrcode.tree;

import com.google.gson.JsonArray;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

final class QrTreeJson {
    private QrTreeJson() {
    }

    static QrTreeBlueprint read(Path file) throws IOException {
        JsonObject root = JsonParser.parseString(Files.readString(file)).getAsJsonObject();
        if (!root.has("url") || !root.get("url").isJsonPrimitive()) throw new IOException("Missing URL");
        String url = UrlValidator.normalize(root.get("url").getAsString());
        if (!UrlValidator.isHttpUrl(url)) throw new IOException("Invalid URL");
        JsonArray rows = root.getAsJsonArray("matrix");
        if (rows == null || rows.isEmpty() || rows.size() > 177) throw new IOException("Invalid matrix size");
        int size = rows.size();
        boolean[][] matrix = new boolean[size][size];
        for (int y = 0; y < size; y++) {
            if (!rows.get(y).isJsonArray()) throw new IOException("Matrix rows must be arrays");
            JsonArray row = rows.get(y).getAsJsonArray();
            if (row.size() != size) throw new IOException("Matrix must be square");
            for (int x = 0; x < size; x++) {
                if (!row.get(x).isJsonPrimitive() || !row.get(x).getAsJsonPrimitive().isBoolean()) {
                    throw new IOException("Matrix values must be booleans");
                }
                matrix[y][x] = row.get(x).getAsBoolean();
            }
        }
        int version = root.has("qrVersion") ? root.get("qrVersion").getAsInt() : Math.max(1, (size - 17) / 4);
        int height = root.has("height") ? root.get("height").getAsInt() : Math.max(4, size / 4);
        int domeDepth = root.has("domeDepth") ? root.get("domeDepth").getAsInt() : 1;
        return new QrTreeBlueprint(url, matrix, version, size, Math.max(1, Math.min(height, 64)),
                "qrcode-tree:qr_module", "qrcode-tree:qr_background", "qrcode-tree:qr_trunk", domeDepth);
    }
}
