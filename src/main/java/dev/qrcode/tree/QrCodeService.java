package dev.qrcode.tree;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.WriterException;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;

import java.util.EnumMap;
import java.util.Map;

public final class QrCodeService {
    private QrCodeService() {
    }

    public static QrTreeBlueprint create(String url) throws WriterException {
        Map<EncodeHintType, Object> hints = new EnumMap<>(EncodeHintType.class);
        hints.put(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.H);
        hints.put(EncodeHintType.MARGIN, 4);
        hints.put(EncodeHintType.CHARACTER_SET, "UTF-8");

        BitMatrix bitMatrix = new QRCodeWriter().encode(url, BarcodeFormat.QR_CODE, 1, 1, hints);
        int size = bitMatrix.getWidth();
        boolean[][] matrix = new boolean[size][size];
        for (int y = 0; y < size; y++) {
            for (int x = 0; x < size; x++) {
                matrix[y][x] = bitMatrix.get(x, y);
            }
        }
        int version = Math.max(1, (size - 17) / 4);
        return new QrTreeBlueprint(url, matrix, version, size, Math.max(4, size / 4),
                "minecraft:pink_concrete",
                "minecraft:white_concrete",
                "minecraft:spruce_log",
                1);
    }
}
