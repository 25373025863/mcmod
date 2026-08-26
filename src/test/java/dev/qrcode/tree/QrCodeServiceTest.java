package dev.qrcode.tree;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class QrCodeServiceTest {
    @Test
    void growsMatrixForLongerUrls() throws Exception {
        QrTreeBlueprint shortUrl = QrCodeService.create("https://a.example");
        QrTreeBlueprint longUrl = QrCodeService.create("https://example.com/" + "x".repeat(180));

        assertTrue(shortUrl.size() >= 21);
        assertTrue(longUrl.size() >= shortUrl.size());
        assertEquals(longUrl.size(), longUrl.matrix().length);
        assertEquals(longUrl.size(), longUrl.matrix()[0].length);
        assertTrue(longUrl.matrix()[0].length % 4 == 1);
    }
}
