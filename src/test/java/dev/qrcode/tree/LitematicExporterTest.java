package dev.qrcode.tree;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.zip.GZIPInputStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class LitematicExporterTest {
    @Test
    void rejectsCoordinatesOutsideRegionBounds() {
        assertEquals(-1, LitematicExporter.index(-1, 0, 0, 4, 4, 4));
        assertEquals(-1, LitematicExporter.index(0, 4, 0, 4, 4, 4));
        assertEquals(-1, LitematicExporter.index(0, 0, 4, 4, 4, 4));
        assertEquals(0, LitematicExporter.index(0, 0, 0, 4, 4, 4));
    }

    @Test
    void writesReadableGzippedLitematic(@org.junit.jupiter.api.io.TempDir Path tempDir) throws IOException {
        boolean[][] matrix = new boolean[21][21];
        matrix[10][10] = true;
        QrTreeBlueprint blueprint = new QrTreeBlueprint("https://example.com", matrix, 1, 21, 5,
                "minecraft:black_carpet", "minecraft:white_carpet", "minecraft:spruce_log");

        Path output = LitematicExporter.export(blueprint, tempDir);

        assertTrue(Files.size(output) > 0);
        try (GZIPInputStream input = new GZIPInputStream(Files.newInputStream(output))) {
            String nbt = new String(input.readAllBytes(), StandardCharsets.ISO_8859_1);
            assertTrue(nbt.contains("QRTree"));
            assertTrue(nbt.contains("https://example.com"));
        }
    }
}
