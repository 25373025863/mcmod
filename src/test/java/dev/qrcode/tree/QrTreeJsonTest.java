package dev.qrcode.tree;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class QrTreeJsonTest {
    @Test
    void readsBlueprintAndClampsHeight(@TempDir Path tempDir) throws Exception {
        Path file = tempDir.resolve("preview.qtree.json");
        Files.writeString(file, """
                {"url":"https://example.com","qrVersion":1,"height":999,"domeDepth":2,
                 "matrix":[[true,false],[false,true]]}
                """);

        QrTreeBlueprint blueprint = QrTreeJson.read(file);

        assertEquals("https://example.com", blueprint.url());
        assertEquals(2, blueprint.size());
        assertEquals(64, blueprint.height());
        assertEquals(2, blueprint.domeDepth());
    }

    @Test
    void rejectsNonSquareMatrices(@TempDir Path tempDir) throws IOException {
        Path file = tempDir.resolve("invalid.qtree.json");
        Files.writeString(file, """
                {"url":"https://example.com","matrix":[[true,false],[false]]}
                """);

        assertThrows(IOException.class, () -> QrTreeJson.read(file));
    }

    @Test
    void rejectsInvalidUrls(@TempDir Path tempDir) throws IOException {
        Path file = tempDir.resolve("invalid-url.qtree.json");
        Files.writeString(file, """
                {"url":"javascript:alert(1)","matrix":[[true]]}
                """);

        assertThrows(IOException.class, () -> QrTreeJson.read(file));
    }
}
