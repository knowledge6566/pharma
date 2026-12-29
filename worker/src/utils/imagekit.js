const IMAGEKIT_UPLOAD_URL = "https://upload.imagekit.io/api/v1/files/upload";

export async function uploadToImageKit({
  file,
  bytes,
  fileName,
  folder,
  env
}) {
  if (!env.IMAGEKIT_PRIVATE_KEY) {
    throw new Error("ImageKit private key is not configured.");
  }

  const formData = new FormData();
  formData.append(
    "file",
    new Blob([bytes], { type: file.type }),
    fileName
  );
  formData.append("fileName", fileName);
  formData.append("folder", folder);

  const authorization = btoa(`${env.IMAGEKIT_PRIVATE_KEY}:`);

  const response = await fetch(IMAGEKIT_UPLOAD_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${authorization}`
    },
    body: formData
  });

  const result = await response.json();

  if (!response.ok || !result.url) {
    console.error("ImageKit upload failed:", result);
    throw new Error("ImageKit image upload failed.");
  }

  return {
    url: result.url,
    fileId: result.fileId
  };
}
