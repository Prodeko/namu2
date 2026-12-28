import { ValueError } from "@/server/exceptions/exception";

/** Matches Next's default request limit for server actions (1 MB). */
export const MAX_IMAGE_BYTES = 1024 * 1024;

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end));

/** Identify an image from its leading bytes; the client's type is not trusted. */
const detectImageType = (bytes: Uint8Array) => {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mime: "image/jpeg", extension: "jpeg" };
  }
  if (bytes[0] === 0x89 && ascii(bytes, 1, 8) === "PNG\r\n\x1a\n") {
    return { mime: "image/png", extension: "png" };
  }
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WEBP") {
    return { mime: "image/webp", extension: "webp" };
  }
  return undefined;
};

/**
 * Check an uploaded product image and return it with its real content type,
 * or throw a `ValueError` whose message can be shown to the user.
 */
export const validateImageUpload = async (upload: unknown) => {
  if (!(upload instanceof File) || upload.size === 0) {
    throw new ValueError({
      cause: "missing_value",
      message: "Image file is missing",
    });
  }
  if (upload.size > MAX_IMAGE_BYTES) {
    throw new ValueError({
      cause: "invalid_value",
      message: "Image must be at most 1 MB",
    });
  }
  const bytes = new Uint8Array(await upload.arrayBuffer());
  const type = detectImageType(bytes);
  if (!type) {
    throw new ValueError({
      cause: "invalid_value",
      message: "Image must be a JPEG, PNG or WebP file",
    });
  }
  return {
    file: new File([bytes], `upload.${type.extension}`, { type: type.mime }),
    extension: type.extension,
  };
};
