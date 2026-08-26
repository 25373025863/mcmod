package dev.qrcode.tree;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.event.player.UseBlockCallback;
import net.minecraft.client.MinecraftClient;
import net.minecraft.util.ActionResult;
import net.minecraft.util.math.BlockPos;

public final class QrTreeClient implements ClientModInitializer {
    @Override
    public void onInitializeClient() {
        UseBlockCallback.EVENT.register((player, world, hand, hitResult) -> {
            BlockPos pos = hitResult.getBlockPos();
            if (world.isClient && world.getBlockState(pos).isOf(QrTreeMod.TREE_GENERATOR)) {
                openGeneratorScreen(pos);
                return ActionResult.SUCCESS;
            }
            return ActionResult.PASS;
        });
    }

    public static void openGeneratorScreen(BlockPos pos) {
        MinecraftClient client = MinecraftClient.getInstance();
        client.setScreen(new QrTreeScreen(pos));
    }
}
