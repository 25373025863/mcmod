package dev.qrcode.tree;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.widget.ButtonWidget;
import net.minecraft.client.gui.widget.TextFieldWidget;
import net.minecraft.text.Text;
import net.minecraft.util.math.BlockPos;

public final class QrTreeScreen extends Screen {
    private final BlockPos generatorPos;
    private TextFieldWidget urlField;
    private String status = "";
    private String previewUrl = "";
    private QrTreeBlueprint preview;

    public QrTreeScreen(BlockPos generatorPos) {
        super(Text.translatable("qrcode-tree.screen.title"));
        this.generatorPos = generatorPos.toImmutable();
    }

    @Override
    protected void init() {
        int left = width / 2 - 150;
        urlField = new TextFieldWidget(textRenderer, left, height / 2 - 34, 300, 20,
                Text.translatable("qrcode-tree.screen.url"));
        urlField.setMaxLength(2048);
        urlField.setPlaceholder(Text.translatable("qrcode-tree.screen.hint"));
        addDrawableChild(urlField);
        addDrawableChild(ButtonWidget.builder(Text.translatable("qrcode-tree.screen.generate"), button -> generate())
                .dimensions(left, height / 2 + 4, 300, 20).build());
        setInitialFocus(urlField);
    }

    private void generate() {
        String url = UrlValidator.normalize(urlField.getText());
        if (!UrlValidator.isHttpUrl(url)) {
            status = Text.translatable("qrcode-tree.invalid_url").getString();
            return;
        }
        urlField.setText(url);
        MinecraftClient client = MinecraftClient.getInstance();
        if (client.player != null) {
            client.player.networkHandler.sendChatCommand("qtree createat "
                    + generatorPos.getX() + " " + generatorPos.getY() + " " + generatorPos.getZ() + " " + url);
            close();
        }
    }

    @Override
    public void render(DrawContext context, int mouseX, int mouseY, float delta) {
        renderBackground(context, mouseX, mouseY, delta);
        context.drawCenteredTextWithShadow(textRenderer, title, width / 2, height / 2 - 70, 0xFFFFFF);
        updatePreview();
        drawPreview(context);
        if (!status.isEmpty()) {
            context.drawCenteredTextWithShadow(textRenderer, Text.literal(status), width / 2, height / 2 + 36, 0xFF5555);
        }
        super.render(context, mouseX, mouseY, delta);
    }

    private void updatePreview() {
        String url = urlField == null ? "" : UrlValidator.normalize(urlField.getText());
        if (url.equals(previewUrl)) return;
        previewUrl = url;
        preview = null;
        if (UrlValidator.isHttpUrl(url)) {
            try {
                preview = QrCodeService.create(url);
            } catch (Exception ignored) {
                preview = null;
            }
        }
    }

    private void drawPreview(DrawContext context) {
        if (preview == null) return;
        int maxPixels = Math.min(180, Math.max(96, height / 3));
        int cell = Math.max(2, maxPixels / preview.size());
        int pixels = cell * preview.size();
        int left = width / 2 - pixels / 2;
        int top = height / 2 + 52;
        context.fill(left - 6, top - 6, left + pixels + 6, top + pixels + 6, 0xFFFFFFFF);
        for (int y = 0; y < preview.size(); y++) {
            for (int x = 0; x < preview.size(); x++) {
                if (preview.matrix()[y][x]) {
                    int x0 = left + x * cell;
                    int y0 = top + y * cell;
                    context.fill(x0, y0, x0 + cell, y0 + cell, 0xFFED5E9A);
                }
            }
        }
        context.drawCenteredTextWithShadow(textRenderer,
                Text.literal("QR " + preview.size() + "x" + preview.size()), width / 2, top + pixels + 12, 0xFFFFFF);
    }
}
