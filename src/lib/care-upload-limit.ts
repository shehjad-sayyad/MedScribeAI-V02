// Leave room for multipart framing under the Vercel function request limit.
export function careUploadLimit() {
  return (process.env.VERCEL === "1" ? 4 : 8) * 1024 * 1024;
}
