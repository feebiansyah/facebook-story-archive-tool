document.getElementById("inspect").addEventListener("click", async () => {
  const output = document.getElementById("output");
  output.textContent = "Memeriksa tampilan…";
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url?.startsWith("https://business.facebook.com/latest/posts/archive_stories")) {
      output.textContent = "Buka tab daftar Cerita → Diarsipkan di Meta Business Suite terlebih dahulu.";
      return;
    }
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const visible = (element) => element.getClientRects().length > 0;
        let rows = [...document.querySelectorAll('[role="row"], tbody tr')]
          .filter((element) => visible(element) && /(?:Video|Foto|Photo)\s*[-–·]/i.test(element.innerText || ""));
        if (!rows.length) {
          rows = [...document.querySelectorAll("a, [role=button]")]
            .filter((element) => visible(element) && /(?:Video|Foto|Photo)\s*[-–·]/i.test(element.innerText || ""));
        }
        return {
          archiveTabVisible: [...document.querySelectorAll("button, [role=tab]")]
            .some((el) => visible(el) && /^(Diarsipkan|Archived)$/i.test(el.textContent?.trim() || "")),
          visibleRows: rows.length,
          samples: rows.slice(0, 3).map((row) => ({
            label: (row.innerText || "").trim().replace(/\s+/g, " ").slice(0, 140),
            tag: row.tagName.toLowerCase(),
            role: row.getAttribute("role") || "",
            hasLink: Boolean(row.querySelector("a[href]")),
          })),
        };
      },
    });
    const data = result.result;
    output.textContent = `Tab arsip: ${data.archiveTabVisible ? "terlihat" : "belum terdeteksi"}\nBaris Story tampak: ${data.visibleRows}\nContoh: ${JSON.stringify(data.samples, null, 2)}`;
  } catch (error) {
    output.textContent = `Pemeriksaan gagal: ${error.message}`;
  }
});
