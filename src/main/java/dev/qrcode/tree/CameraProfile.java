package dev.qrcode.tree;

import java.util.Objects;

/**
 * Immutable camera contract used when laying out and validating a projected QR
 * canopy. Coordinates are Minecraft world coordinates in block units.
 */
public record CameraProfile(
        ProjectionMath.Vec3 position,
        ProjectionMath.Vec3 target,
        ProjectionMath.Vec3 worldUp,
        double verticalFovDegrees,
        int viewportWidth,
        int viewportHeight,
        double modulePixels
) {
    public CameraProfile {
        Objects.requireNonNull(position, "position");
        Objects.requireNonNull(target, "target");
        Objects.requireNonNull(worldUp, "worldUp");
        if (!position.isFinite() || !target.isFinite() || !worldUp.isFinite()) {
            throw new IllegalArgumentException("Camera vectors must be finite");
        }
        if (position.subtract(target).lengthSquared() < 1.0e-9) {
            throw new IllegalArgumentException("Camera position and target must differ");
        }
        if (!(verticalFovDegrees > 0.0 && verticalFovDegrees < 180.0)) {
            throw new IllegalArgumentException("verticalFovDegrees must be between 0 and 180");
        }
        if (viewportWidth <= 0 || viewportHeight <= 0) {
            throw new IllegalArgumentException("Viewport dimensions must be positive");
        }
        if (!(modulePixels > 0.0) || !Double.isFinite(modulePixels)) {
            throw new IllegalArgumentException("modulePixels must be finite and positive");
        }

        ProjectionMath.Vec3 forward = target.subtract(position).normalize();
        if (forward.cross(worldUp).lengthSquared() < 1.0e-9) {
            throw new IllegalArgumentException("worldUp must not be parallel to the view direction");
        }
    }

    public ProjectionMath.Vec3 forward() {
        return target.subtract(position).normalize();
    }

    /** Camera-right in a right-handed Minecraft world. */
    public ProjectionMath.Vec3 right() {
        return forward().cross(worldUp).normalize();
    }

    public ProjectionMath.Vec3 up() {
        return right().cross(forward()).normalize();
    }

    /** Focal length in pixels for the vertical field of view. */
    public double focalLengthPixels() {
        return viewportHeight / (2.0 * Math.tan(Math.toRadians(verticalFovDegrees) / 2.0));
    }
}
