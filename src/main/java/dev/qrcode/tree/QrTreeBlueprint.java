package dev.qrcode.tree;

import java.util.Arrays;

public record QrTreeBlueprint(
        String url,
        boolean[][] matrix,
        int qrVersion,
        int moduleCount,
        int height,
        String moduleBlock,
        String backgroundBlock,
        String trunkBlock,
        int domeDepth
) {
    public QrTreeBlueprint(String url, boolean[][] matrix, int qrVersion, int moduleCount, int height,
                           String moduleBlock, String backgroundBlock, String trunkBlock) {
        this(url, matrix, qrVersion, moduleCount, height, moduleBlock, backgroundBlock, trunkBlock, 1);
    }

    public QrTreeBlueprint {
        if (url == null || moduleBlock == null || backgroundBlock == null || trunkBlock == null) {
            throw new IllegalArgumentException("Blueprint fields cannot be null");
        }
        matrix = copy(matrix);
        if (matrix.length == 0) throw new IllegalArgumentException("QR matrix cannot be empty");
        for (boolean[] row : matrix) {
            if (row == null || row.length != matrix.length) {
                throw new IllegalArgumentException("QR matrix must be square");
            }
        }
        moduleCount = matrix.length;
        height = Math.max(1, Math.min(height, 64));
        domeDepth = Math.max(0, Math.min(domeDepth, 3));
    }

    public int placedBlockCount() {
        return QrTreeLayout.build(this).placements().size();
    }

    public int size() {
        return matrix.length;
    }

    private static boolean[][] copy(boolean[][] source) {
        boolean[][] result = new boolean[source.length][];
        for (int i = 0; i < source.length; i++) {
            result[i] = Arrays.copyOf(source[i], source[i].length);
        }
        return result;
    }
}
