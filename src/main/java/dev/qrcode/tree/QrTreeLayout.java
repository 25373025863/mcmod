package dev.qrcode.tree;

import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

/** Shared layout for the QR tree, world placement, and exports. */
public final class QrTreeLayout {
    private record MatrixCell(int x, int z) {
    }

    public enum Part {
        GROUND_DARK,
        GROUND_LIGHT,
        GENERATOR,
        TRUNK,
        BLOSSOM,
        QR_BACKGROUND,
        QR_QUIET,
        QR_DARK,
        QR_LIGHT
    }

    public record Placement(ProjectionMath.Voxel voxel, Part part) {
    }

    public record Bounds(int minX, int minY, int minZ, int maxX, int maxY, int maxZ) {
        public int width() {
            return maxX - minX + 1;
        }

        public int height() {
            return maxY - minY + 1;
        }

        public int depth() {
            return maxZ - minZ + 1;
        }
    }

    public record Layout(List<Placement> placements, Bounds bounds) {
        public Layout {
            placements = List.copyOf(placements);
        }
    }

    public record ProjectionCell(int row, int column, boolean dark, boolean quiet,
                                 ProjectionMath.Vec3 world, ProjectionMath.Voxel voxel) {
    }

    public record ProjectionLayout(List<ProjectionCell> cells, Set<ProjectionMath.Voxel> collisions) {
        public ProjectionLayout {
            cells = List.copyOf(cells);
            collisions = Collections.unmodifiableSet(new LinkedHashSet<>(collisions));
        }

        public int size() {
            return (int) Math.round(Math.sqrt(cells.size()));
        }

        public boolean hasCollisions() {
            return !collisions.isEmpty();
        }

        public long darkCount() {
            return cells.stream().filter(ProjectionCell::dark).count();
        }
    }

    private QrTreeLayout() {
    }

    /** Project only the QR modules onto a camera-facing plane. */
    public static ProjectionLayout project(QrTreeBlueprint blueprint, CameraProfile camera) {
        Objects.requireNonNull(blueprint, "blueprint");
        Objects.requireNonNull(camera, "camera");
        boolean[][] matrix = blueprint.matrix();
        int size = matrix.length;
        DarkBounds darkBounds = darkBounds(matrix);
        List<ProjectionCell> cells = new ArrayList<>(size * size);
        Map<ProjectionMath.Voxel, ProjectionCell> occupied = new HashMap<>();
        Set<ProjectionMath.Voxel> collisions = new LinkedHashSet<>();
        for (int row = 0; row < size; row++) {
            if (matrix[row].length != size) throw new IllegalArgumentException("QR matrix must be square");
            for (int column = 0; column < size; column++) {
                ProjectionMath.Vec3 world = ProjectionMath.qrModuleCenter(camera, size, row, column);
                ProjectionMath.Voxel voxel = ProjectionMath.nearestVoxel(world);
                ProjectionCell cell = new ProjectionCell(row, column, matrix[row][column],
                        darkBounds.isOutside(column, row), world, voxel);
                cells.add(cell);
                if (occupied.putIfAbsent(voxel, cell) != null) collisions.add(voxel);
            }
        }
        return new ProjectionLayout(cells, collisions);
    }

    /** Build a volumetric tree with the QR matrix encoded by its ground base. */
    public static Layout build(QrTreeBlueprint blueprint) {
        Map<ProjectionMath.Voxel, Part> cells = new LinkedHashMap<>();
        boolean[][] matrix = blueprint.matrix();
        int size = blueprint.size();

        MatrixCell center = centerCell(size);
        int minX = -center.x();
        int maxX = size - 1 - center.x();
        int minZ = -center.z();
        int maxZ = size - 1 - center.z();
        addGround(cells, matrix, center);

        put(cells, 0, 0, 0, Part.GENERATOR);
        int trunkHeight = Math.max(4, Math.min(10, blueprint.height() / 2 + 2));
        for (int y = 1; y < trunkHeight; y++) put(cells, 0, y, 0, Part.TRUNK);

        Map<MatrixCell, Integer> heights = canopyHeights(blueprint, center, trunkHeight);
        addBranchSkeleton(cells, blueprint, center, heights, trunkHeight);
        addCanopyVolume(cells, blueprint, center, heights, trunkHeight);

        List<Placement> placements = new ArrayList<>(cells.size());
        for (Map.Entry<ProjectionMath.Voxel, Part> entry : cells.entrySet()) {
            placements.add(new Placement(entry.getKey(), entry.getValue()));
        }
        return new Layout(placements, bounds(cells.keySet()));
    }

    private static void addGround(Map<ProjectionMath.Voxel, Part> cells, boolean[][] matrix, MatrixCell center) {
        int minX = -center.x();
        int maxX = matrix.length - 1 - center.x();
        int minZ = -center.z();
        int maxZ = matrix.length - 1 - center.z();
        for (int z = minZ; z <= maxZ; z++) {
            for (int x = minX; x <= maxX; x++) {
                int matrixX = x + center.x();
                int matrixZ = z + center.z();
                put(cells, x, -1, z, matrix[matrixZ][matrixX] ? Part.GROUND_DARK : Part.GROUND_LIGHT);
            }
        }
        int outerMinX = minX - 2;
        int outerMaxX = maxX + 2;
        int outerMinZ = minZ - 2;
        int outerMaxZ = maxZ + 2;
        int innerMinX = minX - 1;
        int innerMaxX = maxX + 1;
        int innerMinZ = minZ - 1;
        int innerMaxZ = maxZ + 1;
        for (int z = outerMinZ; z <= outerMaxZ; z++) {
            for (int x = outerMinX; x <= outerMaxX; x++) {
                boolean outer = x == outerMinX || x == outerMaxX || z == outerMinZ || z == outerMaxZ;
                boolean inner = x == innerMinX || x == innerMaxX || z == innerMinZ || z == innerMaxZ;
                if (outer) put(cells, x, -1, z, Part.GROUND_DARK);
                else if (inner) put(cells, x, -1, z, Part.GROUND_LIGHT);
            }
        }
    }

    private static void addCanopyVolume(Map<ProjectionMath.Voxel, Part> cells, QrTreeBlueprint blueprint,
                                        MatrixCell center, Map<MatrixCell, Integer> heights, int trunkHeight) {
        boolean[][] matrix = blueprint.matrix();
        int size = matrix.length;
        for (Map.Entry<MatrixCell, Integer> entry : heights.entrySet()) {
            MatrixCell cell = entry.getKey();
            int markerTop = entry.getValue();
            int worldX = cell.x() - center.x();
            int worldZ = cell.z() - center.z();
            double radial = normalizedRadius(cell, center, size);
            int crownRise = crownRise(blueprint);
            int roundedTop = trunkHeight + 1 + (int) Math.round((1.0 - radial) * (crownRise + 1));
            int volumeTop = Math.min(markerTop - 1, roundedTop);
            if (volumeTop < trunkHeight) continue;

            // The lower layers are wide and dense; the upper layers taper into
            // small blossom clusters.  The QR ground plane remains separate.
            for (int y = trunkHeight; y <= volumeTop; y++) {
                double vertical = (y - trunkHeight) / (double) Math.max(1, crownRise + 1);
                double allowedRadius = 1.45 - Math.min(0.45, vertical * 0.45);
                if (radial > allowedRadius) continue;
                int noise = volumeNoise(cell.x(), y, cell.z(), size);
                int density = (int) Math.round(86.0 - radial * 28.0 - vertical * 22.0);
                if (noise % 100 >= density && y != trunkHeight && y != volumeTop) continue;
                putIfEmpty(cells, worldX, y, worldZ, Part.BLOSSOM);

                int spread = y <= trunkHeight + 1 ? 1 : (noise % 5 == 0 ? 1 : 0);
                if (spread == 0) continue;
                for (int dx = -spread; dx <= spread; dx++) {
                    for (int dz = -spread; dz <= spread; dz++) {
                        if (dx == 0 && dz == 0 || dx * dx + dz * dz > spread * spread) continue;
                        int nx = cell.x() + dx;
                        int nz = cell.z() + dz;
                        if (nx < 0 || nx >= size || nz < 0 || nz >= size) continue;
                        MatrixCell neighbor = new MatrixCell(nx, nz);
                        int neighborTop = heights.getOrDefault(neighbor, markerTop);
                        if (y >= neighborTop) continue;
                        putIfEmpty(cells, nx - center.x(), y, nz - center.z(), Part.BLOSSOM);
                    }
                }
            }
        }
    }

    private static void addBranchSkeleton(Map<ProjectionMath.Voxel, Part> cells, QrTreeBlueprint blueprint,
                                          MatrixCell center, Map<MatrixCell, Integer> heights, int trunkHeight) {
        int size = blueprint.size();
        List<MatrixCell> targets = branchTargets(blueprint, center, heights);
        for (MatrixCell target : targets) {
            List<MatrixCell> line = rasterLine(center, target);
            int targetTop = heights.getOrDefault(target, trunkHeight + 1);
            int targetY = Math.max(trunkHeight + 1, targetTop - 2);
            for (int i = 1; i < line.size(); i++) {
                MatrixCell cell = line.get(i);
                double progress = i / (double) Math.max(1, line.size() - 1);
                int y = trunkHeight + (int) Math.round(progress * (targetY - trunkHeight));
                int top = heights.getOrDefault(cell, targetTop);
                y = Math.min(y, top - 1);
                if (y < trunkHeight) continue;
                putIfEmpty(cells, cell.x() - center.x(), y, cell.z() - center.z(), Part.TRUNK);
                if (i < line.size() - 2 && (i + target.x() + target.z()) % 3 == 0) {
                    putIfEmpty(cells, cell.x() - center.x(), y + 1, cell.z() - center.z(), Part.TRUNK);
                }
            }
        }
    }

    private static List<MatrixCell> branchTargets(QrTreeBlueprint blueprint, MatrixCell center,
                                                   Map<MatrixCell, Integer> heights) {
        int size = blueprint.size();
        List<MatrixCell> candidates = new ArrayList<>();
        int radius = Math.max(2, size / 2 - 1);
        for (int z = 0; z < size; z++) {
            for (int x = 0; x < size; x++) {
                MatrixCell cell = new MatrixCell(x, z);
                int dx = x - center.x();
                int dz = z - center.z();
                if (Math.max(Math.abs(dx), Math.abs(dz)) < radius - 1) continue;
                if (!heights.containsKey(cell)) continue;
                int noise = QrTreeNoise.voxelNoise(x * 41 + 7, z * 53 - 11, size);
                if (noise % 5 == 0) candidates.add(cell);
            }
        }
        candidates.sort(Comparator.comparingInt((MatrixCell cell) -> distance(center, cell)).reversed());
        int limit = Math.max(8, Math.min(16, size / 2 + 2));
        return candidates.subList(0, Math.min(limit, candidates.size()));
    }

    private static List<MatrixCell> rasterLine(MatrixCell start, MatrixCell end) {
        List<MatrixCell> line = new ArrayList<>();
        int x0 = start.x();
        int z0 = start.z();
        int dx = Math.abs(end.x() - x0);
        int dz = Math.abs(end.z() - z0);
        int sx = x0 < end.x() ? 1 : -1;
        int sz = z0 < end.z() ? 1 : -1;
        int error = dx - dz;
        while (true) {
            line.add(new MatrixCell(x0, z0));
            if (x0 == end.x() && z0 == end.z()) break;
            int twice = error * 2;
            if (twice > -dz) {
                error -= dz;
                x0 += sx;
            }
            if (twice < dx) {
                error += dx;
                z0 += sz;
            }
        }
        return line;
    }

    private static MatrixCell centerCell(int size) {
        int center = size / 2;
        return new MatrixCell(center, center);
    }

    private static double normalizedRadius(MatrixCell cell, MatrixCell center, int size) {
        int radius = Math.max(1, size / 2);
        double nx = (cell.x() - center.x()) / (double) radius;
        double nz = (cell.z() - center.z()) / (double) radius;
        return Math.sqrt(nx * nx + nz * nz);
    }

    private static int crownRise(QrTreeBlueprint blueprint) {
        return Math.max(3, Math.min(8, blueprint.height() / 2 + 1));
    }

    private static Map<MatrixCell, Integer> canopyHeights(QrTreeBlueprint blueprint, MatrixCell center,
                                                           int trunkHeight) {
        int size = blueprint.size();
        int rise = crownRise(blueprint);
        int qrPlane = trunkHeight + rise + 2;
        Map<MatrixCell, Integer> heights = new LinkedHashMap<>();
        for (int z = 0; z < size; z++) {
            for (int x = 0; x < size; x++) {
                MatrixCell cell = new MatrixCell(x, z);
                double radial = Math.min(1.0, normalizedRadius(cell, center, size));
                int top;
                if (blueprint.domeDepth() == 0) {
                    // A zero-depth blueprint remains a useful flat calibration
                    // surface, while the blossom volume below it is still 3D.
                    top = qrPlane;
                } else {
                    int relief = (int) Math.round((1.0 - radial) * rise);
                    int jitter = QrTreeNoise.voxelNoise(x * 23 + 11, z * 37 - 19, size)
                            % (blueprint.domeDepth() + 1);
                    top = trunkHeight + 2 + relief + jitter;
                }
                heights.put(cell, Math.max(trunkHeight + 1, top));
            }
        }
        return heights;
    }

    private static int distance(MatrixCell a, MatrixCell b) {
        return Math.abs(a.x() - b.x()) + Math.abs(a.z() - b.z());
    }

    /** Return the deterministic scan camera used by the generated layout. */
    public static CameraProfile canonicalCamera(QrTreeBlueprint blueprint, double modulePixels) {
        CameraProfile template = new CameraProfile(
                new ProjectionMath.Vec3(0, blueprint.height() + 40, 80),
                new ProjectionMath.Vec3(0, blueprint.height() + 1, 0),
                new ProjectionMath.Vec3(0, 1, 0),
                45.0, 1024, 1024, modulePixels);
        double distance = template.focalLengthPixels() / modulePixels;
        ProjectionMath.Vec3 target = template.target();
        ProjectionMath.Vec3 position = target.add(new ProjectionMath.Vec3(distance * 0.45, distance * 0.55, distance));
        return new CameraProfile(position, target, new ProjectionMath.Vec3(0, 1, 0),
                45.0, 1024, 1024, modulePixels);
    }

    /** Strictly overhead camera used for the exact top-projection scan view. */
    public static CameraProfile scanCamera(QrTreeBlueprint blueprint) {
        // Keep the perspective ray spread small compared with the shallow
        // height relief, while still fitting large QR versions in frame.
        double distance = Math.max(96.0, blueprint.size() * 2.2);
        ProjectionMath.Vec3 target = new ProjectionMath.Vec3(0, blueprint.height() + 4.0, 0);
        ProjectionMath.Vec3 position = target.add(new ProjectionMath.Vec3(0, distance, 0));
        double focal = 1024.0 / (2.0 * Math.tan(Math.toRadians(45.0) / 2.0));
        return new CameraProfile(position, target, new ProjectionMath.Vec3(0, 0, -1),
                45.0, 1024, 1024, focal / distance);
    }

    private static void put(Map<ProjectionMath.Voxel, Part> cells, int x, int y, int z, Part part) {
        cells.put(new ProjectionMath.Voxel(x, y, z), part);
    }

    private static void putIfEmpty(Map<ProjectionMath.Voxel, Part> cells, int x, int y, int z, Part part) {
        cells.putIfAbsent(new ProjectionMath.Voxel(x, y, z), part);
    }

    private static int volumeNoise(int x, int y, int z, int size) {
        int value = x * 73428767 ^ y * 912931 ^ z * 19349663 ^ size * 31;
        value ^= value >>> 13;
        value *= 1274126177;
        return value & 0x7fffffff;
    }

    private static Bounds bounds(Iterable<ProjectionMath.Voxel> cells) {
        int minX = Integer.MAX_VALUE;
        int minY = Integer.MAX_VALUE;
        int minZ = Integer.MAX_VALUE;
        int maxX = Integer.MIN_VALUE;
        int maxY = Integer.MIN_VALUE;
        int maxZ = Integer.MIN_VALUE;
        for (ProjectionMath.Voxel cell : cells) {
            minX = Math.min(minX, cell.x());
            minY = Math.min(minY, cell.y());
            minZ = Math.min(minZ, cell.z());
            maxX = Math.max(maxX, cell.x());
            maxY = Math.max(maxY, cell.y());
            maxZ = Math.max(maxZ, cell.z());
        }
        return new Bounds(minX, minY, minZ, maxX, maxY, maxZ);
    }

    private static DarkBounds darkBounds(boolean[][] matrix) {
        int minX = matrix.length;
        int minY = matrix.length;
        int maxX = -1;
        int maxY = -1;
        for (int y = 0; y < matrix.length; y++) {
            for (int x = 0; x < matrix[y].length; x++) {
                if (!matrix[y][x]) continue;
                minX = Math.min(minX, x);
                maxX = Math.max(maxX, x);
                minY = Math.min(minY, y);
                maxY = Math.max(maxY, y);
            }
        }
        return new DarkBounds(minX, minY, maxX, maxY);
    }

    private record DarkBounds(int minX, int minY, int maxX, int maxY) {
        boolean isOutside(int x, int y) {
            return maxX >= 0 && (x < minX || x > maxX || y < minY || y > maxY);
        }
    }
}
