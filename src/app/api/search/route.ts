import { searchWorkspace } from "@/lib/queries/ops";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q") ?? "";
  return Response.json(await searchWorkspace(query), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
