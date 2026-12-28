export type DetectedFileType = {
  ext: string;
  mime: string;
};

export type SupportedMediaFormat = {
  mediaType: "image" | "video";
  mimeType: string;
  detectedExtensions: string[];
  detectedMimes: string[];
};

const formats: Record<string, SupportedMediaFormat> = {
  jpg: {
    mediaType: "image",
    mimeType: "image/jpeg",
    detectedExtensions: ["jpg", "jpeg"],
    detectedMimes: ["image/jpeg"],
  },
  jpeg: {
    mediaType: "image",
    mimeType: "image/jpeg",
    detectedExtensions: ["jpg", "jpeg"],
    detectedMimes: ["image/jpeg"],
  },
  png: {
    mediaType: "image",
    mimeType: "image/png",
    detectedExtensions: ["png"],
    detectedMimes: ["image/png"],
  },
  webp: {
    mediaType: "image",
    mimeType: "image/webp",
    detectedExtensions: ["webp"],
    detectedMimes: ["image/webp"],
  },
  heic: {
    mediaType: "image",
    mimeType: "image/heic",
    detectedExtensions: ["heic", "heif"],
    detectedMimes: ["image/heic", "image/heif", "image/heic-sequence"],
  },
  mp4: {
    mediaType: "video",
    mimeType: "video/mp4",
    detectedExtensions: ["mp4"],
    detectedMimes: ["video/mp4"],
  },
  mov: {
    mediaType: "video",
    mimeType: "video/quicktime",
    detectedExtensions: ["mov"],
    detectedMimes: ["video/quicktime"],
  },
  webm: {
    mediaType: "video",
    mimeType: "video/webm",
    detectedExtensions: ["webm"],
    detectedMimes: ["video/webm"],
  },
};

export function matchSupportedMediaFormat(
  filename: string,
  detected: DetectedFileType | undefined,
  declaredMime?: string,
) {
  const extension = filename.split(".").pop()?.toLowerCase();
  const format = extension ? formats[extension] : undefined;
  if (
    !format ||
    !detected ||
    !format.detectedExtensions.includes(detected.ext.toLowerCase()) ||
    !format.detectedMimes.includes(detected.mime.toLowerCase())
  ) {
    return undefined;
  }

  const normalizedDeclaredMime = declaredMime?.toLowerCase();
  if (
    normalizedDeclaredMime &&
    normalizedDeclaredMime !== "application/octet-stream" &&
    !format.detectedMimes.includes(normalizedDeclaredMime)
  ) {
    return undefined;
  }

  return format;
}
