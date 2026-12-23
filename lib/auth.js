import { timingSafeEqual } from "node:crypto";

function matchesToken(candidate, expected) {
  if (!candidate || !expected) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function hasAnyToken(req, names) {
  const header = String(req.headers?.authorization || "");
  if (!header.startsWith("Bearer ")) return false;
  const candidate = header.slice(7);
  return names.some((name) => matchesToken(candidate, process.env[name]));
}

export function requireAdmin(req, res) {
  if (!process.env.BEN_AI_ADMIN_TOKEN) {
    res.status(503).json({ ok: false, error: "Admin access is not configured" });
    return false;
  }
  if (!hasAnyToken(req, ["BEN_AI_ADMIN_TOKEN"])) {
    res.status(401).json({ ok: false, error: "Unauthorized" });
    return false;
  }
  return true;
}

export function requireAgentAccess(req, res) {
  if (!process.env.BEN_AI_ADMIN_TOKEN && !process.env.CRON_SECRET) {
    res.status(503).json({ ok: false, error: "Agent access is not configured" });
    return false;
  }
  if (!hasAnyToken(req, ["BEN_AI_ADMIN_TOKEN", "CRON_SECRET"])) {
    res.status(401).json({ ok: false, error: "Unauthorized" });
    return false;
  }
  return true;
}
