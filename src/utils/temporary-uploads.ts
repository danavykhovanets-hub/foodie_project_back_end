import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";

export async function createUploadDirectory(root: string) {
  await mkdir(root, { recursive: true });
  return mkdtemp(join(root, "request-"));
}

export async function removeUploadDirectory(directory: string) {
  await rm(directory, { recursive: true, force: true, maxRetries: 2 });
}
