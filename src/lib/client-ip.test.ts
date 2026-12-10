import { describe, expect, it } from "vitest";
import { clientIp, ipNetwork } from "./client-ip";

describe("client ip", () => {
  it("prefers the platform headers", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "6.6.6.6, 1.1.1.1", "x-real-ip": "2.2.2.2" }))).toBe("2.2.2.2");
    expect(clientIp(new Headers({ "x-forwarded-for": "6.6.6.6, 1.1.1.1" }))).toBe("6.6.6.6");
    expect(clientIp(new Headers())).toBeNull();
  });

  it("groups addresses by network", () => {
    expect(ipNetwork("103.21.244.17")).toBe("103.21.244.0/24");
    expect(ipNetwork("::ffff:103.21.244.17")).toBe("103.21.244.0/24");
    expect(ipNetwork("2405:201:c00a:1234:aaaa:bbbb:cccc:dddd")).toBe("2405:201:c00a:1234::/64");
    expect(ipNetwork("2405:201::1")).toBe("2405:201:0:0::/64");
    expect(ipNetwork("::1")).toBe("0:0:0:0::/64");
  });
});
