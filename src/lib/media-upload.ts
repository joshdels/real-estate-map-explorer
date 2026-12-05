function apiUrl(): string {
  const value = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (!value) throw new Error("The Django API is not configured for image uploads.");
  return value;
}

async function uploadPropertyImage(file: File): Promise<string> {
  const form = new FormData();
  form.append("image", file);
  const response = await fetch(`${apiUrl()}/api/v1/media/images`, {
    method: "POST",
    credentials: "include",
    body: form,
  });
  if (!response.ok) {
    let message = `Image upload failed (${response.status}).`;
    try {
      const body = (await response.json()) as { image?: string[]; detail?: string };
      message = body.image?.[0] ?? body.detail ?? message;
    } catch {
      // Keep the status-based fallback when the API did not return JSON.
    }
    throw new Error(message);
  }
  const body = (await response.json()) as { url?: unknown };
  if (typeof body.url !== "string") throw new Error("The image upload did not return a URL.");
  return body.url;
}

export async function uploadPropertyImages(files: File[]): Promise<string[]> {
  const urls: string[] = [];
  for (const file of files) urls.push(await uploadPropertyImage(file));
  return urls;
}
