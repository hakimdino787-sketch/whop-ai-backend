import { requireAgentAccess } from "../lib/auth.js";

const API_VERSION_DATE = "2026-12-22";
const OWN_COMPANY_ID = "biz_91TSzrC1FjlII6";
const PAGE_SIZE = 100;
const MAX_PAGES = 5;

function amount(value) {
  const number = Number(value?.amount ?? value);
  return Number.isFinite(number) ? number : null;
}

function getPrice(product) {
  const initial = amount(product?.default_plan?.initial_price);
  const renewal = amount(product?.default_plan?.renewal_price);
  if (initial !== null && initial > 0) {
    return { amount: initial, kind: "initial", currency: product?.default_plan?.initial_price?.currency || "usd" };
  }
  if (renewal !== null && renewal > 0) {
    return { amount: renewal, kind: "renewal", currency: product?.default_plan?.renewal_price?.currency || "usd" };
  }
  return null;
}

function scoreProduct(product) {
  const commissionPercent = Number(product?.global_affiliate_percentage);
  const price = getPrice(product);
  const reviewCount = Number(product?.published_reviews_count || 0);
  const rating = Number(product?.average_review_rating || 0);
  const members = Number(product?.member_count || 0);
  const text = [product?.title, product?.headline, product?.description, ...(product?.labels || [])]
    .filter(Boolean).join(" ").toLowerCase();

  const riskTerms = /\b(betting|casino|gambling|sportsbook|picks|forex|futures trading|crypto signals|trading signals|adult|porn|steroids|weight loss pills)\b/i;
  const relevantTerms = /\b(ai|creator|content|marketing|social media|video|editing|design|blog|seo|website|developer|software|template|course|ebook|productivity|automation|business)\b/i;

  const reasons = [];
  let score = 0;
  score += Math.min(35, commissionPercent * 0.8);
  reasons.push(`عمولة معلنة ${commissionPercent}%`);

  if (reviewCount > 0 && rating >= 4.5) {
    score += 18;
    reasons.push("تقييمات منشورة قوية");
  } else if (reviewCount > 0 && rating >= 4) {
    score += 10;
    reasons.push("تقييمات إيجابية");
  }

  if (members > 0) {
    score += Math.min(18, Math.ceil(Math.log10(members + 1) * 7));
    reasons.push("عنده أعضاء حاليون");
  }

  if (price && price.amount >= 5 && price.amount <= 100) {
    score += 12;
    reasons.push("ثمن مناسب للترويج");
  } else if (price && price.amount > 100) {
    score += 5;
    reasons.push("منتج مرتفع الثمن");
  }

  if (relevantTerms.test(text)) {
    score += 12;
    reasons.push("قريب من مجال المحتوى والتقنية");
  }

  if (product?.marketplace_status === "live_marketplace") {
    score += 5;
    reasons.push("منشور في سوق Whop");
  }

  return {
    score: Math.min(100, Math.round(score)),
    commissionPercent,
    price,
    estimatedCommission: price ? Math.round(price.amount * commissionPercent) / 100 : null,
    reviewCount,
    rating,
    members,
    reasons,
    excludedForRisk: riskTerms.test(text),
    relevant: relevantTerms.test(text)
  };
}

async function fetchMarketplaceProducts(apiKey) {
  const all = [];
  let after = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const url = new URL("https://api.whop.com/api/v1/products");
    url.searchParams.set("first", String(PAGE_SIZE));
    url.searchParams.set("visibilities[]", "visible");
    if (after) url.searchParams.set("after", after);

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "Api-Version-Date": API_VERSION_DATE
      }
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Whop API returned ${response.status}: ${detail.slice(0, 300)}`);
    }

    const data = await response.json();
    const items = Array.isArray(data) ? data : (data?.data || data?.products || []);
    all.push(...items);
    const pageInfo = data?.page_info;
    if (!pageInfo?.has_next_page || !pageInfo?.end_cursor) break;
    after = pageInfo.end_cursor;
  }
  return all;
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }
  if (!requireAgentAccess(req, res)) return;

  const apiKey = process.env.WHOP_COMPANY_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ ok: false, error: "Whop API key is not configured" });
  }

  try {
    const products = await fetchMarketplaceProducts(apiKey);
    const affiliateDataAvailable = products.some((product) =>
      Object.prototype.hasOwnProperty.call(product || {}, "global_affiliate_status") ||
      Object.prototype.hasOwnProperty.call(product || {}, "global_affiliate_percentage")
    );

    const excluded = { ownCompany: 0, noAffiliate: 0, irrelevant: 0, risk: 0, noPrice: 0 };
    const recommendations = [];

    for (const product of products) {
      if (product?.company?.id === OWN_COMPANY_ID) {
        excluded.ownCompany += 1;
        continue;
      }
      const status = product?.global_affiliate_status;
      const metrics = scoreProduct(product);
      if (status !== "enabled" || !(metrics.commissionPercent > 0)) {
        excluded.noAffiliate += 1;
        continue;
      }
      if (metrics.excludedForRisk) {
        excluded.risk += 1;
        continue;
      }
      if (!metrics.relevant) {
        excluded.irrelevant += 1;
        continue;
      }
      if (!metrics.price) {
        excluded.noPrice += 1;
        continue;
      }

      recommendations.push({
        product: {
          id: product.id,
          title: product.title,
          headline: product.headline,
          route: product.route,
          company: {
            id: product?.company?.id || null,
            title: product?.company?.title || null,
            route: product?.company?.route || null
          },
          marketplaceStatus: product?.marketplace_status || null
        },
        score: metrics.score,
        affiliateStatus: status,
        commissionPercent: metrics.commissionPercent,
        price: metrics.price.amount,
        currency: metrics.price.currency,
        commissionBasis: metrics.price.kind,
        estimatedCommission: metrics.estimatedCommission,
        reviewCount: metrics.reviewCount,
        rating: metrics.rating,
        members: metrics.members,
        reasons: metrics.reasons
      });
    }

    recommendations.sort((a, b) =>
      b.score - a.score || b.commissionPercent - a.commissionPercent
    );

    return res.status(200).json({
      ok: true,
      agent: "BEN AI",
      mode: "verified-affiliate-opportunities",
      generatedAt: new Date().toISOString(),
      apiVersionDate: API_VERSION_DATE,
      productsScanned: products.length,
      affiliateDataAvailable,
      eligibleCount: recommendations.length,
      excluded,
      recommendations: recommendations.slice(0, 30),
      note: affiliateDataAvailable
        ? "Only products with global affiliates enabled and a published commission rate are listed. Estimated commission is indicative, before any applicable adjustments; it is not guaranteed income."
        : "Whop did not return affiliate status and commission fields. No product is presented as an affiliate opportunity until those fields are available."
    });
  } catch (error) {
    return res.status(502).json({
      ok: false,
      error: "Opportunity scan failed",
      detail: String(error?.message || "Unknown error").slice(0, 300)
    });
  }
}
