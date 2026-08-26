package dev.qrcode.tree;

import com.mojang.brigadier.arguments.StringArgumentType;
import com.mojang.brigadier.arguments.IntegerArgumentType;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.command.v2.CommandRegistrationCallback;
import net.minecraft.block.AbstractBlock;
import net.minecraft.block.Block;
import net.minecraft.block.Blocks;
import net.minecraft.block.MapColor;
import net.minecraft.block.entity.BlockEntityType;
import net.minecraft.item.BlockItem;
import net.minecraft.item.Item;
import net.minecraft.registry.Registries;
import net.minecraft.registry.Registry;
import net.minecraft.server.command.CommandManager;
import net.minecraft.server.command.ServerCommandSource;
import net.minecraft.text.Text;
import net.minecraft.util.Identifier;
import net.minecraft.util.math.BlockPos;

import java.util.Locale;

public final class QrTreeMod implements ModInitializer {
    public static final String MOD_ID = "qrcode-tree";

    public static final Block TREE_GENERATOR = registerBlock("tree_generator",
            new TreeGeneratorBlock(AbstractBlock.Settings.copy(Blocks.STONE).mapColor(MapColor.STONE_GRAY).strength(2.0f)));
    public static final Block QR_MODULE = registerBlock("qr_module",
            new Block(AbstractBlock.Settings.copy(Blocks.PINK_WOOL).mapColor(MapColor.PINK).strength(0.8f)));
    public static final Block QR_BACKGROUND = registerBlock("qr_background",
            new Block(AbstractBlock.Settings.copy(Blocks.QUARTZ_BLOCK).mapColor(MapColor.WHITE).strength(0.8f)));
    public static final Block QR_TRUNK = registerBlock("qr_trunk",
            new Block(AbstractBlock.Settings.copy(Blocks.SPRUCE_LOG).mapColor(MapColor.BROWN).strength(1.5f)));

    public static final BlockEntityType<TreeGeneratorBlockEntity> TREE_GENERATOR_ENTITY = Registry.register(
            Registries.BLOCK_ENTITY_TYPE,
            id("tree_generator"),
            BlockEntityType.Builder.create(TreeGeneratorBlockEntity::new, TREE_GENERATOR).build());

    private static Block registerBlock(String name, Block block) {
        Identifier identifier = id(name);
        Registry.register(Registries.BLOCK, identifier, block);
        Registry.register(Registries.ITEM, identifier, new BlockItem(block, new Item.Settings()));
        return block;
    }

    public static Identifier id(String path) {
        return Identifier.of(MOD_ID, path);
    }

    @Override
    public void onInitialize() {
        CommandRegistrationCallback.EVENT.register((dispatcher, registryAccess, environment) -> {
            dispatcher.register(CommandManager.literal("qtree")
                    .requires(source -> source.hasPermissionLevel(2))
                    .then(CommandManager.literal("create")
                            .then(CommandManager.argument("url", StringArgumentType.greedyString())
                                    .executes(context -> create(context.getSource(), StringArgumentType.getString(context, "url")))))
                    .then(CommandManager.literal("createat")
                            .then(CommandManager.argument("x", IntegerArgumentType.integer())
                                    .then(CommandManager.argument("y", IntegerArgumentType.integer())
                                            .then(CommandManager.argument("z", IntegerArgumentType.integer())
                                                    .then(CommandManager.argument("url", StringArgumentType.greedyString())
                                                            .executes(context -> createAt(context.getSource(),
                                                                    new BlockPos(
                                                                            IntegerArgumentType.getInteger(context, "x"),
                                                                            IntegerArgumentType.getInteger(context, "y"),
                                                                            IntegerArgumentType.getInteger(context, "z")),
                                                                    StringArgumentType.getString(context, "url"))))))))
                    .then(CommandManager.literal("clear")
                            .executes(context -> clear(context.getSource())))
                    .then(CommandManager.literal("export")
                            .executes(context -> export(context.getSource())))
                    .then(CommandManager.literal("scanview")
                            .executes(context -> scanView(context.getSource())))
                    .then(CommandManager.literal("import")
                            .then(CommandManager.argument("file", StringArgumentType.word())
                                    .executes(context -> importBlueprint(context.getSource(), StringArgumentType.getString(context, "file"))))));
        });
    }

    private static int create(ServerCommandSource source, String url) {
        try {
            var player = source.getPlayerOrThrow();
            return generate(source, player.getBlockPos().up(), url, false);
        } catch (Exception exception) {
            source.sendError(Text.literal("QR tree generation failed: " + exception.getMessage()));
            return 0;
        }
    }

    private static int createAt(ServerCommandSource source, BlockPos generatorPos, String url) {
        try {
            var player = source.getPlayerOrThrow();
            BlockPos playerPos = player.getBlockPos();
            if (Math.abs(playerPos.getX() - generatorPos.getX()) > 32
                    || Math.abs(playerPos.getY() - generatorPos.getY()) > 32
                    || Math.abs(playerPos.getZ() - generatorPos.getZ()) > 32) {
                source.sendError(Text.literal("The QR tree generator is too far away."));
                return 0;
            }
            if (!player.getServerWorld().getBlockState(generatorPos).isOf(TREE_GENERATOR)) {
                source.sendError(Text.literal("Target block is not a QR tree generator."));
                return 0;
            }
            return generate(source, generatorPos, url, true);
        } catch (Exception exception) {
            source.sendError(Text.literal("QR tree generation failed: " + exception.getMessage()));
            return 0;
        }
    }

    private static int generate(ServerCommandSource source, BlockPos anchor, String rawUrl, boolean replaceExisting) throws Exception {
        String url = UrlValidator.normalize(rawUrl);
        if (!UrlValidator.isHttpUrl(url)) {
            source.sendError(Text.translatable("qrcode-tree.invalid_url"));
            return 0;
        }
        var player = source.getPlayerOrThrow();
        var world = player.getServerWorld();
        if (replaceExisting && world.getBlockEntity(anchor) instanceof TreeGeneratorBlockEntity entity
                && entity.getBlueprint() != null) {
            TreeBuilder.clear(world, anchor);
        }
        var blueprint = QrCodeService.create(url);
        int placed = TreeBuilder.place(world, anchor, blueprint);
        source.sendFeedback(() -> Text.translatable("qrcode-tree.created", placed), true);
        return placed;
    }

    private static int clear(ServerCommandSource source) {
        try {
            var player = source.getPlayerOrThrow();
            BlockPos anchor = TreeBuilder.findNearestAnchor(player.getServerWorld(), player.getBlockPos(), 32);
            if (anchor == null) {
                source.sendError(Text.translatable("qrcode-tree.no_tree"));
                return 0;
            }
            int removed = TreeBuilder.clear(player.getServerWorld(), anchor);
            source.sendFeedback(() -> Text.translatable("qrcode-tree.cleared"), true);
            return removed;
        } catch (Exception exception) {
            source.sendError(Text.literal("QR tree clearing failed: " + exception.getMessage()));
            return 0;
        }
    }

    private static int export(ServerCommandSource source) {
        try {
            var player = source.getPlayerOrThrow();
            BlockPos anchor = TreeBuilder.findNearestAnchor(player.getServerWorld(), player.getBlockPos(), 32);
            if (anchor == null) {
                source.sendError(Text.translatable("qrcode-tree.no_tree"));
                return 0;
            }
            TreeGeneratorBlockEntity entity = (TreeGeneratorBlockEntity) player.getServerWorld().getBlockEntity(anchor);
            if (entity == null || entity.getBlueprint() == null) {
                source.sendError(Text.translatable("qrcode-tree.no_tree"));
                return 0;
            }
            var path = LitematicExporter.export(entity.getBlueprint(), player.getServerWorld().getServer().getRunDirectory());
            source.sendFeedback(() -> Text.literal("Exported blueprint: " + path.getFileName()), true);
            return 1;
        } catch (Exception exception) {
            source.sendError(Text.literal("QR tree export failed: " + exception.getMessage()));
            return 0;
        }
    }

    private static int importBlueprint(ServerCommandSource source, String fileName) {
        try {
            var player = source.getPlayerOrThrow();
            var root = player.getServerWorld().getServer().getRunDirectory().resolve("qrcode-tree");
            var file = root.resolve(fileName).normalize();
            if (!file.startsWith(root) || !fileName.endsWith(".qtree.json")) {
                source.sendError(Text.literal("Only .qtree.json files inside the qrcode-tree folder can be imported."));
                return 0;
            }
            var blueprint = QrTreeJson.read(file);
            int placed = TreeBuilder.place(player.getServerWorld(), player.getBlockPos().up(), blueprint);
            source.sendFeedback(() -> Text.translatable("qrcode-tree.created", placed), true);
            return placed;
        } catch (Exception exception) {
            source.sendError(Text.literal("QR tree import failed: " + exception.getMessage()));
            return 0;
        }
    }

    private static int scanView(ServerCommandSource source) {
        try {
            var player = source.getPlayerOrThrow();
            var world = player.getServerWorld();
            BlockPos anchor = TreeBuilder.findNearestAnchor(world, player.getBlockPos(), 32);
            if (anchor == null || !(world.getBlockEntity(anchor) instanceof TreeGeneratorBlockEntity entity)
                    || entity.getBlueprint() == null) {
                source.sendError(Text.translatable("qrcode-tree.no_tree"));
                return 0;
            }
            QrTreeBlueprint blueprint = entity.getBlueprint();
            CameraProfile camera = QrTreeLayout.scanCamera(blueprint);
            double baseX = anchor.getX() + 0.5;
            double baseY = anchor.getY() + 0.5;
            double baseZ = anchor.getZ() + 0.5;
            double positionX = baseX + camera.position().x();
            double positionY = baseY + camera.position().y();
            double positionZ = baseZ + camera.position().z();
            double dx = camera.target().x() - camera.position().x();
            double dy = camera.target().y() - camera.position().y();
            double dz = camera.target().z() - camera.position().z();
            double horizontal = Math.sqrt(dx * dx + dz * dz);
            float yaw = (float) Math.toDegrees(Math.atan2(-dx, dz));
            float pitch = (float) Math.toDegrees(-Math.atan2(dy, horizontal));
            String command = String.format(Locale.ROOT, "/tp @s %.2f %.2f %.2f %.2f %.2f",
                    positionX, positionY, positionZ, yaw, pitch);
            source.sendFeedback(() -> Text.literal("Scan view: " + command), false);
            return 1;
        } catch (Exception exception) {
            source.sendError(Text.literal("QR tree scan view failed: " + exception.getMessage()));
            return 0;
        }
    }
}
