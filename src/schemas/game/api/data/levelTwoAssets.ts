import { z } from "zod"

const PercentageSchema = z.number().finite().min(0).max(100)

const LevelTwoAssetKindSchema = z.enum([
  "tree",
  "dog",
  "grabber",
  "ornament_standard",
  "ornament_expensive",
])

const LevelTwoSpriteFormatSchema = z.enum([
  "animated_webp",
  "gif",
  "png",
  "svg",
])

const LevelTwoSpriteAnchorSchema = z.enum(["bottom_center", "center"])

const LevelTwoTrimInsetsSchema = z
  .object({
    top: PercentageSchema,
    right: PercentageSchema,
    bottom: PercentageSchema,
    left: PercentageSchema,
  })
  .strict()
  .superRefine((insets, context) => {
    if (insets.left + insets.right >= 100) {
      context.addIssue({
        code: "custom",
        message: "left and right trim insets must total less than 100",
        path: ["left"],
      })
    }
    if (insets.top + insets.bottom >= 100) {
      context.addIssue({
        code: "custom",
        message: "top and bottom trim insets must total less than 100",
        path: ["top"],
      })
    }
  })

const LevelTwoSpriteDimensionsSchema = z
  .object({
    authoringWidthPx: z.number().int().positive(),
    authoringHeightPx: z.number().int().positive(),
    laneWidthPct: PercentageSchema,
    maxLaneHeightPct: PercentageSchema,
    maxFileSizeKb: z.number().int().positive(),
  })
  .strict()

const LevelTwoSpriteDescriptorSchema = z
  .object({
    assetKey: z.string().min(1),
    kind: LevelTwoAssetKindSchema,
    format: LevelTwoSpriteFormatSchema,
    anchor: LevelTwoSpriteAnchorSchema,
    dimensions: LevelTwoSpriteDimensionsSchema,
    trimInsets: LevelTwoTrimInsetsSchema,
    src: z.string().startsWith("/"),
  })
  .strict()

export const LevelTwoAssetManifestSchema = z
  .object({
    assets: z.array(LevelTwoSpriteDescriptorSchema),
  })
  .strict()
