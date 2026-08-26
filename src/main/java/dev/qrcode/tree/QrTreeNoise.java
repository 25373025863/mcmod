package dev.qrcode.tree;

final class QrTreeNoise {
    private QrTreeNoise() {
    }

    static int voxelNoise(int x, int z, int size) {
        int value = x * 73428767 ^ z * 912931 ^ size * 31;
        value ^= value >>> 13;
        value *= 1274126177;
        return value & 0x7fffffff;
    }
}
