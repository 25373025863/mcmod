package dev.qrcode.tree;

import net.minecraft.block.BlockState;
import net.minecraft.block.entity.BlockEntity;
import net.minecraft.nbt.NbtCompound;
import net.minecraft.registry.RegistryWrapper;
import net.minecraft.util.math.BlockPos;

public final class TreeGeneratorBlockEntity extends BlockEntity {
    private QrTreeBlueprint blueprint;

    public TreeGeneratorBlockEntity(BlockPos pos, BlockState state) {
        super(QrTreeMod.TREE_GENERATOR_ENTITY, pos, state);
    }

    public QrTreeBlueprint getBlueprint() {
        return blueprint;
    }

    public void setBlueprint(QrTreeBlueprint blueprint) {
        this.blueprint = blueprint;
        markDirty();
    }

    @Override
    protected void writeNbt(NbtCompound nbt, RegistryWrapper.WrapperLookup registries) {
        super.writeNbt(nbt, registries);
        if (blueprint != null) {
            nbt.putString("Url", blueprint.url());
            nbt.putInt("QrVersion", blueprint.qrVersion());
            nbt.putInt("Size", blueprint.size());
            nbt.putInt("Height", blueprint.height());
            nbt.putInt("DomeDepth", blueprint.domeDepth());
            StringBuilder rows = new StringBuilder();
            for (boolean[] row : blueprint.matrix()) {
                for (boolean bit : row) rows.append(bit ? '1' : '0');
            }
            nbt.putString("Matrix", rows.toString());
        }
    }

    @Override
    protected void readNbt(NbtCompound nbt, RegistryWrapper.WrapperLookup registries) {
        super.readNbt(nbt, registries);
        if (!nbt.contains("Url") || !nbt.contains("Matrix")) return;
        int size = nbt.getInt("Size");
        String encoded = nbt.getString("Matrix");
        if (size < 1 || size > 177 || (long) size * size > encoded.length()
                || !UrlValidator.isHttpUrl(nbt.getString("Url"))) {
            blueprint = null;
            return;
        }
        boolean[][] matrix = new boolean[size][size];
        for (int i = 0; i < size * size; i++) {
            matrix[i / size][i % size] = encoded.charAt(i) == '1';
        }
        try {
            blueprint = new QrTreeBlueprint(nbt.getString("Url"), matrix, nbt.getInt("QrVersion"), size,
                    nbt.getInt("Height"), "minecraft:black_carpet",
                    "minecraft:pink_carpet", "minecraft:spruce_log", nbt.getInt("DomeDepth"));
        } catch (RuntimeException ignored) {
            blueprint = null;
        }
    }
}
