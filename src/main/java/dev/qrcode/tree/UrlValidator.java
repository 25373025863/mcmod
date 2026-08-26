package dev.qrcode.tree;

import java.net.URI;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

final class UrlValidator {
    private static final Pattern URL_IN_TEXT = Pattern.compile("(?i)https?://[^\\s<>\\\"']+");

    private UrlValidator() {
    }

    /** Extracts a URL from pasted share text while keeping the encoded value unchanged. */
    static String normalize(String value) {
        if (value == null) return "";
        String trimmed = value.trim();
        Matcher matcher = URL_IN_TEXT.matcher(trimmed);
        String candidate = matcher.find() ? matcher.group() : trimmed;
        while (!candidate.isEmpty() && ",.;!?，。！？；：)]}".indexOf(candidate.charAt(candidate.length() - 1)) >= 0) {
            candidate = candidate.substring(0, candidate.length() - 1);
        }
        if (candidate.regionMatches(true, 0, "www.", 0, 4)) {
            candidate = "https://" + candidate;
        }
        return candidate;
    }

    static boolean isHttpUrl(String value) {
        String normalized = normalize(value);
        if (normalized.length() > 2048 || normalized.isBlank() || normalized.chars().anyMatch(Character::isWhitespace)) {
            return false;
        }
        try {
            URI uri = URI.create(normalized);
            return ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()))
                    && uri.getRawAuthority() != null
                    && !uri.getRawAuthority().isBlank();
        } catch (IllegalArgumentException exception) {
            return false;
        }
    }
}
