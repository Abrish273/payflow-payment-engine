import dns from "node:dns/promises";
import net from "node:net";
import { env } from "../../../config/env";
import { AppError } from "../../../common/errors/app-error";

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) {
    return true;
  }

  const [a, b] = parts;

  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT

  return false;
}

function isPrivateOrReservedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    return isPrivateOrReservedIpv4(ip);
  }

  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === "::1" || normalized === "::") return true;
    if (normalized.startsWith("fe80:")) return true; // link-local
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // unique local
    if (normalized.startsWith("::ffff:")) {
      return isPrivateOrReservedIpv4(normalized.slice(7));
    }
    return false;
  }

  return true;
}

export async function assertSafeWebhookUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new AppError("Invalid webhook URL", 400, "INVALID_WEBHOOK_URL");
  }

  const isProd = env.NODE_ENV === "production";

  if (isProd && parsed.protocol !== "https:") {
    throw new AppError(
      "Webhook URL must use HTTPS",
      400,
      "INSECURE_WEBHOOK_URL",
    );
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new AppError(
      "Webhook URL must use HTTP or HTTPS",
      400,
      "INVALID_WEBHOOK_URL",
    );
  }

  if (parsed.username || parsed.password) {
    throw new AppError(
      "Webhook URL must not contain credentials",
      400,
      "INVALID_WEBHOOK_URL",
    );
  }

  const hostname = parsed.hostname.toLowerCase();

  // Always block cloud metadata hostnames/IPs.
  if (
    hostname === "169.254.169.254" ||
    hostname === "metadata.google.internal"
  ) {
    throw new AppError(
      "Webhook URL target is not allowed",
      400,
      "UNSAFE_WEBHOOK_URL",
    );
  }

  // In production, strictly block localhost and private/reserved IPs.
  if (isProd) {
    if (
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local")
    ) {
      throw new AppError(
        "Webhook URL cannot target localhost",
        400,
        "UNSAFE_WEBHOOK_URL",
      );
    }

    if (net.isIP(hostname) && isPrivateOrReservedIp(hostname)) {
      throw new AppError(
        "Webhook URL cannot target private or reserved IP addresses",
        400,
        "UNSAFE_WEBHOOK_URL",
      );
    }

    try {
      const addresses = await dns.lookup(hostname, { all: true });
      if (
        addresses.length === 0 ||
        addresses.some((addr) => isPrivateOrReservedIp(addr.address))
      ) {
        throw new AppError(
          "Webhook URL resolves to a disallowed IP address",
          400,
          "UNSAFE_WEBHOOK_URL",
        );
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(
        "Could not resolve webhook URL hostname",
        400,
        "UNRESOLVABLE_WEBHOOK_URL",
      );
    }
  }

  return parsed;
}
