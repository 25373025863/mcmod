package dev.qrcode.tree;

import java.io.DataOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.zip.GZIPOutputStream;

/** Minimal Litematica writer for a single-region QR tree blueprint. */
public final class LitematicExporter {
    private LitematicExporter() {
    }

    public static Path export(QrTreeBlueprint blueprint, Path runDirectory) throws IOException {
        Path directory = runDirectory.resolve("qrcode-tree");
        Files.createDirectories(directory);
        String safeName = "qr-tree-" + Instant.now().toEpochMilli() + ".litematic";
        Path output = directory.resolve(safeName);

        QrTreeLayout.Layout layout = QrTreeLayout.build(blueprint);
        QrTreeLayout.Bounds bounds = layout.bounds();
        int margin = 3;
        int verticalMargin = 1;
        int width = bounds.width() + margin * 2;
        int height = bounds.height() + verticalMargin * 2;
        int depth = bounds.depth() + margin * 2;
        List<String> palette = List.of("minecraft:air", "minecraft:white_carpet", "minecraft:black_concrete",
                "minecraft:spruce_log", "qrcode-tree:tree_generator", "minecraft:pink_wool",
                "minecraft:quartz_block", "minecraft:moss_block", "minecraft:white_concrete",
                "qrcode-tree:qr_background");
        int[] states = new int[width * height * depth];
        int originX = margin - bounds.minX();
        int originY = verticalMargin - bounds.minY();
        int originZ = margin - bounds.minZ();
        for (QrTreeLayout.Placement placement : layout.placements()) {
            ProjectionMath.Voxel voxel = placement.voxel();
            int stateIndex = index(originX + voxel.x(), originY + voxel.y(), originZ + voxel.z(),
                    width, height, depth);
            set(states, stateIndex, paletteIndex(placement.part()));
        }

        try (DataOutputStream out = new DataOutputStream(new GZIPOutputStream(Files.newOutputStream(output)))) {
            NbtWriter.writeCompoundRoot(out, blueprint, width, height, depth, palette, states);
        }
        return output;
    }

    private static int paletteIndex(QrTreeLayout.Part part) {
        return switch (part) {
            case GROUND_DARK -> 7;
            case GROUND_LIGHT -> 6;
            case GENERATOR -> 4;
            case TRUNK -> 3;
            case BLOSSOM -> 5;
            case QR_BACKGROUND -> 9;
            case QR_QUIET -> 1;
            case QR_DARK -> 2;
            case QR_LIGHT -> 8;
        };
    }

    private static void set(int[] states, int index, int value) {
        if (index >= 0 && index < states.length) states[index] = value;
    }

    static int index(int x, int y, int z, int width, int height, int depth) {
        if (x < 0 || x >= width || y < 0 || y >= height || z < 0 || z >= depth) return -1;
        return (y * depth + z) * width + x;
    }

    private static final class NbtWriter {
        private static final byte END = 0;
        private static final byte BYTE = 1;
        private static final byte SHORT = 2;
        private static final byte INT = 3;
        private static final byte LONG = 4;
        private static final byte STRING = 8;
        private static final byte LIST = 9;
        private static final byte COMPOUND = 10;
        private static final byte INT_ARRAY = 11;
        private static final byte LONG_ARRAY = 12;

        static void writeCompoundRoot(DataOutputStream out, QrTreeBlueprint blueprint, int width, int height, int depth,
                                       List<String> palette, int[] states) throws IOException {
            out.writeByte(COMPOUND);
            out.writeUTF("");
            writeInt(out, "Version", 6);
            writeInt(out, "MinecraftDataVersion", 3953);
            writeCompound(out, "Metadata", metadata(blueprint, width, height, depth));
            writeCompound(out, "Regions", regions(blueprint, width, height, depth, palette, states));
            out.writeByte(END);
        }

        private static Map<String, Object> metadata(QrTreeBlueprint blueprint, int width, int height, int depth) {
            Map<String, Object> metadata = new LinkedHashMap<>();
            metadata.put("Name", "QR Tree");
            metadata.put("Author", "QRCode Tree");
            metadata.put("Description", blueprint.url());
            metadata.put("RegionCount", 1);
            metadata.put("TotalVolume", width * height * depth);
            metadata.put("TotalBlocks", blueprint.placedBlockCount());
            metadata.put("EnclosingSize", new int[]{width, height, depth});
            metadata.put("TimeCreated", System.currentTimeMillis());
            metadata.put("TimeModified", System.currentTimeMillis());
            return metadata;
        }

        private static Map<String, Object> regions(QrTreeBlueprint blueprint, int width, int height, int depth,
                                                    List<String> palette, int[] states) {
            Map<String, Object> region = new LinkedHashMap<>();
            region.put("Position", new int[]{0, 0, 0});
            region.put("Size", new int[]{width, height, depth});
            List<Map<String, Object>> paletteTags = new ArrayList<>();
            for (String name : palette) {
                Map<String, Object> state = new LinkedHashMap<>();
                state.put("Name", name);
                state.put("Properties", new LinkedHashMap<String, Object>());
                paletteTags.add(state);
            }
            region.put("BlockStatePalette", paletteTags);
            region.put("BlockStates", pack(states, palette.size()));
            region.put("Entities", List.of());
            region.put("TileEntities", List.of());
            region.put("PendingBlockTicks", List.of());
            region.put("PendingFluidTicks", List.of());
            return Map.of("QRTree", region);
        }

        private static long[] pack(int[] states, int paletteSize) {
            int bits = Math.max(2, 32 - Integer.numberOfLeadingZeros(paletteSize - 1));
            int valuesPerLong = 64 / bits;
            long[] packed = new long[(states.length + valuesPerLong - 1) / valuesPerLong];
            for (int i = 0; i < states.length; i++) {
                int word = i / valuesPerLong;
                int offset = (i % valuesPerLong) * bits;
                packed[word] |= ((long) states[i]) << offset;
            }
            return packed;
        }

        private static void writeCompound(DataOutputStream out, String name, Map<String, Object> values) throws IOException {
            out.writeByte(COMPOUND);
            out.writeUTF(name);
            for (Map.Entry<String, Object> entry : values.entrySet()) writeTag(out, entry.getKey(), entry.getValue());
            out.writeByte(END);
        }

        @SuppressWarnings("unchecked")
        private static void writeTag(DataOutputStream out, String name, Object value) throws IOException {
            if (value instanceof String string) {
                out.writeByte(STRING); out.writeUTF(name); out.writeUTF(string);
            } else if (value instanceof Integer integer) {
                writeInt(out, name, integer);
            } else if (value instanceof Long longValue) {
                out.writeByte(LONG); out.writeUTF(name); out.writeLong(longValue);
            } else if (value instanceof int[] ints) {
                out.writeByte(INT_ARRAY); out.writeUTF(name); out.writeInt(ints.length); for (int i : ints) out.writeInt(i);
            } else if (value instanceof long[] longs) {
                out.writeByte(LONG_ARRAY); out.writeUTF(name); out.writeInt(longs.length); for (long l : longs) out.writeLong(l);
            } else if (value instanceof Map<?, ?> map) {
                writeCompound(out, name, (Map<String, Object>) map);
            } else if (value instanceof List<?> list) {
                out.writeByte(LIST); out.writeUTF(name);
                if (list.isEmpty()) { out.writeByte(COMPOUND); out.writeInt(0); return; }
                Object first = list.get(0);
                if (first instanceof Map<?, ?>) {
                    out.writeByte(COMPOUND); out.writeInt(list.size());
                    for (Object item : list) {
                        Map<String, Object> map = (Map<String, Object>) item;
                        for (Map.Entry<String, Object> entry : map.entrySet()) writeTag(out, entry.getKey(), entry.getValue());
                        out.writeByte(END);
                    }
                } else {
                    out.writeByte(COMPOUND); out.writeInt(0);
                }
            }
        }

        private static void writeInt(DataOutputStream out, String name, int value) throws IOException {
            out.writeByte(INT); out.writeUTF(name); out.writeInt(value);
        }
    }
}
