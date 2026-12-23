const fs = require("fs");
const path = require("path");

let wasmEncoder = null;
try {
    wasmEncoder = require("jpeg-encoder-wasm");
} catch (error) {
    wasmEncoder = null;
}

let jpegJs = null;
try {
    jpegJs = require("jpeg-js");
} catch (error) {
    jpegJs = null;
}

let wasmReady = null;
let cachedRgb = null;

function getRgbBuffer(byteLength) {
    if (!cachedRgb || cachedRgb.length !== byteLength) {
        cachedRgb = Buffer.allocUnsafe(byteLength);
    }
    return cachedRgb;
}

function fillRgb(rgb, bg) {
    if (bg.r === 255 && bg.g === 255 && bg.b === 255) {
        rgb.fill(255);
        return;
    }
    for (let i = 0; i < rgb.length; i += 3) {
        rgb[i] = bg.r;
        rgb[i + 1] = bg.g;
        rgb[i + 2] = bg.b;
    }
}

function copyArgbRow(pixels, srcOffset, rgb, dstOffset, width, bg) {
    for (let x = 0; x < width; x++) {
        const alpha = pixels[srcOffset];
        if (alpha === 255) {
            rgb[dstOffset] = pixels[srcOffset + 1];
            rgb[dstOffset + 1] = pixels[srcOffset + 2];
            rgb[dstOffset + 2] = pixels[srcOffset + 3];
        } else if (alpha === 0) {
            rgb[dstOffset] = bg.r;
            rgb[dstOffset + 1] = bg.g;
            rgb[dstOffset + 2] = bg.b;
        } else {
            const alphaFactor = alpha / 255;
            const inverse = 1 - alphaFactor;
            rgb[dstOffset] = Math.round(pixels[srcOffset + 1] * alphaFactor + bg.r * inverse);
            rgb[dstOffset + 1] = Math.round(pixels[srcOffset + 2] * alphaFactor + bg.g * inverse);
            rgb[dstOffset + 2] = Math.round(pixels[srcOffset + 3] * alphaFactor + bg.b * inverse);
        }
        srcOffset += 4;
        dstOffset += 3;
    }
}

function pixmapToRgb(pixmap, saveSettings) {
    const { width, height, pixels } = pixmap;
    const bytesPerPixel = pixmap.bytesPerPixel || 4;
    const rowBytes = pixmap.rowBytes || (width * bytesPerPixel);
    const { extract, padding, backgroundColor } = saveSettings;
    const bg = backgroundColor || { r: 255, g: 255, b: 255 };

    const targetWidth = extract.width + padding.left + padding.right;
    const targetHeight = extract.height + padding.top + padding.bottom;
    if (targetWidth <= 0 || targetHeight <= 0) {
        throw new Error("目标图像尺寸无效");
    }

    const rgb = getRgbBuffer(targetWidth * targetHeight * 3);
    const copyWidth = Math.min(extract.width, width - extract.x);
    const noPadding = padding.left === 0 && padding.top === 0 && padding.right === 0 && padding.bottom === 0;
    const fullFrame = extract.x === 0
        && extract.y === 0
        && extract.width === width
        && extract.height === height
        && copyWidth === width;

    if (fullFrame && noPadding && bytesPerPixel === 4 && rowBytes === width * 4) {
        copyArgbRow(pixels, 0, rgb, 0, width * height, bg);
        return { data: rgb, width: targetWidth, height: targetHeight };
    }

    fillRgb(rgb, bg);
    if (copyWidth <= 0) {
        return { data: rgb, width: targetWidth, height: targetHeight };
    }

    for (let y = 0; y < extract.height; y++) {
        const targetY = y + padding.top;
        if (targetY < 0 || targetY >= targetHeight) {
            continue;
        }

        const srcY = extract.y + y;
        if (srcY < 0 || srcY >= height) {
            continue;
        }

        if (bytesPerPixel === 4) {
            copyArgbRow(
                pixels,
                srcY * rowBytes + extract.x * 4,
                rgb,
                (targetY * targetWidth + padding.left) * 3,
                copyWidth,
                bg
            );
            continue;
        }

        const srcRowOffset = srcY * rowBytes;
        const targetRowStart = (targetY * targetWidth + padding.left) * 3;
        for (let x = 0; x < copyWidth; x++) {
            const srcOffset = srcRowOffset + (extract.x + x) * bytesPerPixel;
            const targetOffset = targetRowStart + x * 3;
            const alpha = pixels[srcOffset];
            if (alpha === 0) {
                continue;
            }
            let r = pixels[srcOffset + 1];
            let g = pixels[srcOffset + 2];
            let b = pixels[srcOffset + 3];
            if (alpha < 255) {
                const alphaFactor = alpha / 255;
                r = Math.round(r * alphaFactor + bg.r * (1 - alphaFactor));
                g = Math.round(g * alphaFactor + bg.g * (1 - alphaFactor));
                b = Math.round(b * alphaFactor + bg.b * (1 - alphaFactor));
            }
            rgb[targetOffset] = r;
            rgb[targetOffset + 1] = g;
            rgb[targetOffset + 2] = b;
        }
    }

    return { data: rgb, width: targetWidth, height: targetHeight };
}

function rgbToRgba(rgbImage) {
    const rgba = Buffer.alloc(rgbImage.width * rgbImage.height * 4);
    for (let i = 0, j = 0; i < rgbImage.data.length; i += 3, j += 4) {
        rgba[j] = rgbImage.data[i];
        rgba[j + 1] = rgbImage.data[i + 1];
        rgba[j + 2] = rgbImage.data[i + 2];
        rgba[j + 3] = 255;
    }
    return rgba;
}

function ensureWasmReady() {
    if (!wasmEncoder || typeof wasmEncoder.init !== "function") {
        return Promise.resolve();
    }
    if (!wasmReady) {
        wasmReady = wasmEncoder.init();
    }
    return wasmReady;
}

async function encodeJpegBuffer(rgbImage, quality) {
    if (wasmEncoder && typeof wasmEncoder.encodeJpeg === "function") {
        try {
            await ensureWasmReady();
            const encoded = wasmEncoder.encodeJpeg(
                rgbImage.data,
                rgbImage.width,
                rgbImage.height,
                wasmEncoder.WasmColorType.Rgb,
                quality
            );
            return Buffer.from(encoded);
        } catch (error) {
            if (!jpegJs) {
                throw error;
            }
        }
    }

    if (!jpegJs) {
        throw new Error("JPEG encoder is unavailable");
    }

    const encoded = jpegJs.encode({
        data: rgbToRgba(rgbImage),
        width: rgbImage.width,
        height: rgbImage.height,
    }, quality);
    return encoded.data;
}

async function savePixmap(pixmap, filePath, saveSettings) {
    if (!pixmap || !filePath || !saveSettings) {
        throw new Error("缺少必要参数");
    }
    if (!pixmap.pixels || !Buffer.isBuffer(pixmap.pixels)) {
        throw new Error("无效的像素数据");
    }

    saveSettings = {
        format: "jpg",
        quality: 70,
        padding: { left: 0, top: 0, right: 0, bottom: 0 },
        extract: { x: 0, y: 0, width: pixmap.width || 0, height: pixmap.height || 0 },
        backgroundColor: { r: 255, g: 255, b: 255 },
        ...saveSettings,
    };

    const targetDir = path.dirname(filePath);
    if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
    }

    const rgbImage = pixmapToRgb(pixmap, saveSettings);
    const quality = Math.min(Math.max(0, parseInt(saveSettings.quality, 10) || 70), 100);
    const jpeg = await encodeJpegBuffer(rgbImage, quality);
    await fs.promises.writeFile(filePath, jpeg);
    return true;
}

module.exports = savePixmap;
