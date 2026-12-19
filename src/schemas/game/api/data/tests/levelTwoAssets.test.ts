import { describe, expect, it } from "vitest"
import { LevelTwoAssetManifestSchema } from "@/schemas/game/api/data/levelTwoAssets"
import { LEVEL_TWO_ASSET_MANIFEST } from "@/game/ui/components/levelTwo/levelTwoAssetManifest"

const TEST_FIXTURES = {
  manifest: {
    assets: [
      {
        assetKey: "tree-bare",
        kind: "tree",
        format: "png",
        anchor: "bottom_center",
        dimensions: {
          authoringWidthPx: 145,
          authoringHeightPx: 240,
          laneWidthPct: 20,
          maxLaneHeightPct: 48,
          maxFileSizeKb: 64,
        },
        trimInsets: { top: 0, right: 0, bottom: 0, left: 0 },
        src: "/level-two/tree-bare.png",
      },
    ],
  },
}

describe("LevelTwoAssetManifestSchema", () => {
  it("accepts a valid Level Two asset manifest", () => {
    expect(
      LevelTwoAssetManifestSchema.safeParse(TEST_FIXTURES.manifest).success
    ).toBe(true)
  })

  it("includes both preprocessed tackled animations in the manifest", () => {
    expect(
      LevelTwoAssetManifestSchema.safeParse(LEVEL_TWO_ASSET_MANIFEST).success
    ).toBe(true)
    expect(
      LEVEL_TWO_ASSET_MANIFEST.assets
        .filter((asset) => asset.assetKey.endsWith("-tackled"))
        .map((asset) => asset.src)
    ).toEqual([
      "/level-two/tree-bare-tackled.gif",
      "/level-two/tree-decorated-tackled.gif",
    ])
  })

  it("rejects trim insets that cover the full horizontal subject", () => {
    const invalid = {
      ...TEST_FIXTURES.manifest,
      assets: TEST_FIXTURES.manifest.assets.map((asset) => ({
        ...asset,
        trimInsets: { top: 0, right: 60, bottom: 0, left: 50 },
      })),
    }

    expect(LevelTwoAssetManifestSchema.safeParse(invalid).success).toBe(false)
  })
})
