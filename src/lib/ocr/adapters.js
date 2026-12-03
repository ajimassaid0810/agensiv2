import sharp from "sharp";
import jsQR from "jsqr";
import { createWorker } from "tesseract.js";

let warmTesseractPromise = null;

async function getWarmTesseractWorker() {
  if (!warmTesseractPromise) {
    warmTesseractPromise = createWorker("eng").catch((err) => {
      warmTesseractPromise = null;
      throw err;
    });
  }
  return warmTesseractPromise;
}

/**
 * Fast-path digital PDF text extraction without rasterization or paid OCR calls.
 */
export async function extractPdfDigitalText(buffer) {
  try {
    const mod = await import("pdf-parse/lib/pdf-parse.js");
    const pdfParse = mod.default || mod;
    const result = await pdfParse(buffer);
    const text = String(result?.text || "").trim();
    return {
      text,
      isDigitalText: text.length >= 60,
      numPages: result?.numpages || 1
    };
  } catch (err) {
    console.warn("Digital PDF parse warning:", err?.message);
    return { text: "", isDigitalText: false, numPages: 0 };
  }
}

/**
 * Optimize phone/scanner images for OCR and QR detection:
 * - Auto-rotate via EXIF orientation
 * - Resize to optimal width (1600px–2000px)
 * - Produce high-contrast grayscale sharpened buffer for Tesseract
 * - Produce raw RGBA pixels for jsQR
 */
export async function preprocessImageForOcr(buffer) {
  const base = sharp(buffer, { failOn: "none" }).rotate();
  const meta = await base.metadata();
  const targetWidth = meta.width && meta.width < 1600 ? 1600 : Math.min(meta.width || 1800, 2000);

  const normalizedBuffer = await sharp(buffer, { failOn: "none" })
    .rotate()
    .resize({ width: targetWidth, withoutEnlargement: false })
    .jpeg({ quality: 90 })
    .toBuffer();

  const enhancedForTesseract = await sharp(normalizedBuffer)
    .grayscale()
    .normalize()
    .sharpen()
    .png()
    .toBuffer();

  const qrData = await sharp(normalizedBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  return {
    normalizedBuffer,
    enhancedForTesseract,
    qrRgba: qrData.data,
    qrWidth: qrData.info.width,
    qrHeight: qrData.info.height
  };
}

export function scanQrFromRgba(rgbaData, width, height) {
  try {
    const code = jsQR(new Uint8ClampedArray(rgbaData), width, height);
    return code?.data || null;
  } catch {
    return null;
  }
}

/**
 * Structured Vision OCR via Gemini or OpenAI when API keys are configured.
 */
export async function runVisionAiOcr(imageBuffer, mimeType, docTypeHint) {
  const providerPref = (process.env.OCR_PROVIDER || "auto").toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  const prompt = `Ekstrak data sertifikat/dokumen pelaut berikut (jenis perkiraan: ${
    docTypeHint || "Dokumen Pelaut"
  }). Jawab HANYA JSON valid tanpa markdown dengan key persis:
{
  "holderName": string|null,
  "docNumber": string|null,
  "issueDate": "YYYY-MM-DD"|null,
  "expiryDate": "YYYY-MM-DD"|null,
  "issuingAuthority": string|null,
  "rawText": string,
  "confidence": number
}`;

  const base64 = imageBuffer.toString("base64");

  if (geminiKey && (providerPref === "auto" || providerPref === "gemini")) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType || "image/jpeg", data: base64 } }
              ]
            }
          ],
          generationConfig: { responseMimeType: "application/json", temperature: 0 }
        })
      }
    );
    if (res.ok) {
      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (text) {
        return { engine: "VISION_GEMINI", ...JSON.parse(text) };
      }
    }
  }

  if (openaiKey && (providerPref === "auto" || providerPref === "openai")) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              {
                type: "image_url",
                image_url: { url: `data:${mimeType || "image/jpeg"};base64,${base64}` }
              }
            ]
          }
        ]
      })
    });
    if (res.ok) {
      const json = await res.json();
      const content = json?.choices?.[0]?.message?.content;
      if (content) {
        return { engine: "VISION_OPENAI", ...JSON.parse(content) };
      }
    }
  }

  return null;
}

export async function runLocalTesseractOcr(preprocessedPngBuffer) {
  try {
    const worker = await getWarmTesseractWorker();
    const result = await worker.recognize(preprocessedPngBuffer);
    return {
      engine: "TESSERACT_LOCAL",
      rawText: String(result?.data?.text || ""),
      confidence: result?.data?.confidence ? Number((result.data.confidence / 100).toFixed(2)) : 0.5
    };
  } catch (err) {
    console.warn("Tesseract OCR error:", err?.message);
    return {
      engine: "TESSERACT_FALLBACK_EMPTY",
      rawText: "",
      confidence: 0.2
    };
  }
}

