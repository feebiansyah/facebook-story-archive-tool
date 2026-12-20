import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type Story = { post_id?: string; media_id?: string; media_type?: string; status?: string; creation_time?: number; url?: string };
type GraphResult = { id?: string; can_delete?: boolean; success?: boolean; data?: Story[]; paging?: { next?: string; cursors?: { after?: string } }; error?: { message?: string; code?: number; error_subcode?: number } };

function respond(value: object, status = 200) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

async function graph(path: string, token: string, method: "GET" | "DELETE" = "GET") {
  const response = await fetch(`https://graph.facebook.com/v27.0/${path}`, {
    method, headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  const value = (await response.json()) as GraphResult;
  return { value, ok: response.ok && !value.error };
}

export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length")) > 8192) return respond({ error: "Permintaan terlalu besar." }, 413);
    const body = (await request.json()) as Record<string, unknown>;
    const { action, pageId, token, after, items } = body;
    if (typeof pageId !== "string" || !/^\d{1,25}$/.test(pageId) ||
      typeof token !== "string" || token.length < 10 || token.length > 4096) {
      return respond({ error: "Fanpage atau token tidak valid." }, 400);
    }
    if (action === "scan") {
      if (after !== undefined && (typeof after !== "string" || after.length > 1024)) {
        return respond({ error: "Penanda halaman tidak valid." }, 400);
      }
      const query = new URLSearchParams({ status: "ARCHIVED", limit: "100", fields: "post_id,status,creation_time,media_type,media_id,url" });
      if (typeof after === "string") query.set("after", after);
      const result = await graph(`${pageId}/stories?${query}`, token);
      if (!result.ok) return respond({ error: (result.value.error?.message ?? "Gagal membaca Story.").replaceAll(token, "[TOKEN DISEMBUNYIKAN]"), code: result.value.error?.code }, 502);
      const stories = (result.value.data ?? []).filter((story) =>
        story.status?.toUpperCase() === "ARCHIVED" && typeof story.post_id === "string" && /^\d{1,25}(?:_\d{1,30})?$/.test(story.post_id)
        && typeof story.media_id === "string" && /^\d{1,30}$/.test(story.media_id)
        && (story.media_type?.toLowerCase() === "photo" || story.media_type?.toLowerCase() === "video"));
      return respond({ stories, after: result.value.paging?.next ? result.value.paging.cursors?.after ?? null : null, scanned: result.value.data?.length ?? 0 });
    }
    if (action !== "delete" || !Array.isArray(items) || items.length < 1 || items.length > 5) {
      return respond({ error: "Batch tidak valid (maksimal 5 Story)." }, 400);
    }
    const batch = items as Story[];
    if (batch.some((story) => !story || typeof story.post_id !== "string" || !/^\d{1,25}(?:_\d{1,30})?$/.test(story.post_id)
      || typeof story.media_id !== "string" || !/^\d{1,30}$/.test(story.media_id)
      || (story.media_type?.toLowerCase() !== "photo" && story.media_type?.toLowerCase() !== "video"))
      || new Set(batch.map((story) => story.media_id)).size !== batch.length) {
      return respond({ error: "Daftar Story tidak valid atau ada ID media ganda." }, 400);
    }
    const outcomes: { postId: string; mediaId: string; success: boolean; error?: string; code?: number }[] = [];
    for (const story of batch) {
      const mediaId = story.media_id!;
      try {
      const checked = await graph(`${mediaId}?fields=${story.media_type?.toLowerCase() === "photo" ? "id,can_delete" : "id"}`, token);
      if (!checked.ok || checked.value.id !== mediaId || (story.media_type?.toLowerCase() === "photo" && checked.value.can_delete !== true)) {
        outcomes.push({ postId: story.post_id!, mediaId, success: false,
          error: (checked.value.error?.message ?? "ID media tidak dapat diverifikasi untuk dihapus.").replaceAll(token, "[TOKEN DISEMBUNYIKAN]"), code: checked.value.error?.code });
        break;
      }
      const deleted = await graph(mediaId, token, "DELETE");
      outcomes.push({ postId: story.post_id!, mediaId, success: deleted.ok && deleted.value.success === true,
        ...(!deleted.ok || deleted.value.success !== true ? {
          error: (deleted.value.error?.message ?? "Meta tidak mengonfirmasi penghapusan.").replaceAll(token, "[TOKEN DISEMBUNYIKAN]"), code: deleted.value.error?.code,
        } : {}) });
      if (!deleted.ok || deleted.value.success !== true) break;
      } catch {
        outcomes.push({ postId: story.post_id!, mediaId, success: false, error: "Respons Meta tidak diketahui; periksa Story ini sebelum melanjutkan." });
        break;
      }
    }
    return respond({ outcomes });
  } catch {
    return respond({ error: "Respons Meta tidak diketahui; hentikan proses dan periksa arsip sebelum melanjutkan." }, 502);
  }
}
