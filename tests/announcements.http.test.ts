import { readdir, unlink } from "node:fs/promises";
import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import app from "../app.ts";
import logger from "../src/logger.ts";
import { createTokenPair } from "../src/services/auth.service.ts";

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  create: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
}));

vi.mock("cloudinary", () => ({
  v2: {
    config: vi.fn(),
    uploader: { upload: mocks.upload },
  },
}));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  return { ...actual, unlink: vi.fn(actual.unlink) };
});

vi.mock("../prisma/client.ts", () => ({
  default: {
    announcement: {
      create: mocks.create,
      findUnique: mocks.findUnique,
      update: mocks.update,
    },
  },
}));

const imageUrl = "https://res.cloudinary.com/demo/image/upload/test.jpg";
const image = Buffer.from("test image");
let token: string;

const formFields = {
  title: "Test announcement",
  description: "A valid description",
  price: "100",
  category: "sale",
};

const uploadFileNames = async () => (await readdir("uploads")).sort();

beforeEach(() => {
  vi.resetAllMocks();
  logger.level = "silent";
  vi.stubEnv("JWT_SECRET", "test-secret-for-upload-tests");
  token = createTokenPair(1).accessToken;
});

describe("announcement uploads over HTTP", () => {
  it("uploads a valid image, stores its URL and removes the temporary file", async () => {
    const before = await uploadFileNames();
    mocks.upload.mockResolvedValue({ secure_url: imageUrl });
    mocks.create.mockResolvedValue({ id: 1, imageUrl });

    const response = await request(app)
      .post("/announcements")
      .set("Authorization", `Bearer ${token}`)
      .field(formFields)
      .attach("image", image, { filename: "image.jpg", contentType: "image/jpeg" });

    expect(response.status).toBe(201);
    expect(response.body.imageUrl).toBe(imageUrl);
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ imageUrl, userId: 1, price: 100 }),
      }),
    );
    expect(await uploadFileNames()).toEqual(before);
  });

  it("creates an announcement without an image", async () => {
    mocks.create.mockResolvedValue({ id: 1, imageUrl: null });
    const response = await request(app)
      .post("/announcements")
      .set("Authorization", `Bearer ${token}`)
      .field(formFields);

    expect(response.status).toBe(201);
    expect(response.body.imageUrl).toBeNull();
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("accepts an image of exactly 5 MiB", async () => {
    const before = await uploadFileNames();
    mocks.upload.mockResolvedValue({ secure_url: imageUrl });
    mocks.create.mockResolvedValue({ id: 1, imageUrl });

    const response = await request(app)
      .post("/announcements")
      .set("Authorization", `Bearer ${token}`)
      .field(formFields)
      .attach("image", Buffer.alloc(5 * 1024 * 1024), {
        filename: "image.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(201);
    expect(await uploadFileNames()).toEqual(before);
  });

  it("rejects images larger than 5 MiB and removes the partial file", async () => {
    const before = await uploadFileNames();
    const response = await request(app)
      .post("/announcements")
      .set("Authorization", `Bearer ${token}`)
      .field(formFields)
      .attach("image", Buffer.alloc(5 * 1024 * 1024 + 1), {
        filename: "large.png",
        contentType: "image/png",
      });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("File too large. Maximum size is 5 MB");
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(await uploadFileNames()).toEqual(before);
  });

  it("rejects unsupported MIME types without leaving a file", async () => {
    const before = await uploadFileNames();
    const response = await request(app)
      .post("/announcements")
      .set("Authorization", `Bearer ${token}`)
      .field(formFields)
      .attach("image", image, {
        filename: "file.pdf",
        contentType: "application/pdf",
      });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Only JPEG, PNG and GIF images are allowed");
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(await uploadFileNames()).toEqual(before);
  });

  it("removes the first file when a second image is sent", async () => {
    const before = await uploadFileNames();
    const response = await request(app)
      .post("/announcements")
      .set("Authorization", `Bearer ${token}`)
      .field(formFields)
      .attach("image", image, { filename: "first.jpg", contentType: "image/jpeg" })
      .attach("image", image, { filename: "second.jpg", contentType: "image/jpeg" });

    expect(response.status).toBe(400);
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(await uploadFileNames()).toEqual(before);
  });

  it("cleans up a file when form validation fails", async () => {
    const before = await uploadFileNames();
    const response = await request(app)
      .post("/announcements")
      .set("Authorization", `Bearer ${token}`)
      .field({ ...formFields, title: "bad" })
      .attach("image", image, { filename: "image.gif", contentType: "image/gif" });

    expect(response.status).toBe(422);
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(await uploadFileNames()).toEqual(before);
  });

  it("reports a cleanup failure and retries removal in the error handler", async () => {
    const before = await uploadFileNames();
    vi.mocked(unlink).mockRejectedValueOnce(new Error("Cannot remove file"));
    const response = await request(app)
      .post("/announcements")
      .set("Authorization", `Bearer ${token}`)
      .field({ ...formFields, title: "bad" })
      .attach("image", image, { filename: "image.gif", contentType: "image/gif" });

    expect(response.status).toBe(500);
    expect(unlink).toHaveBeenCalledTimes(2);
    expect(await uploadFileNames()).toEqual(before);
  });

  it("reports a Cloudinary error and removes the temporary file", async () => {
    const before = await uploadFileNames();
    mocks.upload.mockRejectedValue(new Error("Cloudinary unavailable"));
    const response = await request(app)
      .post("/announcements")
      .set("Authorization", `Bearer ${token}`)
      .field(formFields)
      .attach("image", image, { filename: "image.jpg", contentType: "image/jpeg" });

    expect(response.status).toBe(502);
    expect(response.body.error).toBe("Failed to upload image");
    expect(mocks.create).not.toHaveBeenCalled();
    expect(await uploadFileNames()).toEqual(before);
  });

  it.each([
    ["does not exist", null, 404],
    ["belongs to another user", { userId: 2 }, 403],
  ])("removes the image when the announcement %s", async (_reason, result, status) => {
    const before = await uploadFileNames();
    mocks.findUnique.mockResolvedValue(result);
    const response = await request(app)
      .patch("/announcements/1")
      .set("Authorization", `Bearer ${token}`)
      .attach("image", image, { filename: "image.jpg", contentType: "image/jpeg" });

    expect(response.status).toBe(status);
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(await uploadFileNames()).toEqual(before);
  });

  it("updates an owned announcement with only an image", async () => {
    const before = await uploadFileNames();
    mocks.findUnique.mockResolvedValue({ userId: 1 });
    mocks.upload.mockResolvedValue({ secure_url: imageUrl });
    mocks.update.mockResolvedValue({ id: 1, imageUrl });

    const response = await request(app)
      .patch("/announcements/1")
      .set("Authorization", `Bearer ${token}`)
      .attach("image", image, { filename: "image.png", contentType: "image/png" });

    expect(response.status).toBe(200);
    expect(response.body.imageUrl).toBe(imageUrl);
    expect(mocks.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { imageUrl } }),
    );
    expect(await uploadFileNames()).toEqual(before);
  });

  it("removes the image when Cloudinary fails during an update", async () => {
    const before = await uploadFileNames();
    mocks.findUnique.mockResolvedValue({ userId: 1 });
    mocks.upload.mockRejectedValue(new Error("Cloudinary unavailable"));
    const response = await request(app)
      .patch("/announcements/1")
      .set("Authorization", `Bearer ${token}`)
      .attach("image", image, { filename: "image.jpg", contentType: "image/jpeg" });

    expect(response.status).toBe(502);
    expect(mocks.update).not.toHaveBeenCalled();
    expect(await uploadFileNames()).toEqual(before);
  });

  it("cleans up the uploaded file when the database fails", async () => {
    const before = await uploadFileNames();
    mocks.findUnique.mockRejectedValue(new Error("Database unavailable"));
    const response = await request(app)
      .patch("/announcements/1")
      .set("Authorization", `Bearer ${token}`)
      .attach("image", image, { filename: "image.png", contentType: "image/png" });

    expect(response.status).toBe(500);
    expect(mocks.upload).not.toHaveBeenCalled();
    expect(await uploadFileNames()).toEqual(before);
  });

  it("does not leave a local file if creating the database record fails", async () => {
    const before = await uploadFileNames();
    mocks.upload.mockResolvedValue({ secure_url: imageUrl });
    mocks.create.mockRejectedValue(new Error("Database unavailable"));
    const response = await request(app)
      .post("/announcements")
      .set("Authorization", `Bearer ${token}`)
      .field(formFields)
      .attach("image", image, { filename: "image.jpg", contentType: "image/jpeg" });

    expect(response.status).toBe(500);
    expect(await uploadFileNames()).toEqual(before);
  });
});
