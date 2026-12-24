import fs from "node:fs/promises";

const SOURCE_URLS = [
  "https://www.allbeauty.com.tw/GoldPrice/index.php?mobile=no",
  "https://www.allbeauty.com.tw/GoldPrice/",
];
const OFFSET = Number(process.env.GOLD_OFFSET ?? 750);

function decodeHtml(buffer, contentType = "") {
  const charsetMatch = contentType.match(/charset=([\w-]+)/i);
  const charset = (charsetMatch?.[1] || "utf-8").toLowerCase();
  try {
    const text = new TextDecoder(charset).decode(buffer);
    if (charset === "utf-8" && /charset=["']?big5/i.test(text)) {
      return new TextDecoder("big5").decode(buffer);
    }
    return text;
  } catch {
    return new TextDecoder("big5").decode(buffer);
  }
}

function stripTags(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseBarSellPrice(html) {
  const plain = stripTags(html);

  const patterns = [
    /黃金條塊[^0-9]{0,40}?([\d,]{5,7})\s*[,/／\s]\s*([\d,]{5,7})/,
    /黃金條塊[\s\S]{0,120}?([\d,]{5,7})/,
  ];

  for (const re of patterns) {
    const m = plain.match(re);
    if (m) {
      const raw = m[1].replace(/,/g, "");
      const num = Number(raw);
      // 門檻拉高到 5000，避免誤抓年份 2026 或日期
      if (Number.isFinite(num) && num >= 5000) {
        return { price: num, plain };
      }
    }
  }
  return { price: null, plain };
}

async function main() {
  let lastError = null;

  for (const url of SOURCE_URLS) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept-Language": "zh-TW,zh;q=0.9,en;q=0.8",
          "Cache-Control": "no-cache",
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);

      const buf = new Uint8Array(await res.arrayBuffer());
      const html = decodeHtml(buf, res.headers.get("content-type") || "");
      const { price: barSellPrice, plain } = parseBarSellPrice(html);

      if (!barSellPrice) {
        const idx = plain.indexOf("條塊");
        const snippet =
          idx >= 0 ? plain.slice(Math.max(0, idx - 40), idx + 120) : plain.slice(0, 300);
        console.error(`Parse miss on ${url}. Snippet:`, snippet);
        throw new Error("Failed to parse barSellPrice");
      }

      const payload = {
        ok: true,
        source: url,
        barSellPrice,
        offset: OFFSET,
        goldPrice: barSellPrice + OFFSET,
        updatedAt: new Date().toISOString(),
      };

      await fs.writeFile("gold-price.json", JSON.stringify(payload, null, 2) + "\n", "utf8");
      console.log("Updated gold-price.json:", payload);
      return;
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError ?? new Error("Failed to parse barSellPrice");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
