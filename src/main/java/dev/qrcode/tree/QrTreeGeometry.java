package dev.qrcode.tree;

/** Shared geometry rules for the in-world tree and the exported schematic. */
final class QrTreeGeometry {
    private QrTreeGeometry() {
    }

    static int groundRadius(int size) {
        return Math.max(4, size / 2 + 2);
    }

    static int canopyRise(QrTreeBlueprint blueprint) {
        return Math.max(3, Math.min(8, blueprint.height() / 2 + 1));
    }

    /**
     * Makes the QR surface a shallow, deterministic dome. The depth is kept
     * deliberately small because the QR decoder still needs a nearly planar
     * projection from the target camera position.
     */
    static int topOffset(int x, int z, int size, QrTreeBlueprint blueprint) {
        int depth = blueprint.domeDepth();
        if (depth <= 0) return 0;
        int half = size / 2;
        int dx = x - half;
        int dz = z - half;
        double radius = Math.sqrt((double) dx * dx + (double) dz * dz) / Math.max(1, half);
        double dome = (1.0 - Math.min(1.0, radius)) * depth;
        return clamp((int) Math.round(dome), 0, depth);
    }

    /** Cells outside the actual dark QR content are rendered as a thin, recessed rim. */
    static boolean isQuietZone(QrTreeBlueprint blueprint, int x, int z) {
        boolean[][] matrix = blueprint.matrix();
        int minX = matrix.length;
        int minZ = matrix.length;
        int maxX = -1;
        int maxZ = -1;
        for (int row = 0; row < matrix.length; row++) {
            for (int column = 0; column < matrix[row].length; column++) {
                if (!matrix[row][column]) continue;
                minX = Math.min(minX, column);
                maxX = Math.max(maxX, column);
                minZ = Math.min(minZ, row);
                maxZ = Math.max(maxZ, row);
            }
        }
        return maxX >= 0 && (x < minX || x > maxX || z < minZ || z > maxZ);
    }

    /** Dark modules carry most of the suspended blossom volume; light modules stay open. */
    static boolean shouldSupport(boolean dark, int x, int z, int size) {
        int half = size / 2;
        int dx = x - half;
        int dz = z - half;
        int centerRadius = Math.max(2, half / 3);
        boolean center = dx * dx + dz * dz <= centerRadius * centerRadius;
        int noise = QrTreeNoise.voxelNoise(x + 31, z - 17, size);
        return dark ? (center || noise % 3 != 0 || noise % 11 == 0)
                : (center && noise % 2 == 0) || noise % 9 == 0;
    }

    static int supportDepth(boolean dark, int x, int z, int size, QrTreeBlueprint blueprint) {
        if (!shouldSupport(dark, x, z, size)) return 0;
        int maxDepth = Math.max(2, Math.min(8, blueprint.height() / 2 + 1));
        int noise = QrTreeNoise.voxelNoise(x * 7 - 5, z * 11 + 13, size);
        return dark ? 1 + noise % maxDepth : 1 + noise % Math.max(1, maxDepth / 2);
    }

    static boolean placeSupportLayer(int x, int z, int size, int layer, int depth) {
        if (layer == 1 || layer == depth) return true;
        return QrTreeNoise.voxelNoise(x + layer * 29, z - layer * 31, size) % 4 != 0;
    }

    /** Drift supports toward the trunk to form hanging, branch-like ribs. */
    static int supportX(int x, int z, int size, int layer) {
        int half = size / 2;
        int direction = Integer.compare(half, x);
        return x + direction * Math.min(2, Math.max(0, (layer - 1) / 3));
    }

    static int supportZ(int x, int z, int size, int layer) {
        int half = size / 2;
        int direction = Integer.compare(half, z);
        return z + direction * Math.min(2, Math.max(0, (layer - 1) / 3));
    }

    static boolean isEdgeRib(int x, int z, int size) {
        int half = size / 2;
        int dx = x - half;
        int dz = z - half;
        int distance = dx * dx + dz * dz;
        int outer = Math.max(1, half - 2);
        return distance >= outer * outer && distance <= (half + 1) * (half + 1)
                && QrTreeNoise.voxelNoise(x * 13, z * 17, size) % 5 == 0;
    }

    static int blossomLayers(QrTreeBlueprint blueprint) {
        return Math.max(3, Math.min(5, blueprint.height() / 2));
    }

    static boolean isBlossomCell(int dx, int dz, int half, int layer, int size) {
        int radius = Math.max(2, half - (layer - 1) * 2);
        int innerRadius = Math.max(0, radius - 3);
        int distance = dx * dx + dz * dz;
        if (distance > radius * radius || distance < innerRadius * innerRadius) return false;
        int noise = QrTreeNoise.voxelNoise(dx * 19 + layer * 23, dz * 29 - layer * 17, size);
        return noise % 4 != 0 || distance >= (radius - 1) * (radius - 1);
    }

    static int clamp(int value, int min, int max) {
        return Math.max(min, Math.min(max, value));
    }
}
