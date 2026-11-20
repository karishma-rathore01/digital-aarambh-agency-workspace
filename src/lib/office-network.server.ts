import { AsyncLocalStorage } from "node:async_hooks";
import { isIP } from "node:net";

type RequestCheck = {
  ip?: string;
  edgeMetadata: boolean;
  forwardedByWorker: boolean;
  visitorHeader: "valid" | "invalid" | "missing";
};
const officeNetwork = new AsyncLocalStorage<RequestCheck>();

function normalize(ip: string): string | undefined {
  if (ip.includes("%")) return undefined;
  const family = isIP(ip);
  if (family === 4) return ip;
  if (family === 6) return new URL(`https://[${ip}]`).hostname.slice(1, -1);
  return undefined;
}

function checkRequest(request: Request): RequestCheck {
  const cf = (request as Request & { cf?: { colo?: string } }).cf;
  const edgeMetadata = Boolean(cf?.colo);
  const forwardedByWorker = request.headers.has("cf-worker");
  const header = request.headers.get("cf-connecting-ip");
  const ip = normalize(header ?? "");

  // Verification still requires a valid IP, trusted edge metadata and no worker forwarding.
  return {
    ...(edgeMetadata && !forwardedByWorker && ip ? { ip } : {}),
    edgeMetadata,
    forwardedByWorker,
    visitorHeader: ip ? "valid" : header === null ? "missing" : "invalid",
  };
}

export function trustedVisitorIp(request: Request): string | undefined {
  return checkRequest(request).ip;
}

export function withOfficeNetwork<T>(request: Request, run: () => T): T {
  return officeNetwork.run(checkRequest(request), run);
}

export function currentOfficeCandidate() {
  return officeNetwork.getStore()?.ip;
}

export function officeNetworkDiagnostic() {
  const check = officeNetwork.getStore();
  if (!check) return { code: "NET-CONTEXT" } as const;
  // Return only diagnostics, never the captured address or raw headers.
  const { edgeMetadata, forwardedByWorker, visitorHeader } = check;
  const code = forwardedByWorker
    ? "NET-WORKER-HOP"
    : !edgeMetadata
      ? "NET-EDGE-METADATA"
      : visitorHeader === "missing"
        ? "NET-IP-MISSING"
        : visitorHeader === "invalid"
          ? "NET-IP-INVALID"
          : "NET-OK";
  return { code, edgeMetadata, forwardedByWorker, visitorHeader } as const;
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
