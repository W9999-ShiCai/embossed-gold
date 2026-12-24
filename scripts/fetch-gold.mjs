import fs from "node:fs/promises";

const SOURCE_URL = "https://www.allbeauty.com.tw/GoldPrice/";
const OFFSET = Number(process.env.GOLD_OFFSET ?? 750);

function parseBarSellPrice(html) {
  const cleanText = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/\s+/g, " ");

  const match = cleanText.match(/黃金條塊\s*([\d,]+(?:\.\d+)?)\s*([\d,]+(?:\.\d+)?)/);
  if (!match || !match[1]) return null;
  const price = parseFloat(match[1].replace(/,/g, ""));
  return Number.isNaN(price) || price <= 5000 ? null : price;
}

async function main() {
  const res = await fetch(SOURCE_URL, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; GoldPriceBot/1.0)",
      "Cache-Control": "no-cache"
    }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const html = await res.text();
  const barSellPrice = parseBarSellPrice(html);
  if (!barSellPrice) throw new Error("Failed to parse barSellPrice");

  const payload = {
    ok: true,
    source: SOURCE_URL,
    barSellPrice,
    offset: OFFSET,
    goldPrice: barSellPrice + OFFSET,
    updatedAt: new Date().toISOString()
  };

  await fs.writeFile("gold-price.json", JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log("Updated gold-price.json:", payload);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
