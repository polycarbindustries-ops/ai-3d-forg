export const JUNGLE_LUDO_ASSET_FILES = Object.freeze({
  lion: "lion.glb",
  snake: "snake.glb",
  monkey: "monkey.glb",
  turtle: "turtle.glb",
  fox: "fox.glb",
  rat: "rat.glb",
  jungle_tree: "jungle_tree.glb",
  wooden_dice: "wooden_dice.glb",
  pedestal: "pedestal.glb"
});

export function resolveJungleLudoAssetUrls({ baseUrl = "/", origin = "https://localhost" } = {}) {
  const base = new URL(baseUrl, origin);
  return Object.freeze(Object.fromEntries(
    Object.entries(JUNGLE_LUDO_ASSET_FILES).map(([kind, filename]) => [
      kind,
      new URL(`assets/jungle-ludo/${filename}`, base).href
    ])
  ));
}
