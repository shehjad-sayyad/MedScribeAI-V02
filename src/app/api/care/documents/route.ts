import { randomUUID } from "node:crypto";
import { z } from "zod";
import { siteUrl } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";

import { careUploadLimit } from "@/lib/care-upload-limit";
const bucket = "care-private";
const signatures: Record<string, { extension: string; bytes: number[] }> = {
  "application/pdf": { extension: "pdf", bytes: [37, 80, 68, 70, 45] },
  "image/png": { extension: "png", bytes: [137, 80, 78, 71, 13, 10, 26, 10] },
  "image/jpeg": { extension: "jpg", bytes: [255, 216, 255] },
  "audio/webm": { extension: "webm", bytes: [26, 69, 223, 163] },
};

async function authorize() {
  const client = await createClient();
  return client && (await client.auth.getUser()).data.user ? client : null;
}

export async function POST(request: Request) {
  const maxBytes = careUploadLimit();
  if (request.headers.get("origin") !== siteUrl.origin)
    return new Response(null, { status: 403 });
  const client = await authorize();
  if (!client) return new Response(null, { status: 401 });
  const length = Number(request.headers.get("content-length"));
  if (
    !Number.isSafeInteger(length) ||
    length <= 0 ||
    length > maxBytes + 64 * 1024
  )
    return new Response(null, { status: 413 });
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response(null, { status: 400 });
  }
  const operation = form.get("operation");
  if (operation === "delete") {
    const path = z.string().max(200).safeParse(form.get("path"));
    if (!path.success) return new Response(null, { status: 400 });
    const { data: allowed } = await client.rpc("care_document_access", {
      object_path: path.data,
      operation: "delete",
    });
    if (allowed !== true) return new Response(null, { status: 403 });
    const { error } = await client.storage.from(bucket).remove([path.data]);
    return new Response(null, { status: error ? 403 : 204 });
  }
  if (operation !== "upload") return new Response(null, { status: 400 });
  const visit = z.uuid().safeParse(form.get("visit"));
  const category = z
    .enum(["report", "reference", "recording"])
    .safeParse(form.get("category"));
  const file = form.get("file");
  if (
    !visit.success ||
    !category.success ||
    !(file instanceof File) ||
    file.size === 0 ||
    file.size > maxBytes
  )
    return new Response(null, { status: 400 });
  const type = file.type.split(";")[0];
  if (!Object.hasOwn(signatures, type))
    return new Response(null, { status: 415 });
  const signature = signatures[type];
  const bytes = new Uint8Array(
    await file.slice(0, signature.bytes.length).arrayBuffer(),
  );
  const audio = category.data === "recording";
  if (
    (type === "audio/webm") !== audio ||
    !signature.bytes.every((value, index) => bytes[index] === value)
  )
    return new Response(null, { status: 415 });
  if (audio) {
    if (form.get("consent") !== "on")
      return new Response(null, { status: 400 });
    const { error } = await client.rpc("care_confirm_audio_consent", {
      visit: visit.data,
    });
    if (error) return new Response(null, { status: 403 });
  }
  const path = `${visit.data}/${audio ? "audio" : "patient"}/${category.data}/${randomUUID()}.${signature.extension}`;
  const { error } = await client.storage
    .from(bucket)
    .upload(path, file, { contentType: type });
  return new Response(null, { status: error ? 403 : 201 });
}

export async function GET(request: Request) {
  const client = await authorize();
  if (!client) return new Response(null, { status: 401 });
  const path = z
    .string()
    .max(200)
    .safeParse(new URL(request.url).searchParams.get("path"));
  if (!path.success) return new Response(null, { status: 400 });
  const { data: allowed } = await client.rpc("care_document_access", {
    object_path: path.data,
    operation: "read",
  });
  if (allowed !== true) {
    const { data: cited } = await client.rpc("care_cosign_document_access", {
      object_path: path.data,
    });
    if (cited !== true) return new Response(null, { status: 404 });
  }
  const { data, error } = await client.storage.from(bucket).download(path.data);
  if (error || !data) return new Response(null, { status: 404 });
  const filename = path.data.split("/").at(-1);
  const audio =
    path.data.endsWith(".webm") &&
    new URL(request.url).searchParams.get("play") === "1";
  return new Response(data, {
    headers: {
      "Cache-Control": "private, no-store",
      "Content-Type": audio ? "audio/webm" : "application/octet-stream",
      "Content-Disposition": `${audio ? "inline" : "attachment"}; filename="${filename}"`,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
