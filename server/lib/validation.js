import { Buffer } from "node:buffer";

export const MAX_IMAGE_SIZE = 7 * 1024 * 1024;

export function parseImageBlob(body) {
  const imageDataUrl = body?.image;
  if (typeof imageDataUrl !== "string") {
    return { error: "Please upload a valid image." };
  }

  const match = imageDataUrl.match(
    /^data:(image\\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/
  );
  if (!match) {
    return { error: "Only PNG, JPEG and WEBP images are supported." };
  }

  const mimeType = match[1];
  const imageBuffer = Buffer.from(match[2], "base64");
  if (!imageBuffer.length || imageBuffer.length > MAX_IMAGE_SIZE) {
    return { error: "Image must be smaller than 7 MB." };
  }

  return { blob: new Blob([imageBuffer], { type: mimeType }) };
}

export function isQuotaOrSwitchableError(errorMessage = "") {
  const msg = String(errorMessage).toLowerCase();
  return (
    msg.includes("zerogpu") ||
    msg.includes("quota") ||
    msg.includes("runs limit") ||
    msg.includes("rate limit") ||
    msg.includes("too many requests")
  );
}

export function isValidGlbBuffer(buffer) {
  return (
    Buffer.isBuffer(buffer) &&
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "glTF"
  );
}
