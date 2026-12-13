// Every public URL calls a paid model, so the demo has a daily ceiling shared by all model calls.
// The count lives in memory, so it is per server instance: a soft guard, not a bill cap.
// The per-address share is generous because judges or a school office can sit behind one shared address;
// the built-in samples never count, since they open from results read ahead of time.
const DAILY_LIMIT = Number(process.env.DAILY_LIMIT ?? 300)
const PER_IP_LIMIT = Number(process.env.PER_IP_LIMIT ?? 60)
const usage = { day: "", total: 0, byIp: new Map<string, number>() }

export function allow({ ip, cost = 1 }: { ip: string; cost?: number }): boolean {
  const today = new Date().toISOString().slice(0, 10)
  if (usage.day !== today) Object.assign(usage, { day: today, total: 0, byIp: new Map() })
  const mine = usage.byIp.get(ip) ?? 0
  if (usage.total + cost > DAILY_LIMIT || mine + cost > PER_IP_LIMIT) return false
  usage.total += cost
  usage.byIp.set(ip, mine + cost)
  return true
}

// CloudFront writes the viewer's address itself and overwrites any value the client sends, so it can't be
// spoofed the way the first X-Forwarded-For entry can. It reads "ip:port" (IPv6 has more colons).
export const clientIp = (req: Request) => req.headers.get("cloudfront-viewer-address")?.replace(/:\d+$/, "") || "local"
