"use server";

import { v4 as uuidv4 } from "uuid";

import AzureBlobService from "@/common/azureBlobService";
import { serverEnv } from "@/env/server.mjs";
import { requireAdminSession } from "@/server/auth/requireAdmin";
import { validateImageUpload } from "@/server/utils/imageUpload";

/** Store a product image in blob storage. Admin only. */
export const uploadProductImageAction = async (formData: FormData) => {
  try {
    await requireAdminSession();
    const { file, extension } = await validateImageUpload(formData.get("file"));
    const connectionString = serverEnv.SERVER_AZURE_BLOB_CONNECTION_STRING;
    const containerName = serverEnv.AZURE_BLOB_CONTAINER_NAME;

    if (!connectionString) throw new Error("Missing azure blob service url");
    if (!containerName) throw new Error("Missing azure blob container name");

    const blobService = new AzureBlobService(connectionString, containerName);
    const blobName = generateFileName(extension);
    await blobService.uploadFileToBlob(file, blobName);
    return { blobName };
  } catch (error: any) {
    return { error: error?.message };
  }
};

const generateFileName = (extension: string) =>
  `product-${uuidv4()}.${extension}`;
