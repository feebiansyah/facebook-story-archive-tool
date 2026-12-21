import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type Story = { post_id?: string; media_id?: string; media_type?: string; status?: string; creation_time?: number | string; url?: string };
type GraphResult = { id?: string; can_delete?: boolean; success?: boolean; data?: Story[]; paging?: { next?: string; cursors?: { after?: string } }; error?: { message?: string; code?: number; error_subcode?: number } };

function respond(value: object, status = 200) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

function usagePct(headers: Headers) {
  let maximum = 0;
  for (const name of ["x-app-usage", "x-page-usage", "x-business-use-case-usage"]) {
    const raw = headers.get(name);
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      const groups = parsed && typeof parsed === "object" ? Object.values(parsed) : [];
      const entries = [parsed, ...groups.flatMap((group) => Array.isArray(group) ? group : [])];
      for (const entry of entries) if (entry && typeof entry === "object") {
        const values = entry as Record<string, unknown>;
        for (const key of ["call_count", "total_time", "total_cputime"]) {
          const value = Number(values[key]);
          if (Number.isFinite(value)) maximum = Math.max(maximum, value);
        }
      }
    } catch { /* Header may be absent or malformed; it is only a pacing hint. */ }
  }
  return maximum;
}

async function graph(path: string, token: string, method: "GET" | "DELETE" = "GET") {
  const response = await fetch(`https://graph.facebook.com/v27.0/${path}`, {
    method, headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(method === "GET" ? 30000 : 15000),
  });
  let value: GraphResult;
  try { value = (await response.json()) as GraphResult; }
  catch { throw new Error(`Meta mengembalikan respons yang tidak dapat dibaca (HTTP ${response.status}).`); }
  return { value, ok: response.ok && !value.error, status: response.status, usage: usagePct(response.headers) };
}

export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length")) > 8192) return respond({ error: "Permintaan terlalu besar." }, 413);
    const body = (await request.json()) as Record<string, unknown>;
    const { action, pageId, token, after, items, limit, since, until } = body;
    if (typeof pageId !== "string" || !/^\d{1,25}$/.test(pageId) ||
      typeof token !== "string" || token.length < 10 || token.length > 4096) {
      return respond({ error: "Fanpage atau token tidak valid." }, 400);
    }
    if (action === "scan") {
      if (after !== undefined && (typeof after !== "string" || after.length > 1024)) {
        return respond({ error: "Penanda halaman tidak valid." }, 400);
      }
      if (limit !== undefined && ![100, 25, 10, 5].includes(limit as number)) {
        return respond({ error: "Ukuran halaman tidak valid." }, 400);
      }
      if ((since !== undefined || until !== undefined) &&
        (typeof since !== "number" || typeof until !== "number" || !Number.isInteger(since) || !Number.isInteger(until)
          || since < 0 || until <= since || until > Math.floor(Date.now() / 1000) + 86400)) {
        return respond({ error: "Rentang tanggal tidak valid." }, 400);
      }
      const query = new URLSearchParams({ status: "ARCHIVED", limit: String(limit ?? 100), fields: "post_id,status,creation_time,media_type,media_id" });
      if (typeof after === "string") query.set("after", after);
      if (typeof since === "number" && typeof until === "number") { query.set("since", String(since)); query.set("until", String(until)); }
      let result: Awaited<ReturnType<typeof graph>>;
      try { result = await graph(`${pageId}/stories?${query}`, token); }
      catch (error) {
        return respond({ error: error instanceof Error && error.name === "TimeoutError" ? "Meta tidak menjawab dalam 30 detik."
          : error instanceof Error && error.message.startsWith("Meta mengembalikan respons") ? error.message : "Koneksi ke Meta terputus saat membaca arsip.", retryable: true }, 503);
      }
      if (!result.ok) {
        const error = (result.value.error?.message ?? "Gagal membaca Story.").replaceAll(token, "[TOKEN DISEMBUNYIKAN]");
        const reduceLimit = /reduce the amount of data|too much data/i.test(error);
        const rateLimited = result.status === 429 || [4, 17, 32, 613, 80001].includes(result.value.error?.code ?? 0);
        return respond({ error, code: result.value.error?.code, reduceLimit,
          retryable: !reduceLimit && !rateLimited && (result.status >= 500 || [1, 2].includes(result.value.error?.code ?? 0)) }, 502);
      }
      const stories = (result.value.data ?? []).filter((story) =>
        story.status?.toUpperCase() === "ARCHIVED" && typeof story.post_id === "string" && /^\d{1,25}(?:_\d{1,30})?$/.test(story.post_id)
        && typeof story.media_id === "string" && /^\d{1,30}$/.test(story.media_id)
        && (story.media_type?.toLowerCase() === "photo" || story.media_type?.toLowerCase() === "video"));
      const outOfRange = typeof since === "number" && typeof until === "number" && (result.value.data ?? []).some((story) => {
        const timestamp = Number(story.creation_time);
        return Number.isFinite(timestamp) && timestamp > 0 && (timestamp < since - 1 || timestamp > until + 1);
      });
      return respond({ stories, after: result.value.paging?.next ? result.value.paging.cursors?.after ?? null : null,
        scanned: result.value.data?.length ?? 0, outOfRange, usage: result.usage });
    }
    if (action !== "delete" || !Array.isArray(items) || items.length < 1 || items.length > 3) {
      return respond({ error: "Batch tidak valid (maksimal 3 Story)." }, 400);
    }
    const batch = items as Story[];
    if (batch.some((story) => !story || typeof story.post_id !== "string" || !/^\d{1,25}(?:_\d{1,30})?$/.test(story.post_id)
      || typeof story.media_id !== "string" || !/^\d{1,30}$/.test(story.media_id)
      || (story.media_type?.toLowerCase() !== "photo" && story.media_type?.toLowerCase() !== "video"))
      || new Set(batch.map((story) => story.media_id)).size !== batch.length) {
      return respond({ error: "Daftar Story tidak valid atau ada ID media ganda." }, 400);
    }
    const outcomes = await Promise.all(batch.map(async (story) => {
      const mediaId = story.media_id!;
      try {
        const deleted = await graph(mediaId, token, "DELETE");
        return { postId: story.post_id!, mediaId, success: deleted.ok && deleted.value.success === true, usage: deleted.usage,
          ...(!deleted.ok || deleted.value.success !== true ? {
            error: (deleted.value.error?.message ?? "Meta tidak mengonfirmasi penghapusan.").replaceAll(token, "[TOKEN DISEMBUNYIKAN]"), code: deleted.value.error?.code,
          } : {}) };
      } catch {
        return { postId: story.post_id!, mediaId, success: false, error: "Respons Meta tidak diketahui; periksa Story ini sebelum melanjutkan." };
      }
    }));
    return respond({ outcomes });
  } catch {
    return respond({ error: "Respons Meta tidak diketahui; hentikan proses dan periksa arsip sebelum melanjutkan." }, 502);
  }
}
