export default async function handler(req, res) {
  if (process.env.VERCEL_ENV !== "preview") return res.status(404).end();
  if (req.method !== "GET") return res.status(405).json({ ok: false });
  const apiKey = process.env.WHOP_COMPANY_API_KEY;
  if (!apiKey) return res.status(503).json({ ok: false, error: "Whop key missing in preview" });
  try {
    const url = new URL("https://api.whop.com/api/v1/products");
    url.searchParams.set("first", "100");
    url.searchParams.set("visibilities[]", "visible");
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}`, "Api-Version-Date": "2026-12-22" }
    });
    const data = await response.json();
    if (!response.ok) return res.status(response.status).json({ ok: false, error: data?.error?.message || "Whop API error" });
    const items = Array.isArray(data) ? data : (data?.data || data?.products || []);
    const hasFields = items.some(p => "global_affiliate_status" in p || "global_affiliate_percentage" in p);
    const enabled = items.filter(p => p?.global_affiliate_status === "enabled" && Number(p?.global_affiliate_percentage) > 0);
    return res.status(200).json({
      ok: true,
      apiVersionDate: "2026-12-22",
      productsScanned: items.length,
      pageInfo: data?.page_info || null,
      affiliateFieldsAvailable: hasFields,
      productsWithAffiliateEnabled: enabled.length,
      sample: enabled.slice(0, 5).map(p => ({
        title: p.title,
        status: p.global_affiliate_status,
        commissionPercent: p.global_affiliate_percentage,
        visibility: p.visibility,
        price: p.default_plan?.initial_price?.amount,
        renewalPrice: p.default_plan?.renewal_price?.amount,
        company: p.company?.title,
        route: p.company?.route
      }))
    });
  } catch {
    return res.status(502).json({ ok: false, error: "Preview Whop check failed" });
  }
}