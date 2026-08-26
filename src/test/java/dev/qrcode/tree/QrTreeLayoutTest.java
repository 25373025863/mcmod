package dev.qrcode.tree;

import org.junit.jupiter.api.Test;

import java.util.HashSet;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class QrTreeLayoutTest {
    @Test
    void perspectiveLayoutUsesUniqueVoxelsAndRaisesCanopy() throws Exception {
        QrTreeBlueprint blueprint = QrCodeService.create("https://example.com/qr-tree");

        QrTreeLayout.Layout layout = QrTreeLayout.build(blueprint);

        assertEquals(layout.placements().size(),
                new HashSet<>(layout.placements().stream().map(QrTreeLayout.Placement::voxel).toList()).size());
        assertEquals(layout.placements().size(), blueprint.placedBlockCount());
        assertTrue(layout.bounds().maxY() > blueprint.height());
        assertTrue(layout.placements().stream().anyMatch(p -> p.part() == QrTreeLayout.Part.GROUND_DARK));
        assertTrue(layout.placements().stream().anyMatch(p -> p.part() == QrTreeLayout.Part.BLOSSOM));
    }

    @Test
    void flatLayoutRemainsAvailableForCalibration() throws Exception {
        QrTreeBlueprint generated = QrCodeService.create("https://example.com");
        QrTreeBlueprint flat = new QrTreeBlueprint(generated.url(), generated.matrix(), generated.qrVersion(),
                generated.moduleCount(), generated.height(), generated.moduleBlock(), generated.backgroundBlock(),
                generated.trunkBlock(), 0);

        QrTreeLayout.Layout layout = QrTreeLayout.build(flat);

        assertEquals(1, layout.placements().stream()
                .filter(p -> p.part() == QrTreeLayout.Part.GROUND_DARK
                        || p.part() == QrTreeLayout.Part.GROUND_LIGHT)
                .mapToInt(p -> p.voxel().y()).distinct().count());
        assertTrue(layout.placements().stream()
                .filter(p -> p.part() == QrTreeLayout.Part.GROUND_DARK
                        || p.part() == QrTreeLayout.Part.GROUND_LIGHT)
                .allMatch(p -> p.voxel().y() == -1));
    }

    @Test
    void canonicalCameraProjectsEveryModuleWithoutVoxelCollisions() throws Exception {
        QrTreeBlueprint blueprint = QrCodeService.create("https://example.com");
        double modulePixels = Math.max(4.0, Math.min(16.0, 768.0 / blueprint.size()));

        QrTreeLayout.ProjectionLayout projection = QrTreeLayout.project(
                blueprint, QrTreeLayout.canonicalCamera(blueprint, modulePixels));

        assertEquals(blueprint.size() * blueprint.size(), projection.cells().size());
        assertFalse(projection.hasCollisions());
    }

    @Test
    void scanCameraLooksStraightDownAtTheTree() throws Exception {
        CameraProfile camera = QrTreeLayout.scanCamera(QrCodeService.create("https://example.com"));

        assertEquals(0.0, camera.forward().x(), 1.0e-9);
        assertTrue(camera.forward().y() < -0.99);
        assertEquals(0.0, camera.forward().z(), 1.0e-9);
    }

    @Test
    void groundProjectionReconstructsTheQrMatrix() throws Exception {
        QrTreeBlueprint blueprint = QrCodeService.create("https://example.com");
        QrTreeLayout.Layout layout = QrTreeLayout.build(blueprint);
        boolean[][] matrix = blueprint.matrix();
        int center = blueprint.size() / 2;

        for (int z = 0; z < blueprint.size(); z++) {
            for (int x = 0; x < blueprint.size(); x++) {
                int worldX = x - center;
                int worldZ = z - center;
                QrTreeLayout.Placement ground = layout.placements().stream()
                        .filter(p -> p.voxel().x() == worldX && p.voxel().z() == worldZ && p.voxel().y() == -1)
                        .findFirst().orElse(null);
                assertTrue(ground != null, "missing QR ground cell " + x + "," + z);
                QrTreeLayout.Part expected = matrix[z][x]
                        ? QrTreeLayout.Part.GROUND_DARK
                        : QrTreeLayout.Part.GROUND_LIGHT;
                assertEquals(expected, ground.part(), "wrong ground projection at " + x + "," + z);
            }
        }

        assertEquals(0, layout.placements().stream()
                .filter(p -> p.part() == QrTreeLayout.Part.QR_DARK
                        || p.part() == QrTreeLayout.Part.QR_BACKGROUND)
                .count());
        assertTrue(layout.placements().stream().anyMatch(p -> p.part() == QrTreeLayout.Part.TRUNK));
        assertTrue(layout.placements().stream().anyMatch(p -> p.part() == QrTreeLayout.Part.BLOSSOM));
    }
}
