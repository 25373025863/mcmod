package dev.qrcode.tree;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ProjectionMathTest {
    @Test
    void projectsPlaneCenterToViewportCenter() {
        CameraProfile camera = new CameraProfile(
                new ProjectionMath.Vec3(0, 0, 10),
                new ProjectionMath.Vec3(0, 0, 0),
                new ProjectionMath.Vec3(0, 1, 0),
                90.0, 1000, 1000, 10.0);

        ProjectionMath.ScreenPoint screen = ProjectionMath.project(camera, camera.target());

        assertEquals(500.0, screen.x(), 1.0e-9);
        assertEquals(500.0, screen.y(), 1.0e-9);
        assertEquals(10.0, screen.depth(), 1.0e-9);
        assertTrue(screen.visible());
    }

    @Test
    void qrModuleCentersRoundTripToRequestedPixels() {
        CameraProfile camera = new CameraProfile(
                new ProjectionMath.Vec3(0, 0, 20),
                new ProjectionMath.Vec3(0, 0, 0),
                new ProjectionMath.Vec3(0, 1, 0),
                60.0, 1200, 900, 24.0);

        ProjectionMath.Vec3 world = ProjectionMath.qrModuleCenter(camera, 5, 1, 3);
        ProjectionMath.ScreenPoint screen = ProjectionMath.project(camera, world);
        double expectedX = 600.0 + (3 - 2) * 24.0;
        double expectedY = 450.0 + (1 - 2) * 24.0;
        assertEquals(expectedX, screen.x(), 1.0e-7);
        assertEquals(expectedY, screen.y(), 1.0e-7);
    }

    @Test
    void sufficientlyLargeModulesDoNotCollapseToSameVoxel() {
        boolean[][] matrix = new boolean[5][5];
        CameraProfile camera = new CameraProfile(
                new ProjectionMath.Vec3(0, 30, 0),
                new ProjectionMath.Vec3(0, 0, 0),
                new ProjectionMath.Vec3(0, 0, -1),
                60.0, 1000, 1000, 80.0);
        QrTreeBlueprint blueprint = new QrTreeBlueprint(
                "https://example.com", matrix, 1, 5, 5,
                "minecraft:pink_concrete", "minecraft:white_concrete", "minecraft:spruce_log");

        QrTreeLayout.ProjectionLayout layout = QrTreeLayout.project(blueprint, camera);

        assertFalse(layout.hasCollisions());
        assertEquals(25, layout.cells().size());
    }
}
