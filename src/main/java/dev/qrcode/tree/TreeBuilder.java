package dev.qrcode.tree;

import net.minecraft.block.BlockState;
import net.minecraft.block.Blocks;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.util.math.BlockPos;

public final class TreeBuilder {
    private TreeBuilder() {
    }

    public static int place(ServerWorld world, BlockPos origin, QrTreeBlueprint blueprint) {
        BlockPos anchor = origin.toImmutable();
        QrTreeLayout.Layout layout = QrTreeLayout.build(blueprint);
        for (QrTreeLayout.Placement placement : layout.placements()) {
            ProjectionMath.Voxel voxel = placement.voxel();
            world.setBlockState(anchor.add(voxel.x(), voxel.y(), voxel.z()), stateFor(placement.part()));
        }
        TreeGeneratorBlockEntity entity = (TreeGeneratorBlockEntity) world.getBlockEntity(anchor);
        if (entity != null) entity.setBlueprint(blueprint);
        return layout.placements().size();
    }

    static int voxelNoise(int x, int z, int size) {
        return QrTreeNoise.voxelNoise(x, z, size);
    }

    public static BlockPos findNearestAnchor(ServerWorld world, BlockPos center, int radius) {
        BlockPos nearest = null;
        double nearestDistance = Double.MAX_VALUE;
        for (int x = -radius; x <= radius; x++) {
            for (int y = -radius; y <= radius; y++) {
                for (int z = -radius; z <= radius; z++) {
                    BlockPos candidate = center.add(x, y, z);
                    if (!world.getBlockState(candidate).isOf(QrTreeMod.TREE_GENERATOR)) continue;
                    double distance = candidate.getSquaredDistance(center);
                    if (distance < nearestDistance) {
                        nearestDistance = distance;
                        nearest = candidate.toImmutable();
                    }
                }
            }
        }
        return nearest;
    }

    public static int clear(ServerWorld world, BlockPos anchor) {
        TreeGeneratorBlockEntity entity = (TreeGeneratorBlockEntity) world.getBlockEntity(anchor);
        if (entity == null || entity.getBlueprint() == null) {
            world.removeBlock(anchor, false);
            return 1;
        }
        QrTreeBlueprint blueprint = entity.getBlueprint();
        QrTreeLayout.Bounds bounds = QrTreeLayout.build(blueprint).bounds();
        int removed = 0;
        for (int y = bounds.minY(); y <= bounds.maxY(); y++) {
            for (int z = bounds.minZ(); z <= bounds.maxZ(); z++) {
                for (int x = bounds.minX(); x <= bounds.maxX(); x++) {
                    BlockPos pos = anchor.add(x, y, z);
                    if (isTreePart(world.getBlockState(pos))) {
                        world.removeBlock(pos, false);
                        removed++;
                    }
                }
            }
        }
        return removed;
    }

    private static BlockState stateFor(QrTreeLayout.Part part) {
        return switch (part) {
            case GROUND_DARK -> Blocks.MOSS_BLOCK.getDefaultState();
            case GROUND_LIGHT -> Blocks.QUARTZ_BLOCK.getDefaultState();
            case GENERATOR -> QrTreeMod.TREE_GENERATOR.getDefaultState();
            case TRUNK -> Blocks.SPRUCE_LOG.getDefaultState();
            case BLOSSOM -> Blocks.PINK_WOOL.getDefaultState();
            case QR_BACKGROUND -> QrTreeMod.QR_BACKGROUND.getDefaultState();
            case QR_QUIET -> Blocks.WHITE_CARPET.getDefaultState();
            // Keep the QR contrast independent from the pink blossom volume.
            case QR_DARK -> Blocks.BLACK_CONCRETE.getDefaultState();
            case QR_LIGHT -> Blocks.WHITE_CONCRETE.getDefaultState();
        };
    }

    private static boolean isTreePart(net.minecraft.block.BlockState state) {
        return state.isOf(QrTreeMod.TREE_GENERATOR)
                || state.isOf(Blocks.BLACK_CARPET)
                || state.isOf(Blocks.WHITE_CARPET)
                || state.isOf(Blocks.PINK_CARPET)
                || state.isOf(Blocks.BLACK_CONCRETE)
                || state.isOf(Blocks.WHITE_CONCRETE)
                || state.isOf(Blocks.PINK_CONCRETE)
                || state.isOf(Blocks.WHITE_WOOL)
                || state.isOf(Blocks.PINK_WOOL)
                || state.isOf(Blocks.SPRUCE_LOG)
                || state.isOf(Blocks.MOSS_BLOCK)
                || state.isOf(Blocks.QUARTZ_BLOCK)
                // Keep clearing trees made by the first prototype build.
                || state.isOf(QrTreeMod.QR_MODULE)
                || state.isOf(QrTreeMod.QR_BACKGROUND)
                || state.isOf(QrTreeMod.QR_TRUNK);
    }
}
