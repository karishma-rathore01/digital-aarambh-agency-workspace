import { describe, expect, it } from "vitest";
import {
  officeNetworkStatus,
  trustedVisitorIp,
  withOfficeNetwork,
} from "@/lib/office-network.server";

const request = (ip: string, edge: boolean, extra?: Record<string, string>) => {
  const req = new Request("https://example.com", {
    headers: { "cf-connecting-ip": ip, "x-forwarded-for": ip, ...extra },
  });
  if (edge) Object.assign(req, { cf: { colo: "BOM" } });
  return req;
};

describe("office network attestation", () => {
  it("never trusts a request without edge metadata or a worker subrequest", () => {
    expect(trustedVisitorIp(request("192.0.2.3", false))).toBeUndefined();
    expect(
      trustedVisitorIp(request("192.0.2.3", true, { "cf-worker": "example.com" })),
    ).toBeUndefined();
    expect(trustedVisitorIp(request("192.0.2.3, 192.0.2.4", true))).toBeUndefined();
  });

  it("fails closed without setup and compares authenticated IPv4 addresses and IPv6 LAN subnets", async () => {
    expect(withOfficeNetwork(request("192.0.2.3", true), officeNetworkStatus)).toBe(
      "not_configured",
    );
    const [office, other] = await Promise.all([
      withOfficeNetwork(request("2001:db8::7", true), async () => {
        await Promise.resolve();
        return officeNetworkStatus("2001:0db8::1");
      }),
      withOfficeNetwork(request("192.0.2.4", true), async () => {
        await Promise.resolve();
        return officeNetworkStatus("2001:0db8::1");
      }),
    ]);
    expect(office).toBe("verified");
    expect(
      withOfficeNetwork(request("2001:db8:0:1::1", true), () => officeNetworkStatus("2001:db8::1")),
    ).toBe("off_network");
    expect(
      withOfficeNetwork(request("192.0.2.3", true), () => officeNetworkStatus("192.0.2.3")),
    ).toBe("verified");
    expect(other).toBe("off_network");
    expect(officeNetworkStatus("2001:0db8::1")).toBe("off_network");
  });
});
