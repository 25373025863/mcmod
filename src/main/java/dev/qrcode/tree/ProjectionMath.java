package dev.qrcode.tree;

import java.util.Objects;

/** Pure projection helpers; deliberately independent of Minecraft classes. */
public final class ProjectionMath {
    private static final double EPSILON = 1.0e-9;

    private ProjectionMath() {
    }

    /** Project a world point into viewport pixels. The y pixel axis points down. */
    public static ScreenPoint project(CameraProfile camera, Vec3 world) {
        Objects.requireNonNull(camera, "camera");
        Objects.requireNonNull(world, "world");
        Vec3 relative = world.subtract(camera.position());
        double depth = relative.dot(camera.forward());
        if (depth <= EPSILON) {
            return new ScreenPoint(Double.NaN, Double.NaN, depth, false);
        }
        double focal = camera.focalLengthPixels();
        double screenX = camera.viewportWidth() / 2.0
                + focal * relative.dot(camera.right()) / depth;
        double screenY = camera.viewportHeight() / 2.0
                - focal * relative.dot(camera.up()) / depth;
        boolean visible = screenX >= 0.0 && screenX < camera.viewportWidth()
                && screenY >= 0.0 && screenY < camera.viewportHeight();
        return new ScreenPoint(screenX, screenY, depth, visible);
    }

    /** Return a normalized world-space ray through a viewport pixel. */
    public static Vec3 rayThroughPixel(CameraProfile camera, double pixelX, double pixelY) {
        Objects.requireNonNull(camera, "camera");
        double focal = camera.focalLengthPixels();
        double cameraX = (pixelX - camera.viewportWidth() / 2.0) / focal;
        double cameraY = -(pixelY - camera.viewportHeight() / 2.0) / focal;
        return camera.forward()
                .add(camera.right().multiply(cameraX))
                .add(camera.up().multiply(cameraY))
                .normalize();
    }

    /**
     * Intersect a ray from the camera with a plane. A null result means the
     * plane is parallel to the ray or lies behind the camera.
     */
    public static Vec3 intersectPlane(CameraProfile camera, Vec3 rayDirection,
                                      Vec3 planePoint, Vec3 planeNormal) {
        Objects.requireNonNull(camera, "camera");
        Objects.requireNonNull(rayDirection, "rayDirection");
        Objects.requireNonNull(planePoint, "planePoint");
        Objects.requireNonNull(planeNormal, "planeNormal");
        Vec3 normal = planeNormal.normalize();
        double denominator = rayDirection.dot(normal);
        if (Math.abs(denominator) < EPSILON) return null;
        double distance = planePoint.subtract(camera.position()).dot(normal) / denominator;
        if (distance <= EPSILON) return null;
        return camera.position().add(rayDirection.multiply(distance));
    }

    /**
     * Compute the world point for a QR module center. The target is the center
     * of the QR plane, and modulePixels controls the desired projected module
     * size. This is a perspective-aware layout; the plane itself is oriented
     * perpendicular to the camera's view direction.
     */
    public static Vec3 qrModuleCenter(CameraProfile camera, int size, int row, int column) {
        if (size <= 0 || row < 0 || row >= size || column < 0 || column >= size) {
            throw new IllegalArgumentException("Invalid QR module coordinate");
        }
        double center = (size - 1) / 2.0;
        double pixelX = camera.viewportWidth() / 2.0 + (column - center) * camera.modulePixels();
        double pixelY = camera.viewportHeight() / 2.0 + (row - center) * camera.modulePixels();
        Vec3 ray = rayThroughPixel(camera, pixelX, pixelY);
        Vec3 result = intersectPlane(camera, ray, camera.target(), camera.forward());
        if (result == null) {
            throw new IllegalArgumentException("QR plane is not visible from camera");
        }
        return result;
    }

    /** Round a floating-point point to the nearest Minecraft voxel coordinate. */
    public static Voxel nearestVoxel(Vec3 point) {
        Objects.requireNonNull(point, "point");
        return new Voxel(Math.toIntExact(Math.round(point.x())),
                Math.toIntExact(Math.round(point.y())),
                Math.toIntExact(Math.round(point.z())));
    }

    public record Vec3(double x, double y, double z) {
        public boolean isFinite() {
            return Double.isFinite(x) && Double.isFinite(y) && Double.isFinite(z);
        }

        public Vec3 add(Vec3 other) {
            return new Vec3(x + other.x, y + other.y, z + other.z);
        }

        public Vec3 subtract(Vec3 other) {
            return new Vec3(x - other.x, y - other.y, z - other.z);
        }

        public Vec3 multiply(double scalar) {
            return new Vec3(x * scalar, y * scalar, z * scalar);
        }

        public double dot(Vec3 other) {
            return x * other.x + y * other.y + z * other.z;
        }

        public Vec3 cross(Vec3 other) {
            return new Vec3(y * other.z - z * other.y,
                    z * other.x - x * other.z,
                    x * other.y - y * other.x);
        }

        public double lengthSquared() {
            return dot(this);
        }

        public Vec3 normalize() {
            double length = Math.sqrt(lengthSquared());
            if (!(length > EPSILON) || !Double.isFinite(length)) {
                throw new IllegalArgumentException("Cannot normalize a zero or non-finite vector");
            }
            return multiply(1.0 / length);
        }
    }

    public record Voxel(int x, int y, int z) {
        public Voxel add(Voxel other) {
            return new Voxel(x + other.x, y + other.y, z + other.z);
        }
    }

    public record ScreenPoint(double x, double y, double depth, boolean visible) {
    }
}
