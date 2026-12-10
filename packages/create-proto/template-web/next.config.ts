import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

// This Mac's own addresses on the local network, so a phone on the same Wi-Fi
// keeps live reload while you preview on it. Nothing wider than that.
const thisMac = Object.values(networkInterfaces())
  .flat()
  .filter((n) => n && n.family === "IPv4" && !n.internal)
  .map((n) => n!.address)
  .filter((ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip));

const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  allowedDevOrigins: thisMac,
};

export default nextConfig;
