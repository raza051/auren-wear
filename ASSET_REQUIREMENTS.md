# AUREN WEAR V2 asset requirements

The V1 parking-garage hero was a single image with its model on the right. The V1 catalogue photos used similar mid-grey studio framing, and several homepage sections reused them. V2 uses separate campaign environment and model layers, dark studio assets restricted to product merchandising, distinct images for each of the five campaign collections, and a separate After Hours portrait.

## Shipped assets

Assets are local in `public/media/v2/`. The V2 imagery is original generated campaign art and representative demo product imagery.

| Filename | Pixel dimensions | Background |
| --- | --- | --- |
| hero-stage.webp | 1800 × 1200 | Opaque |
| hero-stage-960.webp | 960 × 640 | Opaque |
| hero-figure.webp | 820 × 1230 | Transparent alpha |
| hero-figure-440.webp | 440 × 660 | Transparent alpha |
| studio-obsidian.webp | 512 × 512 | Opaque dark charcoal |
| studio-stone.webp | 512 × 512 | Opaque dark charcoal |
| studio-bone.webp | 512 × 512 | Opaque dark charcoal |
| studio-graphite.webp | 512 × 512 | Opaque dark charcoal |
| studio-olive.webp | 512 × 512 | Opaque dark charcoal |
| studio-sand.webp | 512 × 512 | Opaque dark charcoal |
| study-obsidian.webp | 720 × 720 | Transparent alpha |
| study-graphite.webp | 720 × 720 | Transparent alpha |
| field-oversized.webp | 512 × 512 | Opaque |
| field-essentials.webp | 512 × 512 | Opaque |
| field-zip-up.webp | 512 × 512 | Opaque |
| field-graphic.webp | 512 × 512 | Opaque |
| field-limited.webp | 512 × 512 | Opaque |
| field-ivory.webp | 512 × 512 | Opaque |
| after-hours.webp | 1360 × 907 | Opaque |
| grain.webp | 128 × 128 | Transparent alpha tile |

## Missing production imagery

The garment study uses two photographs with transparent backgrounds. A genuine interactive garment model and matched SKU photography are still needed for production.

| Exact delivery filename | Source dimensions or format | Background | Production brief |
| --- | --- | --- | --- |
| auren-01-obsidian-front.webp | 1600 × 1600 | Opaque charcoal | Photograph the exact obsidian Auren 01 on a ghost mannequin, straight-on at chest-height, with a soft neutral edge light and clearly readable pocket seams. |
| auren-01-obsidian-back.webp | 1600 × 1600 | Opaque charcoal | Turn the same garment to its actual rear view. Match lens, styling, folds, framing, color, scale, and light. |
| auren-01-graphite-front.webp | 1600 × 1600 | Opaque charcoal | Photograph the exact graphite Auren 01 under the same lighting and show the tonal difference from obsidian. |
| auren-01-graphite-back.webp | 1600 × 1600 | Opaque charcoal | Photograph the actual graphite back with matching drape and camera framing. |
| auren-01-fleece-macro.webp | 1200 × 1200 | Opaque, edge-to-edge textile | Capture actual fleece weave, ribbing and seam detail against neutral dark lighting. Use a focus stack if needed. |
| auren-01.glb | glTF binary, centered and in metres | No environment geometry or baked backdrop | Scan or build the actual hood and garment mesh. Include complete front, back, hems and lining geometry, UVs, and separately mapped obsidian and graphite materials. Use 2048 × 2048 maps or smaller with physically based roughness and normals. Verify the silhouette at all angles. |

The generated editorial images are illustrative. Before a live release, capture a consistent front, back, on-body, and detail set for every actual SKU and verify visual claims against the sample garments.
