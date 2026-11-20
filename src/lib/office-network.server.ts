import { AsyncLocalStorage } from "node:async_hooks";
import { isIP } from "node:net";

const officeNetwork = new AsyncLocalStorage<string>();

function normalize(ip: string): string | undefined {
  if (ip.includes("%")) return undefined;
  const family = isIP(ip);
  if (family === 4) return ip;
  if (family === 6) return new URL(`https://[${ip}]`).hostname.slice(1, -1);
  return undefined;
}

export function trustedVisitorIp(request: Request): string | undefined {
  const cf = (request as Request & { cf?: { colo?: string } }).cf;
  // Read from the original edge request only. Never use user-supplied forwarding or SSID fields.
  if (!cf?.colo || request.headers.has("cf-worker")) return;
  return normalize(request.headers.get("cf-connecting-ip") ?? "");
}

export function withOfficeNetwork<T>(request: Request, run: () => T): T {
  return officeNetwork.run(trustedVisitorIp(request) ?? "", run);
}

export function currentOfficeCandidate() {
  return officeNetwork.getStore() || undefined;
}

// IPv6 devices on the same office LAN normally have different addresses in the same /64.
export function officeNetworkFingerprint(ip?: string | null) {
  if (!ip) return undefined;
  const normalized = normalize(ip);
  if (!normalized || isIP(normalized) !== 6) return normalized;
  // Treat IPv4-mapped addresses as individual addresses, never as an IPv6 subnet.
  if (normalized.startsWith("::ffff:")) return normalized;
  const [left, right] = normalized.split("::");
  const leading = left ? left.split(":") : [];
  const trailing = right ? right.split(":") : [];
  const expanded = [
    ...leading,
    ...Array<string>(8 - leading.length - trailing.length).fill("0"),
    ...trailing,
  ];
  return normalize(`${expanded.slice(0, 4).join(":")}::`);
}

export function officeNetworkStatus(registeredIp?: string | null) {
  const allowed = officeNetworkFingerprint(registeredIp);
  if (!allowed) return "not_configured" as const;
  return allowed === officeNetworkFingerprint(currentOfficeCandidate())
    ? ("verified" as const)
    : ("off_network" as const);
}
