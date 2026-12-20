import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type Story = { post_id?: string; status?: string; creation_time?: number; media_type?: string; media_id?: string; url?: string };
type Page = { id?: string; name?: string; access_token?: string };
type GraphResponse = {
  id?: string;
  can_delete?: boolean;
  picture?: string;
  images?: { source?: string }[];
  data?: Story[] | Page[];
  paging?: { next?: string; cursors?: { after?: string } };
  success?: boolean;
  error?: { message?: string; code?: number; error_subcode?: number };
};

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

function graphError(error: NonNullable<GraphResponse["error"]>, token: string) {
  return reply({
    error: (error.message ?? "Meta menolak permintaan.").replaceAll(token, "[TOKEN DISEMBUNYIKAN]"),
    code: error.code, subcode: error.error_subcode,
  }, 502);
}

export async function POST(request: Request) {
  try {
    if (Number(request.headers.get("content-length")) > 8192) return reply({ error: "Permintaan terlalu besar." }, 413);
    const body = (await request.json()) as Record<string, unknown>;
    const { action, token, pageId, postId, after } = body;
    if (typeof token !== "string" || token.length < 10 || token.length > 4096) {
      return reply({ error: "Masukkan access token yang valid." }, 400);
    }

    if (action === "pages") {
      if (after !== undefined && (typeof after !== "string" || after.length > 1024)) {
        return reply({ error: "Penanda halaman berikutnya tidak valid." }, 400);
      }
      const params = new URLSearchParams({ fields: "id,name,access_token", limit: "100" });
      if (typeof after === "string") params.set("after", after);
      const result = await graph(`me/accounts?${params.toString()}`, token);
      if (result.error) return graphError(result.error, token);
      const pages = ((result.payload?.data ?? []) as Page[])
        .filter((page): page is Page & { id: string; name: string; access_token: string } =>
          typeof page.id === "string" && /^\d{1,25}$/.test(page.id) && typeof page.name === "string"
          && typeof page.access_token === "string" && page.access_token.length > 0)
        .map(({ id, name, access_token }) => ({ id, name, access_token }));
      return reply({ pages, after: result.payload?.paging?.next ? result.payload.paging.cursors?.after ?? null : null });
    }

    if (action !== "list" && action !== "inspect" && action !== "deleteMedia") return reply({ error: "Aksi tidak valid." }, 400);
    if (typeof pageId !== "string" || !/^\d{1,25}$/.test(pageId)) {
      return reply({ error: "Pilih Fanpage dari daftar terlebih dahulu." }, 400);
    }
    if (after !== undefined && (typeof after !== "string" || after.length > 1024)) {
      return reply({ error: "Penanda hasil berikutnya tidak valid." }, 400);
    }
    const params = new URLSearchParams({ status: "PUBLISHED,ARCHIVED", limit: "25", fields: "post_id,status,creation_time,media_type,media_id,url" });
    if (typeof after === "string") params.set("after", after);
    const listing = await graph(`${pageId}/stories?${params.toString()}`, token);
    if (listing.error) return graphError(listing.error, token);
    const rawStories = (listing.payload?.data ?? []) as Story[];
    const stories = rawStories.filter(
      (story): story is Story & { post_id: string; status: string } =>
        typeof story.post_id === "string" && /^\d{1,25}(?:_\d{1,30})?$/.test(story.post_id)
        && typeof story.status === "string" && story.status.toUpperCase() === "ARCHIVED"
    );
    if (action === "list") return reply({
      stories: stories.map(({ post_id, creation_time, media_type, media_id, url }) =>
        ({ post_id, status: "ARCHIVED", creation_time, media_type, media_id, url, scanAfter: after ?? null })),
      scanned: rawStories.length,
      statuses: rawStories.reduce<Record<string, number>>((counts, story) => {
        const status = typeof story.status === "string" ? story.status : "TANPA_STATUS";
        counts[status] = (counts[status] ?? 0) + 1;
        return counts;
      }, {}),
      after: listing.payload?.paging?.next ? listing.payload.paging.cursors?.after ?? null : null,
    });

    if (typeof postId !== "string" || !/^\d{1,25}(?:_\d{1,30})?$/.test(postId)) {
      return reply({ error: "Story ID tidak valid." }, 400);
    }
    const selected = stories.find((story) => story.post_id === postId);
    if (!selected) return reply({ error: "Story tidak ditemukan pada halaman hasil ini." }, 400);
    if (action === "inspect" || action === "deleteMedia") {
      const mediaType = selected.media_type?.toLowerCase();
      if (mediaType !== "photo" && mediaType !== "video") {
        return reply({ mediaReadable: false, reason: "Jenis media Story tidak dikenali; penghapusan tidak tersedia." });
      }
      if (typeof selected.media_id !== "string" || !/^\d{1,30}$/.test(selected.media_id)) {
        return reply({ mediaReadable: false, reason: "Meta tidak mengembalikan media_id yang valid untuk Story ini." });
      }
      const fields = mediaType === "photo" ? "id,can_delete" : "id";
      const media = await graph(`${selected.media_id}?fields=${fields}`, token);
      if (media.error) return reply({
        mediaReadable: false,
        reason: (media.error.message ?? "Meta menolak pembacaan media.").replaceAll(token, "[TOKEN DISEMBUNYIKAN]"),
        code: media.error.code, subcode: media.error.error_subcode,
      });
      if (media.payload?.id !== selected.media_id) {
        return reply({ error: "ID media tidak cocok dengan Story; penghapusan dibatalkan." }, 409);
      }
      if (action === "deleteMedia") {
        if (mediaType === "photo" && media.payload.can_delete !== true) {
          return reply({ error: "Meta tidak mengonfirmasi foto ini dapat dihapus." }, 409);
        }
        const deletion = await graph(selected.media_id, token, "DELETE");
        if (deletion.error) return graphError(deletion.error, token);
        if (deletion.payload?.success !== true) return reply({ error: "Meta tidak mengonfirmasi penghapusan media." }, 502);
        const verification = await graph(`${pageId}/stories?${params.toString()}`, token);
        const stillListed = verification.error ? null
          : ((verification.payload?.data ?? []) as Story[]).some((story) => story.post_id === postId);
        return reply({ mediaDeleted: true, storyStillListed: stillListed });
      }
      // The image request is optional; an unavailable thumbnail must not disable the existing probe.
      const preview = await graph(`${selected.media_id}?fields=${mediaType === "photo" ? "id,images" : "id,picture"}`, token);
      const candidate = mediaType === "photo" ? preview.payload?.images?.[0]?.source : preview.payload?.picture;
      const previewUrl = typeof candidate === "string" && /^https:\/\//i.test(candidate) ? candidate : null;
      return reply({ mediaReadable: true, mediaId: media.payload?.id ?? selected.media_id,
        mediaType: selected.media_type ?? "tidak diketahui", canDelete: media.payload?.can_delete ?? null, previewUrl });
    }
    return reply({ error: "Aksi tidak valid." }, 400);
  } catch {
    return reply({ error: "Permintaan gagal atau Meta tidak merespons tepat waktu." }, 502);
  }
}
