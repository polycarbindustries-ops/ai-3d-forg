export const JUNGLE_LUDO_ASSETS = Object.freeze([
  { id: "lion", name: "Lion", file: "lion.glb", sizeBytes: 62588, gitBlobSha: "a78f6bcf688bf211b5715118e19cde240cf38ade" },
  { id: "snake", name: "Snake", file: "snake.glb", sizeBytes: 72776, gitBlobSha: "3a14eaf1d5ddaec3acd281a6d90589b784074ca8" },
  { id: "monkey", name: "Monkey", file: "monkey.glb", sizeBytes: 62416, gitBlobSha: "0c3f5fcf216934680e5fbfee64598f2c519fca49" },
  { id: "turtle", name: "Turtle", file: "turtle.glb", sizeBytes: 82860, gitBlobSha: "aee607cbbc7734cc4a12b681a437abd2c2470f92" },
  { id: "fox", name: "Fox", file: "fox.glb", sizeBytes: 46632, gitBlobSha: "8b2a23fcce445465a357b113cc1b7a84488029c4" },
  { id: "rat", name: "Rat", file: "rat.glb", sizeBytes: 62412, gitBlobSha: "121470b1594f127c8bdfddcfa60ade856aadbd77" },
  { id: "jungle_tree", name: "Jungle Tree", file: "jungle_tree.glb", sizeBytes: 10804, gitBlobSha: "a056ef5247774a98d79b079ef20e5576eeb1b5a2" },
  { id: "wooden_dice", name: "Wooden Dice", file: "wooden_dice.glb", sizeBytes: 63244, gitBlobSha: "d558235c50248245bc72d9a6819581c1a6ef7b7e" },
  { id: "pedestal", name: "Pedestal", file: "pedestal.glb", sizeBytes: 22528, gitBlobSha: "a72ea14b45990559a74b492ff72ab2322984968c" }
]);

export function formatAssetSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "Unknown size";
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

export function createGalleryManifest(assets = JUNGLE_LUDO_ASSETS) {
  return assets.map(asset => ({
    ...asset,
    url: `./assets/jungle-ludo/${encodeURIComponent(asset.file)}`,
    sizeLabel: formatAssetSize(asset.sizeBytes)
  }));
}

export function mountStudioAssetGallery(doc = globalThis.document) {
  if (!doc?.querySelector || doc.getElementById("titanAssetGallery")) return null;
  const main = doc.querySelector(".main-content");
  if (!main) return null;

  const section = doc.createElement("section");
  section.id = "titanAssetGallery";
  section.className = "card titan-asset-gallery";
  section.setAttribute("aria-labelledby", "titanAssetGalleryTitle");
  section.innerHTML = `
    <div class="titan-gallery-heading">
      <div><span class="titan-dashboard-kicker">VERIFIED LOCAL ASSETS</span><h2 id="titanAssetGalleryTitle">3D Studio Asset Gallery</h2><p>Preview or download the nine checked Jungle Ludo GLB files. No provider call is used.</p></div>
      <span class="titan-live-pill">9 GLB assets</span>
    </div>
    <div class="titan-asset-grid" id="titanAssetGrid"></div>
    <p class="titan-gallery-status" id="titanGalleryStatus" aria-live="polite">Ready · local repository assets</p>`;
  const grid = section.querySelector("#titanAssetGrid");

  for (const asset of createGalleryManifest()) {
    const card = doc.createElement("article");
    card.className = "titan-asset-card";
    const title = doc.createElement("h3");
    title.textContent = asset.name;
    const metadata = doc.createElement("p");
    metadata.textContent = `${asset.file} · ${asset.sizeLabel}`;
    const actions = doc.createElement("div");
    actions.className = "titan-asset-actions";
    const preview = doc.createElement("button");
    preview.type = "button";
    preview.textContent = "Preview";
    preview.addEventListener("click", async () => {
      const status = section.querySelector("#titanGalleryStatus");
      const viewerSection = doc.querySelector(".viewer-section");
      try {
        if (typeof globalThis.__titanInitViewer === "function") globalThis.__titanInitViewer();
        if (!globalThis.titanViewer?.loadModel) throw new Error("3D viewer is not ready yet.");
        status.textContent = `Loading ${asset.name}…`;
        await globalThis.titanViewer.loadModel(asset.url);
        viewerSection?.classList.remove("hidden");
        globalThis.titanDownloadModel?.(asset.url, asset.file, false);
        status.textContent = `${asset.name} preview loaded.`;
        viewerSection?.scrollIntoView?.({ behavior: "smooth", block: "start" });
      } catch (error) {
        status.textContent = `Preview unavailable: ${error?.message || "model could not be loaded"}`;
      }
    });
    const download = doc.createElement("a");
    download.href = asset.url;
    download.download = asset.file;
    download.textContent = "Download GLB";
    download.setAttribute("aria-label", `Download ${asset.name} GLB`);
    actions.append(preview, download);
    card.append(title, metadata, actions);
    grid.append(card);
  }

  const anchor = doc.querySelector(".viewer-section");
  if (anchor?.parentNode === main) main.insertBefore(section, anchor);
  else main.append(section);
  return section;
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => mountStudioAssetGallery(), { once: true });
  else mountStudioAssetGallery();
}
