import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type Story = { post_id?: string; status?: string; creation_time?: number; media_type?: string; url?: string };
type GraphResponse = { data?: Story[]; success?: boolean; error?: { message?: string; code?: number; error_subcode?: number } };

function reply(data: object, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function graph(path: string, token: string, method: "GET" | "DELETE" = "GET") {
  const response = await fetch(`https://graph.facebook.com/v27.0/${path}`, {
    method, headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(12000),
  });
  const payload = (await response.json()) as GraphResponse;
  if (!response.ok || payload.error) return { error: payload.error ?? { message: `HTTP ${response.status}` } };
  return { payload };
}

export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length")) > 8192) return reply({ error: "Permintaan terlalu besar." }, 413);
    const body = (await request.json()) as Record<string, unknown>;
    const { action, pageId, pageToken, postId } = body;
    if ((action !== "list" && action !== "delete") || typeof pageId !== "string" || !/^\d{1,25}$/.test(pageId)
      || typeof pageToken !== "string" || pageToken.length < 10 || pageToken.length > 4096) {
      return reply({ error: "Page ID, Page token, atau aksi tidak valid." }, 400);
    }
    const listing = await graph(`${pageId}/stories?status=ARCHIVED&limit=5`, pageToken);
    if (listing.error) return graphError(listing.error, pageToken);
    const stories = (listing.payload?.data ?? []).filter(
      (story): story is Story & { post_id: string; status: string } =>
        typeof story.post_id === "string" && /^\d{1,25}(?:_\d{1,30})?$/.test(story.post_id) && story.status === "ARCHIVED"
    );
    if (action === "list") return reply({ stories: stories.map(({ post_id, status, creation_time, media_type, url }) =>
      ({ post_id, status, creation_time, media_type, url })) });
    if (typeof postId !== "string" || !/^\d{1,25}(?:_\d{1,30})?$/.test(postId) || !stories.some((story) => story.post_id === postId)) {
      return reply({ error: "Story tidak ditemukan dalam lima Story arsip terbaru. Periksa lagi sebelum menghapus." }, 400);
    }
    const deletion = await graph(postId, pageToken, "DELETE");
    if (deletion.error) return graphError(deletion.error, pageToken);
    return reply({ success: deletion.payload?.success === true });
  } catch {
    return reply({ error: "Permintaan gagal atau Meta tidak merespons tepat waktu." }, 502);
  }
}

function graphError(error: NonNullable<GraphResponse["error"]>, token: string) {
  return reply({
    error: (error.message ?? "Meta menolak permintaan.").replaceAll(token, "[TOKEN DISEMBUNYIKAN]"),
    code: error.code, subcode: error.error_subcode,
  }, 502);
}
