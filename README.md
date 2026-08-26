# QRCode Tree

Fabric 1.21.1 / Java 21 mod prototype that turns a URL into a three-dimensional
cherry-blossom tree with a QR ground base. The green/white square on the ground
encodes the exact QR matrix, while pink blossom clusters and branch wood rise
above it as a rounded volume. This keeps the reference composition readable from
an isometric view instead of turning the crown into a flat QR platform.
Blueprints can set `"domeDepth": 0` to remove height relief during calibration.

## Development

```text
./gradlew runClient
```

In a dev world, use `/give @s qrcode-tree:tree_generator`, place the block, and enter a URL. The GUI targets the clicked generator through `/qtree createat <x> <y> <z> <url>`. Operators can also use `/qtree create <url>`, `/qtree clear`, `/qtree export`, `/qtree scanview`, and `/qtree import <file.qtree.json>`. `scanview` prints a `/tp` command for the canonical QR camera position.

The `web/` folder contains a browser page for previewing a URL and downloading
the shared `.qtree.json` blueprint. Put that file in the server's `qrcode-tree/`
folder and run `/qtree import <file.qtree.json>`. The mod's `/qtree export`
command writes a single-region `.litematic` file for Litematica workflows.

The in-world builder and Litematica exporter share the same `QrTreeLayout`, so
the ground QR matrix and decorative tree geometry stay aligned. Use `/qtree
scanview` to receive a vertical `/tp` command for inspecting the base from above.
`CameraProfile` and `ProjectionMath` remain available for perspective experiments
and projection validation without changing the deterministic ground layout.
