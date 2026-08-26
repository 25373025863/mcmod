package dev.qrcode.tree;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class UrlValidatorTest {
    @Test
    void acceptsHttpAndHttpsUrls() {
        assertTrue(UrlValidator.isHttpUrl("https://example.com/path?q=1"));
        assertTrue(UrlValidator.isHttpUrl("http://localhost:8080/test"));
    }

    @Test
    void rejectsNonWebAndMalformedValues() {
        assertFalse(UrlValidator.isHttpUrl("ftp://example.com/file"));
        assertFalse(UrlValidator.isHttpUrl("example.com"));
        assertFalse(UrlValidator.isHttpUrl("https://"));
        assertFalse(UrlValidator.isHttpUrl(""));
    }

    @Test
    void extractsUrlFromPastedShareText() {
        String pasted = "复制打开抖音 https://v.douyin.com/kOVMWpJhb1s/ e@O.kP 12/26";
        assertEquals("https://v.douyin.com/kOVMWpJhb1s/", UrlValidator.normalize(pasted));
        assertTrue(UrlValidator.isHttpUrl(pasted));
        assertEquals("https://www.example.com/path", UrlValidator.normalize("www.example.com/path"));
    }
}
