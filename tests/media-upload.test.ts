import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uploadPropertyImages } from "@/lib/media-upload";

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:8000"));
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("property image uploads", () => {
  it("uploads each image with credentials and returns its URL", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ url: "http://localhost:8000/media/property-media/one.jpg" }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ url: "http://localhost:8000/media/property-media/two.webp" }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);

    const urls = await uploadPropertyImages([
      new File(["one"], "one.jpg", { type: "image/jpeg" }),
      new File(["two"], "two.webp", { type: "image/webp" }),
    ]);

    expect(urls).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "POST", credentials: "include" });
    expect(fetchMock.mock.calls[0][1]?.body).toBeInstanceOf(FormData);
  });

  it("shows the API image validation message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ image: ["Upload a JPEG, PNG, or WebP image."] }), { status: 400 })));

    await expect(uploadPropertyImages([new File(["bad"], "bad.txt")])).rejects.toThrow("Upload a JPEG, PNG, or WebP image.");
  });
});
