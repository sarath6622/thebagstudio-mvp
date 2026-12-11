import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { MAX_UPLOAD_BYTES, UploadError, processImage, sniffImageType } from "./image-process";

const solid = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: "#c33" } });

describe("sniffImageType", () => {
  it("knows JPEG, PNG and WebP by their first bytes", async () => {
    expect(sniffImageType(await solid(4, 4).jpeg().toBuffer())).toBe("jpeg");
    expect(sniffImageType(await solid(4, 4).png().toBuffer())).toBe("png");
    expect(sniffImageType(await solid(4, 4).webp().toBuffer())).toBe("webp");
  });
  it("refuses everything else, whatever it's called", async () => {
    expect(sniffImageType(new TextEncoder().encode("<html><script>alert(1)</script>"))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode("GIF89a......"))).toBeNull();
    expect(sniffImageType(await solid(4, 4).gif().toBuffer())).toBeNull();
    expect(sniffImageType(new Uint8Array([0xff, 0xd8]))).toBeNull(); // too short
  });
});

describe("processImage", () => {
  it("re-encodes to WebP and drops EXIF, including GPS", async () => {
    const withGps = await solid(64, 48)
      .withExif({ IFD0: { Make: "PhoneCo", Model: "X1" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "9/1 29/1 0/1" } })
      .jpeg()
      .toBuffer();
    expect((await sharp(withGps).metadata()).exif).toBeDefined(); // the test file really has EXIF
    const out = await processImage(withGps);
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect(meta.icc).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
  });

  it("turns photos upright using the camera orientation before dropping it", async () => {
    const sideways = await solid(80, 40).withMetadata({ orientation: 6 }).jpeg().toBuffer(); // 6 = rotate 90°
    const meta = await sharp(await processImage(sideways)).metadata();
    expect([meta.width, meta.height]).toEqual([40, 80]);
    expect(meta.orientation).toBeUndefined();
  });

  it("shrinks big photos to 2000 px on the long side, never enlarges small ones", async () => {
    const big = await sharp(await processImage(await solid(3000, 1500).jpeg().toBuffer())).metadata();
    expect([big.width, big.height]).toEqual([2000, 1000]);
    const small = await sharp(await processImage(await solid(300, 200).png().toBuffer())).metadata();
    expect([small.width, small.height]).toEqual([300, 200]);
  });

  it("refuses non-images, disguised files, broken images and oversized files", async () => {
    await expect(processImage(new TextEncoder().encode("<svg onload=alert(1)>"))).rejects.toThrow(UploadError);
    const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    await expect(processImage(fakePng)).rejects.toThrow("couldn't be read");
    await expect(processImage(new Uint8Array(MAX_UPLOAD_BYTES + 1))).rejects.toThrow("under 4 MB");
  });

  it("refuses decompression bombs (huge pixel counts in a small file)", async () => {
    const bomb = await solid(9000, 9000).png({ compressionLevel: 9 }).toBuffer();
    expect(bomb.byteLength).toBeLessThan(MAX_UPLOAD_BYTES);
    await expect(processImage(bomb)).rejects.toThrow(UploadError);
  });

  it("an HTML payload appended to a real JPEG doesn't survive", async () => {
    const jpeg = await solid(16, 16).jpeg().toBuffer();
    const polyglot = Buffer.concat([jpeg, Buffer.from("<html><script>alert(document.cookie)</script></html>")]);
    const out = await processImage(polyglot);
    expect(out.toString("latin1")).not.toContain("<script>");
  });
});
