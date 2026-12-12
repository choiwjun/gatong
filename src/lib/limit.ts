// Every public URL calls a paid model, so the demo has a daily ceiling shared by all model calls.
// The count lives in memory, so it is per server instance: a soft guard, not a bill cap.
const DAILY_LIMIT = Number(process.env.DAILY_LIMIT ?? 300)
const PER_IP_LIMIT = Number(process.env.PER_IP_LIMIT ?? 30)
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

export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local"
