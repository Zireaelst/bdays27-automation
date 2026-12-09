import { searchWorkspace } from "@/lib/queries/ops";

export function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q") ?? "";
  return Response.json(searchWorkspace(query), { headers: { "Cache-Control": "private, no-store" } });
}
