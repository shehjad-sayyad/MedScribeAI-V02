import { providerHealth } from "@/lib/ai/contracts";

export function GET() {
  return Response.json(providerHealth, {
    headers: { "Cache-Control": "no-store" },
  });
}
