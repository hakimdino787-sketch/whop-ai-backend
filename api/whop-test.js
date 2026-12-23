import { requireAdmin } from "../lib/auth.js";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "Method not allowed" });
  if (!requireAdmin(req, res)) return;

  const apiKey = process.env.WHOP_COMPANY_API_KEY;
  if (!apiKey) return res.status(503).json({ ok: false, connected: false, error: "Whop API key is not configured" });

  try {
    const response = await fetch("https://api.whop.com/api/v1/products?first=5", {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Api-Version-Date": "2026-12-22"
      }
    });
    if (!response.ok) return res.status(response.status).json({ ok: false, connected: false, error: "Whop API request failed" });
    const data = await response.json();
    const items = Array.isArray(data) ? data : (data?.data || data?.products || []);
    return res.status(200).json({
      ok: true,
      connected: true,
      test: "public_marketplace_products",
      sample_count: items.length,
      affiliate_fields_available: items.some(p => "global_affiliate_status" in p || "global_affiliate_percentage" in p)
    });
  } catch {
    return res.status(502).json({ ok: false, connected: false, error: "Whop request failed" });
  }
}
