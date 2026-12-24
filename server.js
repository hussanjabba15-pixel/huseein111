// server.ts
import crypto3 from "crypto";
import dotenv from "dotenv";
import express from "express";
import http from "http";
import path2 from "path";
import { WebSocket, WebSocketServer } from "ws";

// server/geo.ts
import net from "net";
var ARABIC_COUNTRIES = {
  IQ: "\u0627\u0644\u0639\u0631\u0627\u0642",
  GB: "\u0627\u0644\u0645\u0645\u0644\u0643\u0629 \u0627\u0644\u0645\u062A\u062D\u062F\u0629",
  US: "\u0627\u0644\u0648\u0644\u0627\u064A\u0627\u062A \u0627\u0644\u0645\u062A\u062D\u062F\u0629",
  DE: "\u0623\u0644\u0645\u0627\u0646\u064A\u0627",
  SE: "\u0627\u0644\u0633\u0648\u064A\u062F",
  NL: "\u0647\u0648\u0644\u0646\u062F\u0627",
  FR: "\u0641\u0631\u0646\u0633\u0627",
  TR: "\u062A\u0631\u0643\u064A\u0627",
  AE: "\u0627\u0644\u0625\u0645\u0627\u0631\u0627\u062A",
  SA: "\u0627\u0644\u0633\u0639\u0648\u062F\u064A\u0629",
  JO: "\u0627\u0644\u0623\u0631\u062F\u0646",
  LB: "\u0644\u0628\u0646\u0627\u0646",
  EG: "\u0645\u0635\u0631",
  QA: "\u0642\u0637\u0631",
  KW: "\u0627\u0644\u0643\u0648\u064A\u062A",
  CA: "\u0643\u0646\u062F\u0627",
  AU: "\u0623\u0633\u062A\u0631\u0627\u0644\u064A\u0627",
  FI: "\u0641\u0646\u0644\u0646\u062F\u0627",
  NO: "\u0627\u0644\u0646\u0631\u0648\u064A\u062C",
  DK: "\u0627\u0644\u062F\u0646\u0645\u0627\u0631\u0643",
  AT: "\u0627\u0644\u0646\u0645\u0633\u0627",
  BE: "\u0628\u0644\u062C\u064A\u0643\u0627",
  CH: "\u0633\u0648\u064A\u0633\u0631\u0627",
  IT: "\u0625\u064A\u0637\u0627\u0644\u064A\u0627",
  ES: "\u0625\u0633\u0628\u0627\u0646\u064A\u0627",
  IR: "\u0625\u064A\u0631\u0627\u0646",
  SY: "\u0633\u0648\u0631\u064A\u0627",
  OM: "\u0639\u064F\u0645\u0627\u0646",
  BH: "\u0627\u0644\u0628\u062D\u0631\u064A\u0646",
  MY: "\u0645\u0627\u0644\u064A\u0632\u064A\u0627",
  RU: "\u0631\u0648\u0633\u064A\u0627",
  PL: "\u0628\u0648\u0644\u0646\u062F\u0627",
  IN: "\u0627\u0644\u0647\u0646\u062F",
  CN: "\u0627\u0644\u0635\u064A\u0646",
  JP: "\u0627\u0644\u064A\u0627\u0628\u0627\u0646",
  KR: "\u0643\u0648\u0631\u064A\u0627 \u0627\u0644\u062C\u0646\u0648\u0628\u064A\u0629",
  BR: "\u0627\u0644\u0628\u0631\u0627\u0632\u064A\u0644"
};
var geoCache = /* @__PURE__ */ new Map();
var MAX_GEO_CACHE_SIZE = 2e3;
function setGeoCache(ip, entry) {
  if (geoCache.size >= MAX_GEO_CACHE_SIZE) {
    const firstKey = geoCache.keys().next().value;
    if (firstKey) geoCache.delete(firstKey);
  }
  geoCache.set(ip, entry);
}
function extractClientIp(req) {
  const cfIp = req.headers["cf-connecting-ip"];
  if (typeof cfIp === "string" && cfIp.trim()) {
    return normalizeIp(cfIp.trim());
  }
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff.trim()) {
    const first = xff.split(",")[0]?.trim();
    if (first) return normalizeIp(first);
  } else if (Array.isArray(xff) && xff[0]) {
    const first = xff[0].split(",")[0]?.trim();
    if (first) return normalizeIp(first);
  }
  const realIp = req.headers["x-real-ip"];
  if (typeof realIp === "string" && realIp.trim()) {
    return normalizeIp(realIp.trim());
  }
  return normalizeIp(req.socket?.remoteAddress || "127.0.0.1");
}
function normalizeIp(raw) {
  let ip = raw.trim();
  if (ip.startsWith("::ffff:")) {
    ip = ip.slice(7);
  }
  const zoneIdx = ip.indexOf("%");
  if (zoneIdx !== -1) {
    ip = ip.slice(0, zoneIdx);
  }
  return ip || "127.0.0.1";
}
function isPrivateOrLocalIp(ip) {
  if (!ip) return true;
  if (ip === "127.0.0.1" || ip === "::1" || ip === "localhost" || ip === "0.0.0.0") {
    return true;
  }
  if (ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("169.254.")) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) {
    return true;
  }
  if (ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80:")) {
    return true;
  }
  return false;
}
function maskIp(ip) {
  if (!ip) return "*.*.*.*";
  if (ip.includes(":")) {
    const parts = ip.split(":").filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]}:${parts[1]}:*:*:*`;
    }
    return "::*";
  }
  const octets = ip.split(".");
  if (octets.length === 4) {
    return `${octets[0]}.${octets[1]}.*.*`;
  }
  return ip;
}
async function lookupGeoIp(ip) {
  if (net.isIP(ip) === 0) {
    return {
      countryCode: "IQ",
      countryName: "\u0627\u0644\u0639\u0631\u0627\u0642",
      city: "",
      isProxy: false,
      isHosting: false
    };
  }
  const cached = geoCache.get(ip);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      countryCode: cached.countryCode,
      countryName: cached.countryName,
      city: cached.city,
      isProxy: cached.isProxy,
      isHosting: cached.isHosting
    };
  }
  const controller1 = new AbortController();
  const timeout1 = setTimeout(() => controller1.abort(), 2400);
  try {
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
      signal: controller1.signal
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.country_code) {
        const cc = data.country_code.toUpperCase();
        const result = {
          countryCode: cc,
          countryName: ARABIC_COUNTRIES[cc] || data.country || cc,
          city: data.city || "",
          isProxy: Boolean(data.security?.vpn || data.security?.proxy || data.security?.tor),
          isHosting: Boolean(data.security?.hosting)
        };
        setGeoCache(ip, { ...result, expiresAt: Date.now() + 15 * 60 * 1e3 });
        return result;
      }
    }
  } catch {
  } finally {
    clearTimeout(timeout1);
  }
  const controller2 = new AbortController();
  const timeout2 = setTimeout(() => controller2.abort(), 2400);
  try {
    const res = await fetch(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,countryCode,country,city,proxy,hosting`,
      { signal: controller2.signal }
    );
    if (res.ok) {
      const data = await res.json();
      if (data.status === "success" && data.countryCode) {
        const cc = data.countryCode.toUpperCase();
        const result = {
          countryCode: cc,
          countryName: ARABIC_COUNTRIES[cc] || data.country || cc,
          city: data.city || "",
          isProxy: Boolean(data.proxy),
          isHosting: Boolean(data.hosting)
        };
        setGeoCache(ip, { ...result, expiresAt: Date.now() + 15 * 60 * 1e3 });
        return result;
      }
    }
  } catch {
  } finally {
    clearTimeout(timeout2);
  }
  return {
    countryCode: "IQ",
    countryName: "\u0627\u0644\u0639\u0631\u0627\u0642",
    city: "",
    isProxy: false,
    isHosting: false
  };
}
async function checkRequestGeo(req, hasValidExpatPass, options = {}) {
  const iraqOnlyEnabled = options.iraqOnlyEnabled !== false;
  const blockVpn = Boolean(options.blockVpn);
  const ip = extractClientIp(req);
  const ipMasked = maskIp(ip);
  if (isPrivateOrLocalIp(ip)) {
    return {
      allowed: true,
      countryCode: "IQ",
      countryName: "\u0627\u0644\u0639\u0631\u0627\u0642",
      city: "\u0628\u063A\u062F\u0627\u062F",
      ipMasked,
      isProxy: false,
      isHosting: false,
      reason: "LOCAL_DEV"
    };
  }
  if (hasValidExpatPass) {
    return {
      allowed: true,
      countryCode: "IQ",
      countryName: "\u062A\u0635\u0631\u064A\u062D \u0645\u063A\u062A\u0631\u0628",
      city: "",
      ipMasked,
      isProxy: false,
      isHosting: false,
      reason: "EXPAT_PASS"
    };
  }
  const lookup = await lookupGeoIp(ip);
  const isIraq = lookup.countryCode === "IQ";
  if (blockVpn && (lookup.isProxy || lookup.isHosting)) {
    return {
      allowed: false,
      countryCode: lookup.countryCode,
      countryName: lookup.countryName,
      city: lookup.city,
      ipMasked,
      isProxy: lookup.isProxy,
      isHosting: lookup.isHosting,
      reason: "VPN_BLOCKED"
    };
  }
  if (!iraqOnlyEnabled) {
    return {
      allowed: true,
      countryCode: lookup.countryCode,
      countryName: lookup.countryName,
      city: lookup.city,
      ipMasked,
      isProxy: lookup.isProxy,
      isHosting: lookup.isHosting,
      reason: isIraq ? "IRAQ_IP" : "EXPAT_PASS"
    };
  }
  return {
    allowed: isIraq,
    countryCode: lookup.countryCode,
    countryName: lookup.countryName,
    city: lookup.city,
    ipMasked,
    isProxy: lookup.isProxy,
    isHosting: lookup.isHosting,
    reason: isIraq ? "IRAQ_IP" : "NON_IRAQ_IP"
  };
}

// server/icebreakers.ts
var ROLE_LABELS = {
  venter: "\u0623\u0631\u064A\u062F \u0623\u0641\u0636\u0641\u0636",
  listener: "\u0645\u0633\u062A\u0639\u062F \u0623\u0633\u0645\u0639",
  chat: "\u0633\u0648\u0627\u0644\u0641 \u0639\u0627\u0645\u0629"
};
var INTERESTS = [
  {
    id: "stressed",
    emoji: "\u{1F327}\uFE0F",
    label: "\u0636\u063A\u0637 \u0648\u062A\u0641\u0643\u064A\u0631",
    fullLabel: "\u0636\u063A\u0637 \u0648\u062A\u0641\u0643\u064A\u0631",
    matchBanner: "\u062C\u0644\u0633\u0629 \u0647\u0627\u062F\u0626\u0629 \u0644\u062A\u062E\u0641\u064A\u0641 \u0627\u0644\u0636\u063A\u0637 \u0648\u0627\u0644\u062A\u0641\u0643\u064A\u0631"
  },
  {
    id: "talk",
    emoji: "\u2615",
    label: "\u0641\u0636\u0641\u0636\u0629 \u0645\u0641\u062A\u0648\u062D\u0629",
    fullLabel: "\u0641\u0636\u0641\u0636\u0629 \u0645\u0641\u062A\u0648\u062D\u0629",
    matchBanner: "\u0645\u0633\u0627\u062D\u0629 \u0641\u0636\u0641\u0636\u0629 \u0645\u0641\u062A\u0648\u062D\u0629 \u0648\u0628\u062F\u0648\u0646 \u0623\u062D\u0643\u0627\u0645"
  },
  {
    id: "study",
    emoji: "\u{1F4DA}",
    label: "\u062F\u0631\u0627\u0633\u0629 \u0648\u0634\u063A\u0644",
    fullLabel: "\u062F\u0631\u0627\u0633\u0629 \u0648\u0634\u063A\u0644",
    matchBanner: "\u062C\u0645\u0639\u062A\u0643\u0645 \u0647\u0645\u0648\u0645 \u0648\u0633\u0648\u0627\u0644\u0641 \u0627\u0644\u062F\u0631\u0627\u0633\u0629 \u0648\u0627\u0644\u0634\u063A\u0644"
  },
  {
    id: "relations",
    emoji: "\u{1F91D}",
    label: "\u0639\u0644\u0627\u0642\u0627\u062A \u0648\u0635\u062F\u0627\u0642\u0627\u062A",
    fullLabel: "\u0639\u0644\u0627\u0642\u0627\u062A \u0648\u0635\u062F\u0627\u0642\u0627\u062A",
    matchBanner: "\u062C\u0644\u0633\u0629 \u062D\u0648\u0644 \u0627\u0644\u0639\u0644\u0627\u0642\u0627\u062A \u0648\u0627\u0644\u0635\u062F\u0627\u0642\u0627\u062A"
  },
  {
    id: "night",
    emoji: "\u{1F319}",
    label: "\u0633\u0647\u0631 \u0622\u062E\u0631 \u0627\u0644\u0644\u064A\u0644",
    fullLabel: "\u0633\u0647\u0631 \u0622\u062E\u0631 \u0627\u0644\u0644\u064A\u0644",
    matchBanner: "\u0633\u0647\u0631\u0629 \u0647\u0627\u062F\u0626\u0629 \u0648\u0633\u0648\u0627\u0644\u0641 \u062A\u0627\u0644\u064A \u0627\u0644\u0644\u064A\u0644"
  },
  {
    id: "laugh",
    emoji: "\u{1F604}",
    label: "\u0648\u0646\u0633\u0629 \u0648\u0636\u062D\u0643",
    fullLabel: "\u0648\u0646\u0633\u0629 \u0648\u0636\u062D\u0643",
    matchBanner: "\u062C\u0645\u0639\u062A\u0643\u0645 \u0623\u062C\u0648\u0627\u0621 \u0627\u0644\u0648\u0646\u0633\u0629 \u0648\u062A\u063A\u064A\u064A\u0631 \u0627\u0644\u0645\u0632\u0627\u062C"
  },
  {
    id: "gaming",
    emoji: "\u{1F3AE}",
    label: "\u0623\u0644\u0639\u0627\u0628 \u0648\u0637\u0648\u0628\u0629",
    fullLabel: "\u0623\u0644\u0639\u0627\u0628 \u0648\u0637\u0648\u0628\u0629",
    matchBanner: "\u062C\u0645\u0639\u062A\u0643\u0645 \u0627\u0644\u0623\u0644\u0639\u0627\u0628 \u0648\u0627\u0644\u0631\u064A\u0627\u0636\u0629"
  }
];
var INTEREST_MAP = new Map(INTERESTS.map((i) => [i.id, i]));
var ICEBREAKER_TOPICS = [
  "\u0634\u0646\u0648 \u0623\u0643\u062B\u0631 \u0634\u064A \u0634\u0627\u063A\u0644 \u0628\u0627\u0644\u0643 \u0647\u0627\u0644\u0623\u064A\u0627\u0645 \u0648\u062A\u062D\u0633 \u0645\u0627 \u0644\u0643\u064A\u062A \u0623\u062D\u062F \u062A\u062D\u062C\u064A \u0648\u064A\u0627\u0647 \u0628\u064A\u0647\u061F",
  "\u0644\u0648 \u062A\u0643\u062F\u0631 \u062A\u0631\u062A\u0627\u062D \u0645\u0646 \u0634\u063A\u0644\u0629 \u0648\u062D\u062F\u0629 \u0634\u0627\u064A\u0644\u0647\u0627 \u0639\u0644\u0649 \u06AF\u0644\u0628\u0643 \u0627\u0644\u064A\u0648\u0645\u060C \u0634\u0646\u0648 \u062A\u0643\u0648\u0646\u061F",
  "\u0634\u0644\u0648\u0646 \u0686\u0627\u0646 \u064A\u0648\u0645\u0643 \u0641\u0639\u0644\u064A\u0627\u064B\u061F \u0627\u062D\u062C\u064A \u0628\u0635\u0631\u0627\u062D\u0629 \u0645\u0648 \u0628\u0633 \xAB\u0627\u0644\u062D\u0645\u062F \u0644\u0644\u0647 \u0632\u064A\u0646\xBB.",
  "\u0634\u0646\u0648 \u0627\u0644\u0645\u0648\u0642\u0641 \u0623\u0648 \u0627\u0644\u0643\u0644\u0645\u0629 \u0627\u0644\u0644\u064A \u062A\u0641\u0631\u062D\u0643 \u0648\u062A\u062E\u0641\u0641 \u0639\u0646\u0643 \u0644\u0645\u0627 \u062A\u062A\u0639\u0628\u061F",
  "\u062A\u062D\u0633 \u0646\u0641\u0633\u0643 \u0647\u0627\u0644\u0641\u062A\u0631\u0629 \u062A\u062D\u062A\u0627\u062C \u0646\u0635\u064A\u062D\u0629 \u0644\u0648 \u0628\u0633 \u0623\u062D\u062F \u064A\u0633\u0645\u0639\u0643 \u0628\u062F\u0648\u0646 \u0645\u0627 \u064A\u0642\u0627\u0637\u0639\u0643\u061F",
  "\u0634\u0646\u0648 \u0623\u0643\u062B\u0631 \u0634\u064A \u062A\u062A\u0645\u0646\u0649 \u0627\u0644\u0646\u0627\u0633 \u0627\u0644\u0644\u064A \u062D\u0648\u0627\u0644\u064A\u0643 \u064A\u0641\u0647\u0645\u0648\u0646\u0647 \u0639\u0646\u0643 \u0628\u062F\u0648\u0646 \u0645\u0627 \u062A\u0634\u0631\u062D\u0647\u061F",
  "\u0625\u0630\u0627 \u0686\u0646\u062A \u0645\u062A\u0636\u0627\u064A\u0642\u060C \u062A\u0641\u0636\u0644 \u062A\u062D\u062C\u064A \u0648\u064A\u0629 \u0634\u062E\u0635 \u0645\u0627 \u064A\u0639\u0631\u0641\u0643 \u0644\u0648 \u062A\u0638\u0644 \u0633\u0627\u0643\u062A \u0648\u062D\u062F\u0643\u061F",
  "\u0634\u0646\u0648 \u0627\u0644\u0639\u0627\u062F\u0629 \u0623\u0648 \u0627\u0644\u0645\u0643\u0627\u0646 \u0627\u0644\u0628\u0633\u064A\u0637 \u0627\u0644\u0644\u064A \u064A\u0647\u062F\u064A \u0628\u0627\u0644\u0643 \u0645\u0646 \u0643\u0644\u0634\u064A \u064A\u0635\u064A\u0631 \u0647\u0648\u0633\u0629\u061F",
  "\u0644\u0648 \u0631\u062C\u0639\u062A \u0644\u0642\u0628\u0644 \u0633\u0646\u0629\u060C \u0634\u0646\u0648 \u0627\u0644\u062F\u0631\u0633 \u0627\u0644\u0623\u0647\u0645 \u0627\u0644\u0644\u064A \u062A\u062A\u0645\u0646\u0649 \u0644\u0648 \u0643\u0646\u062A \u062A\u0639\u0631\u0641\u0647\u061F",
  "\u0634\u0646\u0648 \u0623\u0643\u062B\u0631 \u0637\u0645\u0648\u062D \u0623\u0648 \u0647\u062F\u0641 \u062D\u0627\u0633\u0633 \u0625\u0646\u0643 \u062A\u0639\u0628\u062A \u062D\u062A\u0649 \u062A\u0648\u0635\u0644\u0647 \u0648\u0628\u0639\u062F\u0643 \u0645\u0635\u0631\u0651 \u0639\u0644\u064A\u0647\u061F",
  "\u0645\u0646\u0648 \u0627\u0644\u0634\u062E\u0635 \u0627\u0644\u0644\u064A \u062A\u0631\u062A\u0627\u062D \u0628\u0633 \u0628\u0648\u062C\u0648\u062F\u0647 \u062D\u062A\u0649 \u0644\u0648 \u0645\u0627 \u062A\u062D\u062C\u0648\u0646 \u0634\u064A\u061F",
  "\u0634\u0646\u0648 \u0623\u0643\u062B\u0631 \u062E\u0648\u0641 \u0623\u0648 \u0642\u0644\u0642 \u064A\u0645\u0631 \u0628\u0628\u0627\u0644\u0643 \u0628\u0627\u0644\u0644\u064A\u0644 \u0645\u0646 \u062A\u0647\u062F\u0623 \u0627\u0644\u062F\u0646\u064A\u0627\u061F",
  "\u062A\u062D\u0633 \u0625\u0646\u0643 \u062A\u0646\u0637\u064A \u0623\u0643\u062B\u0631 \u0645\u0645\u0627 \u062A\u0627\u062E\u0630 \u0628\u0627\u0644\u0639\u0644\u0627\u0642\u0627\u062A\u060C \u0644\u0648 \u0645\u062A\u0648\u0627\u0632\u0646\u061F",
  "\u0634\u0646\u0648 \u0627\u0644\u0642\u0631\u0627\u0631 \u0627\u0644\u0644\u064A \u0623\u062C\u0651\u0644\u062A\u0647 \u0647\u0648\u0627\u064A\u0629 \u0648\u062A\u0639\u0631\u0641 \u0625\u0646\u0643 \u0644\u0627\u0632\u0645 \u062A\u0627\u062E\u0630\u0647 \u0642\u0631\u064A\u0628\u061F",
  "\u062C\u0627\u064A \u0645\u0647\u064A\u0644 \u0648\u062A\u0647\u062F\u0626\u0629 \u0628\u0627\u0644\u060C \u0644\u0648 \u0643\u0647\u0648\u0629 \u0633\u0627\u062F\u0629 \u0648\u0633\u0647\u0631\u061F \u0634\u0646\u0648 \u064A\u0645\u062B\u0651\u0644 \u0645\u0632\u0627\u062C\u0643 \u0647\u0633\u0629\u061F",
  "\u0634\u0646\u0648 \u0623\u062D\u0644\u0649 \u062A\u0641\u0635\u064A\u0644\u0629 \u0635\u063A\u064A\u0631\u0629 \u0635\u0627\u0631\u062A \u0648\u064A\u0627\u0643 \u0647\u0627\u0644\u0623\u0633\u0628\u0648\u0639 \u062D\u062A\u0649 \u0644\u0648 \u0643\u0644\u0634 \u0628\u0633\u064A\u0637\u0629\u061F",
  "\u0644\u0648 \u0643\u062F\u0631\u062A \u062A\u0633\u0627\u0641\u0631 \u0644\u0623\u064A \u0645\u0643\u0627\u0646 \u0647\u0627\u062F\u0626 \u0628\u0627\u0644\u0639\u0631\u0627\u0642 \u0623\u0633\u0628\u0648\u0639 \u0643\u0627\u0645\u0644 \u0648\u062D\u062F\u0643\u060C \u0648\u064A\u0646 \u062A\u0631\u0648\u062D\u061F",
  "\u0634\u0646\u0648 \u0627\u0644\u0646\u0635\u064A\u062D\u0629 \u0627\u0644\u0644\u064A \u062A\u0646\u0637\u064A\u0647\u0627 \u0644\u0646\u0641\u0633\u0643 \u0647\u0633\u0629 \u0644\u0648 \u0686\u0646\u062A \u062A\u062D\u062C\u064A \u0648\u064A\u0629 \u0635\u062F\u064A\u0642\u0643 \u0627\u0644\u0645\u0642\u0631\u0628\u061F",
  "\u0623\u0643\u0648 \u0634\u064A \u062D\u0644\u0648 \u062A\u0646\u062A\u0638\u0631\u0647 \u0628\u0627\u0644\u0623\u064A\u0627\u0645 \u0627\u0644\u062C\u0627\u064A\u0629\u061F \u0634\u0627\u0631\u0643\u0646\u0627 \u0625\u064A\u0627\u0647.",
  "\u0634\u0646\u0648 \u0623\u0643\u062B\u0631 \u0623\u063A\u0646\u064A\u0629 \u0623\u0648 \u0645\u0642\u0637\u0639 \u0635\u0648\u062A\u064A \u064A\u0631\u062C\u0639\u0644\u0643 \u0627\u0644\u0647\u062F\u0648\u0621 \u0643\u0644\u0645\u0627 \u062A\u0633\u0645\u0639\u0647\u061F",
  "\u0628\u0631\u0623\u064A\u0643 \u0634\u0646\u0648 \u0627\u0644\u0641\u0631\u0642 \u0628\u064A\u0646 \u0625\u0646\u0643 \u062A\u0643\u0648\u0646 \u0648\u062D\u064A\u062F \u0648\u0625\u0646\u0643 \u062A\u062D\u0633 \u0628\u0627\u0644\u0648\u062D\u062F\u0629 \u062D\u062A\u0649 \u0628\u064A\u0646 \u0627\u0644\u0646\u0627\u0633\u061F",
  "\u0634\u0646\u0648 \u0627\u0644\u0634\u063A\u0644\u0629 \u0627\u0644\u0644\u064A \u0643\u0644\u0645\u0627 \u062A\u062A\u0630\u0643\u0631\u0647\u0627 \u062A\u0628\u062A\u0633\u0645 \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B\u061F",
  "\u0644\u0648 \u0639\u0646\u062F\u0643 \u0633\u0627\u0639\u0629 \u0643\u0627\u0645\u0644\u0629 \u0628\u0644\u0627 \u062A\u0644\u0641\u0648\u0646 \u0648\u0644\u0627 \u0625\u0634\u0639\u0627\u0631\u0627\u062A\u060C \u0634\u0644\u0648\u0646 \u062A\u0635\u0631\u0641\u0647\u0627\u061F",
  "\u0634\u0646\u0648 \u0627\u0644\u0635\u0641\u0629 \u0627\u0644\u0644\u064A \u062A\u062D\u0628\u0647\u0627 \u0628\u0646\u0641\u0633\u0643 \u0623\u0643\u062B\u0631 \u0634\u064A\u060C \u0648\u0634\u0646\u0648 \u0627\u0644\u0635\u0641\u0629 \u0627\u0644\u0644\u064A \u062A\u062D\u0627\u0648\u0644 \u062A\u063A\u064A\u0651\u0631\u0647\u0627\u061F"
];
function pickRandomIcebreaker(lastText) {
  const candidates = ICEBREAKER_TOPICS.filter((t) => t !== lastText);
  const pool = candidates.length > 0 ? candidates : ICEBREAKER_TOPICS;
  return pool[Math.floor(Math.random() * pool.length)];
}

// server/moderation.ts
var DEFAULT_POLICY = {
  blockLinks: true,
  blockPhones: true,
  strictProfanity: true,
  antiBlackmail: true,
  customBannedWords: []
};
function normalizeForModeration(input) {
  return input.normalize("NFKC").replace(/[٠-٩]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 1632 + 48)).replace(/[۰-۹]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 1776 + 48)).replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\u061C\uFEFF]/g, "").replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[أإآٱ]/g, "\u0627").replace(/ة/g, "\u0647").replace(/[ىئ]/g, "\u064A").replace(/ؤ/g, "\u0648").replace(/[گک]/g, "\u0643").replace(/چ/g, "\u062C").replace(/پ/g, "\u0628").replace(/ڤ/g, "\u0641").replace(/ژ/g, "\u0632").replace(/(.)\1{2,}/g, "$1").toLowerCase();
}
var LINK_RE = /(?:https?:\/\/\S+|\bwww\.[a-z0-9-]+|\b(?:t\.me|telegram\.me|wa\.me|bit\.ly|tinyurl\.com|youtu\.be|discord\.gg|snapchat\.com|instagram\.com|tiktok\.com|facebook\.com|x\.com)(?:\/|\b)|\b[a-z0-9-]{2,}\.(?:com|net|org|io|xyz|gg|me|app|site|link|info|online|shop|vip)\b|\b[a-z0-9-]{2,}\s*(?:\.|dot|دوت)\s*(?:com|net|org|io|me|iq|gg)\b)/i;
var PHONE_RE = /(?:\+?964[\s.-]*7[3-9][\s.-]*\d[\s.-]*\d{3}[\s.-]*\d{4}|\b07[3-9][\s.-]*\d{2}[\s.-]*\d{3}[\s.-]*\d{3}\b|\b07[3-9]\d{8}\b|\+?\d[\d\s.-]{8,14}\d)/;
var HANDLE_RE = /(?:^|\s)@[a-z0-9_.]{4,30}\b|(?:حسابي|انست[اه]|سنابي?|تلي(?:غرام|جرام)?|يوزر[ي]?|واتس(?:اب)?)\s*[:=-]?\s*[a-z0-9_.]{4,}/i;
var PROFANITY_PATTERNS = [
  /(?:^|[^\u0600-\u06FF])(?:ال)?(?:كحبه|قحبه|كسمك|كس\s*امك|كس\s*اختك|كسختك|شرموط[ه]?|منيوك|منيوج|كواد|قواد|ابن\s*الكلب|ابن\s*الكحبه|ابن\s*الزنا|عاهر[ه]?|زبال[ه]?)(?=$|[^\u0600-\u06FF])/i,
  /(?:^|[^\u0600-\u06FF])(?:انيك|ينيك|تنيك|نيج|اتنيج|ينيج|زبي|زبك|عيري|عيرك|طيزي|طيزك|طيز|كسك|كسي)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:fuck(?:ing|er|ed|s)?|bitch(?:es)?|cunt|whore|slut|dickhead|motherfucker|asshole|bastard|ksmk)\b/i
];
var SEXUAL_PATTERNS = [
  /(?:^|[^\u0600-\u06FF])(?:سكس|نودز|بورن|هورني|اباحي[ه]?|افلام\s*اباحيه|مشتهي[ه]?\s*(?:سكس|نيج|جنس)|دردشه\s*جنسيه|فيديو\s*سكس|صور\s*عاريه|تعري)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:horny|nudes|send\s+nudes|porn|sex\s*chat|onlyfans|sexting|xxx)\b/i
];
var EXTORTION_PATTERNS = [
  /(?:^|[^\u0600-\u06FF])(?:افضحك|افضحج|هكر|اهكرك|اهكرج|اطلع\s*موقعك|اطلع\s*عنوانك|ابتزاز|ابتزك|ابعت\s*صورك|انشر\s*صورك|اكتلك|اذبحك|اغتصبك)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:doxx|blackmail|extort|leak\s+your|i\s+will\s+kill\s+you|hack\s+you)\b/i
];
var SUICIDE_PATTERNS = [
  /(?:^|[^\u0600-\u06FF])(?:انتحر|انتحار|اقتل\s*نفسي|اقتل\s*روحي|انهي\s*حياتي|اشنق\s*نفسي|اموت\s*نفسي|اريد\s*اموت|ما\s*اريد\s*اعيش)(?=$|[^\u0600-\u06FF])/i,
  /\b(?:kill\s+myself|commit\s+suicide|suicide|want\s+to\s+die|end\s+my\s+life)\b/i
];
function checkMessageModeration(text, policy = {}) {
  try {
    if (!text || typeof text !== "string") return { allowed: true };
    const trimmed = text.trim();
    if (!trimmed) return { allowed: true };
    const cfg = { ...DEFAULT_POLICY, ...policy };
    const normalized = normalizeForModeration(trimmed);
    const collapsedSpaces = normalized.replace(/[^\u0600-\u06FFa-z0-9]/gi, "");
    for (const pattern of SUICIDE_PATTERNS) {
      if (pattern.test(normalized)) {
        return {
          allowed: false,
          category: "SUICIDE",
          severity: "crisis",
          supportNotice: true,
          reason: "\u0646\u062D\u0633 \u0628\u064A\u0643 \u0648\u0628\u062B\u0642\u0644 \u0627\u0644\u0644\u062D\u0638\u0629\u060C \u0644\u0643\u0646\u0643 \u0645\u0648 \u0648\u062D\u062F\u0643. \u062A\u0648\u0627\u0635\u0644 \u0641\u0648\u0631\u0627\u064B \u0645\u0639 \u0634\u062E\u0635 \u0642\u0631\u064A\u0628 \u062A\u062B\u0642 \u0628\u064A\u0647 \u0623\u0648 \u062C\u0647\u0629 \u062F\u0639\u0645 \u0646\u0641\u0633\u064A \u0645\u062E\u062A\u0635\u0629 \u062F\u0627\u062E\u0644 \u0628\u0644\u062F\u0643 \u2014 \u062D\u064A\u0627\u062A\u0643 \u063A\u0627\u0644\u064A\u0629 \u0648\u062A\u0633\u062A\u0627\u0647\u0644 \u0627\u0644\u0645\u0633\u0627\u0646\u062F\u0629."
        };
      }
    }
    if (cfg.antiBlackmail) {
      for (const pattern of EXTORTION_PATTERNS) {
        if (pattern.test(normalized)) {
          return {
            allowed: false,
            category: "EXTORTION",
            severity: "high",
            reason: "\u0646\u0638\u0627\u0645 \u0627\u0644\u062D\u0645\u0627\u064A\u0629 \u062D\u062C\u0628 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0628\u0633\u0628\u0628 \u0627\u0634\u062A\u0628\u0627\u0647 \u062A\u0647\u062F\u064A\u062F \u0623\u0648 \u0627\u0628\u062A\u0632\u0627\u0632 \u0623\u0648 \u0645\u062D\u0627\u0648\u0644\u0629 \u062A\u062A\u0628\u0651\u0639."
          };
        }
      }
    }
    if (cfg.blockLinks && LINK_RE.test(normalized)) {
      return {
        allowed: false,
        category: "LINK",
        severity: "medium",
        reason: "\u064A\u064F\u0645\u0646\u0639 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0631\u0648\u0627\u0628\u0637 \u0627\u0644\u062E\u0627\u0631\u062C\u064A\u0629 \u062D\u0641\u0627\u0638\u0627\u064B \u0639\u0644\u0649 \u062E\u0635\u0648\u0635\u064A\u0629 \u0648\u0623\u0645\u0627\u0646 \u0627\u0644\u062C\u0645\u064A\u0639."
      };
    }
    if (cfg.blockPhones && (PHONE_RE.test(normalized) || HANDLE_RE.test(normalized))) {
      return {
        allowed: false,
        category: "PHONE",
        severity: "medium",
        reason: "\u0646\u0638\u0627\u0645 \u0627\u0644\u062D\u0645\u0627\u064A\u0629 \u064A\u0645\u0646\u0639 \u0645\u0634\u0627\u0631\u0643\u0629 \u0623\u0631\u0642\u0627\u0645 \u0627\u0644\u0647\u0648\u0627\u062A\u0641 \u0623\u0648 \u0627\u0644\u0645\u0639\u0631\u0651\u0641\u0627\u062A \u0627\u0644\u062E\u0627\u0631\u062C\u064A\u0629 \u0644\u062D\u0645\u0627\u064A\u0629 \u062E\u0635\u0648\u0635\u064A\u062A\u0643."
      };
    }
    if (cfg.strictProfanity) {
      for (const pattern of PROFANITY_PATTERNS) {
        if (pattern.test(normalized)) {
          return {
            allowed: false,
            category: "PROFANITY",
            severity: "high",
            reason: "\u062A\u0645 \u062D\u062C\u0628 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0644\u0627\u062D\u062A\u0648\u0627\u0626\u0647\u0627 \u0639\u0644\u0649 \u0623\u0644\u0641\u0627\u0638 \u0645\u0633\u064A\u0626\u0629 \u062A\u062E\u0627\u0644\u0641 \u0645\u064A\u062B\u0627\u0642 \u0641\u0636\u0641\u0636."
          };
        }
      }
      for (const pattern of SEXUAL_PATTERNS) {
        if (pattern.test(normalized)) {
          return {
            allowed: false,
            category: "SEXUAL",
            severity: "high",
            reason: "\u062A\u0645 \u062D\u062C\u0628 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0644\u0627\u062D\u062A\u0648\u0627\u0626\u0647\u0627 \u0639\u0644\u0649 \u0645\u062D\u062A\u0648\u0649 \u063A\u064A\u0631 \u0644\u0627\u0626\u0642 \u0623\u0648 \u062C\u0646\u0633\u064A."
          };
        }
      }
    }
    if (cfg.customBannedWords.length > 0) {
      for (const rawWord of cfg.customBannedWords) {
        const w = normalizeForModeration(rawWord).trim();
        if (!w || w.length < 2) continue;
        const wCompact = w.replace(/[^\u0600-\u06FFa-z0-9]/gi, "");
        if (normalized.includes(w) || wCompact.length >= 3 && collapsedSpaces.includes(wCompact)) {
          return {
            allowed: false,
            category: "CUSTOM",
            severity: "medium",
            reason: "\u062A\u0645 \u062D\u062C\u0628 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0644\u0623\u0646\u0647\u0627 \u062A\u062D\u062A\u0648\u064A \u0639\u0644\u0649 \u0639\u0628\u0627\u0631\u0629 \u0645\u062D\u0638\u0648\u0631\u0629 \u0645\u0646 \u0642\u0628\u0644 \u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u0645\u0646\u0635\u0629."
          };
        }
      }
    }
    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}
var NAME_ASK_PATTERNS = [
  /(?:^|[^\u0600-\u06FF])(?:شسمك|شسمج|شسمك\?|شسمج\?|شسمكم)(?=$|[^\u0600-\u06FF])/,
  /(?:^|[^\u0600-\u06FF])(?:شنو|شو|ايش|وش|شنوا|شنهو|ما|ماهو|ايه|ممكن|كلي|كللي|قولي|قلي|اعطيني|عطني|نطيني|اريد|ابغي|ابي|ودي)\s*(?:هو\s*)?(?:اسمك|اسمج|الاسم|اسمك\s*الحقيقي|اسمج\s*الحقيقي|اسمك\s*الكامل|اسمج\s*الكامل|لقبك|لقبج|كنيتك)(?=$|[^\u0600-\u06FF])/,
  /(?:^|[^\u0600-\u06FF])(?:اسمك|اسمج)\s*(?:شنو|شو|ايش|وش|ايه|منو|ماذا|الحقيقي|الكامل|بالحقيقه|بس|ممكن|\?+|؟+)(?=$|[^\u0600-\u06FF])/,
  /(?:^|[^\u0600-\u06FF])(?:^|\s)(?:اسمك|اسمج)(?:\s*[\?؟!.]*)?$/,
  /(?:^|[^\u0600-\u06FF])(?:شنو|شو|بشنو|شلون|كيف)\s*(?:اناديك|اناديج|اسميك|اسميج)(?=$|[^\u0600-\u06FF])/,
  /(?:^|[^\u0600-\u06FF])(?:عرفني|عرفيني)\s*(?:بنفسك|بنفسج|عليك|عليج|باسمك|باسمج)(?=$|[^\u0600-\u06FF])/,
  /(?:^|[^\u0600-\u06FF])(?:الاسم\s*الحقيقي|الاسم\s*الكامل|اسم\s*العائله|اسمك\s*الاول|اسمج\s*الاول)(?=$|[^\u0600-\u06FF])/,
  /\b(?:what(?:'s|s|\s+is)\s+(?:your|ur)\s+name|tell\s+me\s+(?:your|ur)\s+name|can\s+i\s+(?:have|know|get)\s+(?:your|ur)\s+name|may\s+i\s+know\s+(?:your|ur)\s+name|(?:your|ur)\s+(?:real|first|full)\s+name|what\s+(?:should|can)\s+i\s+call\s+you|who\s+are\s+you)\b/i,
  /^(?:your|ur)\s+name\s*\?*$/i
];
function checkNameQuestionViolation(text) {
  if (!text || typeof text !== "string") return false;
  const trimmed = text.trim();
  if (!trimmed) return false;
  const normalized = normalizeForModeration(trimmed).replace(/[.,،؛:!"'`~()\[\]{}]+/g, " ").replace(/\s+/g, " ").trim();
  if (!normalized) return false;
  for (const pat of NAME_ASK_PATTERNS) {
    if (pat.test(normalized)) return true;
  }
  return false;
}

// server/security.ts
import crypto from "crypto";
var CONTROL_BIDI_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;
function sanitizePlainText(input, maxLen) {
  if (typeof input !== "string") return "";
  return input.normalize("NFC").replace(CONTROL_BIDI_RE, "").replace(/\r\n/g, "\n").trim().slice(0, maxLen);
}
function hashIpAddress(ip, salt) {
  return crypto.createHash("sha256").update(`${salt}::${ip.trim().toLowerCase()}`).digest("hex").slice(0, 24);
}
var securityHeadersMiddleware = (_req, res, next) => {
  const isProd = process.env.NODE_ENV === "production";
  const scriptSrc = isProd ? "'self' 'unsafe-inline' https://apis.google.com https://www.gstatic.com https://accounts.google.com" : "'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://www.gstatic.com https://accounts.google.com";
  const csp = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https:",
    "connect-src 'self' ws: wss: https:",
    "frame-src 'self' https://gen-lang-client-0961280142.firebaseapp.com https://*.firebaseapp.com https://accounts.google.com https://apis.google.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://accounts.google.com https://*.firebaseapp.com"
  ].join("; ");
  res.setHeader("Content-Security-Policy", csp);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()"
  );
  res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  res.removeHeader("X-Powered-By");
  next();
};
var apiSecurityHeadersMiddleware = (_req, res, next) => {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  next();
};
function getHeaderHost(val) {
  if (typeof val === "string") return val.split(",")[0].trim().toLowerCase();
  if (Array.isArray(val) && val[0]) return val[0].split(",")[0].trim().toLowerCase();
  return "";
}
function isAllowedOrigin(req) {
  const rawOrigin = req.headers.origin;
  if (!rawOrigin || typeof rawOrigin !== "string") return true;
  if (rawOrigin === "null") return false;
  try {
    const parsed = new URL(rawOrigin);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const originHost = parsed.host.toLowerCase();
    const originHostname = parsed.hostname.toLowerCase();
    const allowedHosts = /* @__PURE__ */ new Set();
    const reqHost = getHeaderHost(req.headers.host);
    const fwdHost = getHeaderHost(req.headers["x-forwarded-host"]);
    if (reqHost) allowedHosts.add(reqHost);
    if (fwdHost) allowedHosts.add(fwdHost);
    const appUrl = process.env.APP_URL?.trim();
    if (appUrl && /^https?:\/\//i.test(appUrl)) {
      try {
        allowedHosts.add(new URL(appUrl).host.toLowerCase());
      } catch {
      }
    }
    if (allowedHosts.has(originHost)) return true;
    if (process.env.NODE_ENV !== "production") {
      const isLoopback = (h) => h === "localhost" || h === "127.0.0.1" || h === "::1";
      if (isLoopback(originHostname)) {
        for (const h of allowedHosts) {
          const allowedName = h.split(":")[0];
          if (isLoopback(allowedName)) return true;
        }
      }
    }
    return false;
  } catch {
    return false;
  }
}
var strictOriginMiddleware = (req, res, next) => {
  const origin = req.headers.origin;
  if (req.method === "OPTIONS") {
    if (origin && isAllowedOrigin(req)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Content-Type, Authorization, X-User-Token, X-Expat-Pass, X-Launch-Pass"
      );
      res.setHeader("Access-Control-Max-Age", "600");
      res.status(204).end();
      return;
    }
    res.status(403).json({ ok: false, message: "\u0645\u0635\u062F\u0631 \u0627\u0644\u0637\u0644\u0628 \u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0628\u0647." });
    return;
  }
  if (origin && !isAllowedOrigin(req)) {
    res.status(403).json({ ok: false, message: "\u062A\u0645 \u0631\u0641\u0636 \u0627\u0644\u0637\u0644\u0628 \u0644\u0623\u0633\u0628\u0627\u0628 \u0623\u0645\u0646\u064A\u0629 (\u0645\u0635\u062F\u0631 \u063A\u064A\u0631 \u0645\u0648\u062B\u0648\u0642)." });
    return;
  }
  if (origin && isAllowedOrigin(req)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  next();
};
var SlidingWindowLimiter = class {
  constructor(maxHits, windowMs, blockMs = 0) {
    this.buckets = /* @__PURE__ */ new Map();
    this.maxHits = maxHits;
    this.windowMs = windowMs;
    this.blockMs = blockMs;
  }
  check(key) {
    const now = Date.now();
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { timestamps: [], blockedUntil: 0 };
      this.buckets.set(key, bucket);
    }
    if (bucket.blockedUntil > now) {
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((bucket.blockedUntil - now) / 1e3)),
        remaining: 0
      };
    }
    const cutoff = now - this.windowMs;
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);
    if (bucket.timestamps.length >= this.maxHits) {
      if (this.blockMs > 0) {
        bucket.blockedUntil = now + this.blockMs;
      }
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil((this.blockMs || this.windowMs) / 1e3)),
        remaining: 0
      };
    }
    bucket.timestamps.push(now);
    return {
      allowed: true,
      retryAfterSec: 0,
      remaining: Math.max(0, this.maxHits - bucket.timestamps.length)
    };
  }
  isBlocked(key) {
    const bucket = this.buckets.get(key);
    if (!bucket) return { blocked: false, retryAfterSec: 0 };
    const now = Date.now();
    if (bucket.blockedUntil > now) {
      return {
        blocked: true,
        retryAfterSec: Math.max(1, Math.ceil((bucket.blockedUntil - now) / 1e3))
      };
    }
    return { blocked: false, retryAfterSec: 0 };
  }
  reset(key) {
    this.buckets.delete(key);
  }
  cleanup() {
    const now = Date.now();
    const cutoff = now - this.windowMs * 2;
    for (const [k, b] of this.buckets.entries()) {
      const hasRecent = b.timestamps.some((ts) => ts > cutoff);
      if (!hasRecent && b.blockedUntil <= now) {
        this.buckets.delete(k);
      }
    }
  }
};
var MessageFloodGuard = class {
  constructor(maxPerWindow = 6, windowMs = 4e3) {
    this.history = /* @__PURE__ */ new Map();
    this.maxPerWindow = maxPerWindow;
    this.windowMs = windowMs;
  }
  inspect(clientId, text) {
    const now = Date.now();
    const norm = text.trim().toLowerCase().replace(/\s+/g, " ");
    const cutoff = now - this.windowMs;
    const prev = (this.history.get(clientId) || []).filter((entry) => entry.ts > cutoff);
    if (prev.length >= this.maxPerWindow) {
      return {
        allowed: false,
        reason: "FLOOD",
        message: "\u0623\u0631\u0633\u0644\u062A \u0631\u0633\u0627\u0626\u0644 \u0628\u0633\u0631\u0639\u0629 \u0639\u0627\u0644\u064A\u0629. \u062A\u0645\u0647\u0651\u0644 \u0642\u0644\u064A\u0644\u0627\u064B \u0644\u0644\u062D\u0641\u0627\u0638 \u0639\u0644\u0649 \u0647\u062F\u0648\u0621 \u0627\u0644\u062C\u0644\u0633\u0629."
      };
    }
    const recentDupes = prev.filter((entry) => entry.norm === norm && norm.length >= 3).length;
    if (recentDupes >= 2) {
      return {
        allowed: false,
        reason: "DUPLICATE",
        message: "\u062A\u0645 \u0645\u0646\u0639 \u062A\u0643\u0631\u0627\u0631 \u0646\u0641\u0633 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0639\u062F\u0629 \u0645\u0631\u0627\u062A \u0645\u062A\u062A\u0627\u0644\u064A\u0629."
      };
    }
    prev.push({ ts: now, norm });
    this.history.set(clientId, prev);
    return { allowed: true };
  }
  clearClient(clientId) {
    this.history.delete(clientId);
  }
};

// server/ai.ts
import { GoogleGenAI } from "@google/genai";
var HARMONY_MODEL = "gemini-helium";
var DEFAULT_OPENAI_COMPAT_BASE = "https://api.openai.com/v1";
var DEFAULT_OPENAI_COMPAT_MODEL = "gpt-4o-mini";
var cachedClient = null;
var cachedKey = "";
function sanitizeHttpsBaseUrl(raw) {
  const candidate = (raw || "").trim() || DEFAULT_OPENAI_COMPAT_BASE;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:") return "";
    return parsed.toString().replace(/\/+$/, "");
  } catch {
    return "";
  }
}
function getAiProviderStatus() {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const openaiKey = process.env.AI_API_KEY?.trim() || "";
  const openaiBase = sanitizeHttpsBaseUrl(process.env.AI_BASE_URL);
  const openaiCompatConfigured = Boolean(openaiKey && openaiBase);
  const preferred = (process.env.AI_PROVIDER || "").trim().toLowerCase();
  let activeProvider = "none";
  if (preferred === "openai_compat" && openaiCompatConfigured) {
    activeProvider = "openai_compat";
  } else if (preferred === "gemini" && geminiConfigured) {
    activeProvider = "gemini";
  } else if (geminiConfigured) {
    activeProvider = "gemini";
  } else if (openaiCompatConfigured) {
    activeProvider = "openai_compat";
  }
  const activeModel = activeProvider === "gemini" ? HARMONY_MODEL : activeProvider === "openai_compat" ? (process.env.AI_MODEL || "").trim() || DEFAULT_OPENAI_COMPAT_MODEL : "";
  return {
    configured: activeProvider !== "none",
    activeProvider,
    geminiConfigured,
    openaiCompatConfigured,
    activeModel
  };
}
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
  if (!apiKey) {
    throw Object.assign(new Error("\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631 \u062D\u0627\u0644\u064A\u0627\u064B \u0639\u0644\u0649 \u0627\u0644\u062E\u0627\u062F\u0645."), {
      status: 503,
      code: "AI_KEY_MISSING"
    });
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}
function extractJsonObject(raw) {
  const text = (raw || "").trim();
  if (!text) throw new Error("\u0644\u0645 \u064A\u064F\u0631\u062C\u0639 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0646\u062A\u064A\u062C\u0629.");
  const cleaned = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  const jsonSlice = start !== -1 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  return JSON.parse(jsonSlice);
}
function clampScore(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return 70;
  return Math.max(15, Math.min(99, Math.round(num)));
}
function mapAiError(err) {
  const anyErr = err;
  if (anyErr?.code === "AI_KEY_MISSING") {
    return { status: 503, message: anyErr.message || "\u0645\u064A\u0632\u0629 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u063A\u064A\u0631 \u0645\u0641\u0639\u0644\u0629 \u062D\u0627\u0644\u064A\u0627\u064B." };
  }
  const msg = String(anyErr?.message || "");
  if (msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
    return { status: 429, message: "\u0648\u0635\u0644\u0646\u0627 \u0644\u0644\u062D\u062F \u0627\u0644\u0645\u0624\u0642\u062A \u0644\u0637\u0644\u0628\u0627\u062A \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A. \u062D\u0627\u0648\u0644 \u0628\u0639\u062F \u062F\u0642\u064A\u0642\u0629." };
  }
  if (msg.includes("401") || msg.includes("403") || msg.includes("API_KEY_INVALID") || msg.includes("PERMISSION_DENIED")) {
    return { status: 503, message: "\u062A\u0639\u0630\u0631 \u0627\u0644\u062A\u062D\u0642\u0642 \u0645\u0646 \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0639\u0644\u0649 \u0627\u0644\u062E\u0627\u062F\u0645." };
  }
  if (msg.includes("503") || msg.includes("UNAVAILABLE") || msg.includes("high demand")) {
    return { status: 503, message: "\u0645\u062D\u0631\u0643 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0639\u0644\u064A\u0647 \u0636\u063A\u0637 \u0644\u062D\u0638\u064A \u062D\u0627\u0644\u064A\u0627\u064B. \u062C\u0631\u0651\u0628 \u0628\u0639\u062F \u062B\u0648\u0627\u0646\u064D." };
  }
  return { status: 502, message: "\u062A\u0639\u0630\u0631 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u0645\u062D\u0631\u0643 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u062D\u0627\u0644\u064A\u0627\u064B. \u062D\u0627\u0648\u0644 \u0645\u0631\u0629 \u062B\u0627\u0646\u064A\u0629." };
}
async function callOpenAiCompatibleJson(params) {
  const apiKey = process.env.AI_API_KEY?.trim() || "";
  const baseUrl = sanitizeHttpsBaseUrl(process.env.AI_BASE_URL);
  const model = (process.env.AI_MODEL || "").trim() || DEFAULT_OPENAI_COMPAT_MODEL;
  if (!apiKey || !baseUrl) {
    throw Object.assign(new Error("\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631 \u062D\u0627\u0644\u064A\u0627\u064B \u0639\u0644\u0649 \u0627\u0644\u062E\u0627\u062F\u0645."), {
      status: 503,
      code: "AI_KEY_MISSING"
    });
  }
  const endpoint = baseUrl.endsWith("/chat/completions") ? baseUrl : `${baseUrl}/chat/completions`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2e4);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `${params.systemInstruction}
\u0623\u0639\u062F \u0641\u0642\u0637 \u0643\u0627\u0626\u0646 JSON \u0635\u062D\u064A\u062D \u064A\u0637\u0627\u0628\u0642 \u0627\u0644\u0635\u064A\u063A\u0629 \u0627\u0644\u062A\u0627\u0644\u064A\u0629:
${params.schemaHint}`
          },
          { role: "user", content: params.prompt }
        ]
      })
    });
    if (!res.ok) {
      throw Object.assign(new Error(`UPSTREAM_${res.status}`), { status: res.status });
    }
    const data = await res.json();
    const raw = data?.choices?.[0]?.message?.content;
    return extractJsonObject(raw);
  } finally {
    clearTimeout(timeout);
  }
}
async function runStructuredAi(params) {
  const status = getAiProviderStatus();
  if (!status.configured) {
    throw Object.assign(new Error("\u0645\u0641\u062A\u0627\u062D \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u063A\u064A\u0631 \u0645\u062A\u0648\u0641\u0631 \u062D\u0627\u0644\u064A\u0627\u064B \u0639\u0644\u0649 \u0627\u0644\u062E\u0627\u062F\u0645."), {
      status: 503,
      code: "AI_KEY_MISSING"
    });
  }
  if (status.activeProvider === "openai_compat") {
    return callOpenAiCompatibleJson({
      systemInstruction: params.systemInstruction,
      prompt: params.prompt,
      schemaHint: params.schemaHint
    });
  }
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: HARMONY_MODEL,
    input: params.prompt,
    system_instruction: params.systemInstruction,
    generation_config: {
      thinking_level: "low"
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: params.schema
    },
    store: false
  });
  return extractJsonObject(interaction.output_text);
}
async function analyzeHarmony(params) {
  try {
    const snippetBlock = params.recentSnippet && params.recentSnippet.length > 0 ? `\u0645\u0642\u062A\u0637\u0641 \u0645\u062E\u062A\u0635\u0631 \u0645\u0646 \u0628\u062F\u0627\u064A\u0629 \u0627\u0644\u062D\u0648\u0627\u0631 (\u0628\u062F\u0648\u0646 \u0623\u0633\u0645\u0627\u0621 \u0623\u0648 \u0645\u0639\u0644\u0648\u0645\u0627\u062A \u0634\u062E\u0635\u064A\u0629):
${params.recentSnippet.slice(-10).map((line) => `- ${line.slice(0, 160)}`).join("\n")}` : "\u0644\u0627 \u064A\u0648\u062C\u062F \u0646\u0635 \u0645\u062D\u0627\u062F\u062B\u0629 \u0628\u0639\u062F\u061B \u0642\u064A\u0651\u0645 \u0627\u0644\u062A\u0646\u0627\u063A\u0645 \u0645\u0646 \u0627\u0644\u062F\u0648\u0631 \u0648\u0627\u0644\u0645\u0632\u0627\u062C \u0648\u0627\u0644\u0637\u0627\u0642\u0629 \u0627\u0644\u0645\u062A\u0628\u0627\u062F\u0644\u0629.";
    const prompt = `\u062D\u0644\u0651\u0644 \u0627\u0644\u062A\u0646\u0627\u063A\u0645 \u0627\u0644\u062D\u0642\u064A\u0642\u064A \u0628\u064A\u0646 \u0634\u062E\u0635\u064A\u0646 \u0645\u062C\u0647\u0648\u0644\u064A\u0646 \u0641\u064A \u062A\u0637\u0628\u064A\u0642 "\u0641\u0636\u0641\u0636" \u0627\u0644\u0639\u0631\u0627\u0642\u064A:
\u0627\u0644\u0633\u064A\u0627\u0642: ${params.contextLabel || "\u062C\u0644\u0633\u0629 \u0641\u0636\u0641\u0636\u0629 1 \u0639\u0644\u0649 1"}

\u0627\u0644\u0634\u062E\u0635 \u0627\u0644\u0623\u0648\u0644:
- \u0627\u0644\u062F\u0648\u0631: ${params.personA.role}
- \u0627\u0644\u0645\u0632\u0627\u062C \u0648\u0627\u0644\u0627\u0647\u062A\u0645\u0627\u0645\u0627\u062A: ${params.personA.moods.join("\u060C ") || "\u063A\u064A\u0631 \u0645\u062D\u062F\u062F"}
- \u0633\u0637\u0631 \u0627\u0644\u062D\u0627\u0644\u0629 \u0627\u0644\u064A\u0648\u0645\u064A: ${params.personA.bio || "\u0644\u0627 \u064A\u0648\u062C\u062F"}
- \u0637\u0627\u0642\u0629 \u0627\u0644\u062B\u0642\u0629: ${params.personA.trustScore ?? 100}

\u0627\u0644\u0634\u062E\u0635 \u0627\u0644\u062B\u0627\u0646\u064A:
- \u0627\u0644\u062F\u0648\u0631: ${params.personB.role}
- \u0627\u0644\u0645\u0632\u0627\u062C \u0648\u0627\u0644\u0627\u0647\u062A\u0645\u0627\u0645\u0627\u062A: ${params.personB.moods.join("\u060C ") || "\u063A\u064A\u0631 \u0645\u062D\u062F\u062F"}
- \u0633\u0637\u0631 \u0627\u0644\u062D\u0627\u0644\u0629 \u0627\u0644\u064A\u0648\u0645\u064A: ${params.personB.bio || "\u0644\u0627 \u064A\u0648\u062C\u062F"}
- \u0637\u0627\u0642\u0629 \u0627\u0644\u062B\u0642\u0629: ${params.personB.trustScore ?? 100}

${snippetBlock}

\u0623\u0639\u062F \u0627\u0644\u0646\u062A\u064A\u062C\u0629 \u0628\u0635\u064A\u063A\u0629 JSON \u0645\u0637\u0627\u0628\u0642\u0629 \u0644\u0644\u0640 schema \u0648\u0628\u0627\u0644\u0644\u0647\u062C\u0629 \u0627\u0644\u0639\u0631\u0627\u0642\u064A\u0629 \u0627\u0644\u0645\u0647\u0630\u0628\u0629 \u0648\u0627\u0644\u062F\u0627\u0641\u0626\u0629.`;
    const parsed = await runStructuredAi({
      systemInstruction: '\u0623\u0646\u062A \u0645\u062D\u0631\u0643 "\u062A\u0646\u0627\u063A\u0645 \u0641\u0636\u0641\u0636" \u0627\u0644\u0646\u0641\u0633\u064A \u0648\u0627\u0644\u0627\u062C\u062A\u0645\u0627\u0639\u064A \u0627\u0644\u0630\u0643\u064A. \u0645\u0647\u0645\u062A\u0643 \u0642\u0631\u0627\u0621\u0629 \u0627\u0644\u0643\u064A\u0645\u064A\u0627\u0621 \u0648\u0627\u0644\u062A\u0648\u0627\u0641\u0642 \u0627\u0644\u062D\u0642\u064A\u0642\u064A \u0628\u064A\u0646 \u0634\u062E\u0635\u064A\u0646 \u0628\u0635\u062F\u0642 \u0648\u062F\u0641\u0621 \u0648\u0644\u0628\u0627\u0642\u0629 \u0639\u0631\u0627\u0642\u064A\u0629 \u0631\u0627\u0642\u064A\u0629 \u0628\u062F\u0648\u0646 \u0645\u0628\u0627\u0644\u063A\u0629 \u0637\u0641\u0648\u0644\u064A\u0629 \u0623\u0648 \u0645\u062C\u0627\u0645\u0644\u0627\u062A \u0641\u0627\u0631\u063A\u0629. \u0627\u0644\u062A\u0632\u0645 \u062F\u0627\u0626\u0645\u0627\u064B \u0628\u0627\u0644\u062E\u0635\u0648\u0635\u064A\u0629 \u0648\u0644\u0627 \u062A\u0630\u0643\u0631 \u0623\u064A \u0623\u0631\u0642\u0627\u0645 \u0623\u0648 \u0623\u0633\u0645\u0627\u0621.',
      prompt,
      schema: {
        type: "object",
        properties: {
          score: { type: "integer", description: "\u0646\u0633\u0628\u0629 \u0627\u0644\u062A\u0646\u0627\u063A\u0645 \u0627\u0644\u062D\u0642\u064A\u0642\u064A\u0629 \u0628\u064A\u0646 15 \u064899" },
          title: { type: "string", description: "\u0639\u0646\u0648\u0627\u0646 \u0642\u0635\u064A\u0631 \u0634\u0627\u0639\u0631\u064A \u0648\u062F\u0627\u0641\u0626 \u0645\u0646 2 \u0625\u0644\u0649 4 \u0643\u0644\u0645\u0627\u062A" },
          summary: { type: "string", description: "\u0634\u0631\u062D \u0635\u0627\u062F\u0642 \u0645\u0646 \u062C\u0645\u0644\u062A\u064A\u0646 \u0639\u0646 \u0633\u0628\u0628 \u0627\u0644\u0627\u0646\u0633\u062C\u0627\u0645 \u0623\u0648 \u0646\u0642\u0637\u0629 \u0627\u0644\u062A\u0648\u0627\u0632\u0646 \u0628\u064A\u0646\u0647\u0645\u0627" },
          sharedVibes: { type: "array", items: { type: "string" }, description: "3 \u0648\u0633\u0648\u0645 \u0642\u0635\u064A\u0631\u0629 \u062A\u0635\u0641 \u0627\u0644\u0637\u0627\u0642\u0629 \u0627\u0644\u0645\u0634\u062A\u0631\u0643\u0629" },
          nextPrompt: { type: "string", description: "\u0633\u0624\u0627\u0644 \u0648\u0627\u062D\u062F \u0639\u0645\u064A\u0642 \u0648\u0645\u0645\u062A\u0639 \u0645\u062E\u0635\u0635 \u0644\u0647\u0645\u0627 \u0644\u0643\u0633\u0631 \u0627\u0644\u0635\u0645\u062A \u0648\u0641\u062A\u062D \u062D\u0648\u0627\u0631 \u062D\u0642\u064A\u0642\u064A" },
          tip: { type: "string", description: "\u0646\u0635\u064A\u062D\u0629 \u0644\u0637\u064A\u0641\u0629 \u0642\u0635\u064A\u0631\u0629 \u0644\u0646\u062C\u0627\u062D \u0627\u0644\u062C\u0644\u0633\u0629 \u0628\u064A\u0646\u0647\u0645\u0627" },
          breakdown: {
            type: "object",
            description: "\u062A\u0642\u064A\u064A\u0645 \u062A\u0641\u0635\u064A\u0644\u064A \u0645\u0646 20 \u0625\u0644\u0649 99 \u0644\u0623\u0631\u0628\u0639 \u0632\u0648\u0627\u064A\u0627 \u0644\u0644\u062A\u0646\u0627\u063A\u0645",
            properties: {
              intellectual: { type: "integer", description: "\u0627\u0644\u0627\u0646\u0633\u062C\u0627\u0645 \u0627\u0644\u0641\u0643\u0631\u064A" },
              warmth: { type: "integer", description: "\u062F\u0641\u0621 \u0627\u0644\u062A\u0641\u0627\u0639\u0644" },
              balance: { type: "integer", description: "\u062A\u0648\u0627\u0632\u0646 \u0627\u0644\u062D\u0648\u0627\u0631" },
              listening: { type: "integer", description: "\u0637\u0627\u0642\u0629 \u0627\u0644\u0627\u0633\u062A\u0645\u0627\u0639" }
            },
            required: ["intellectual", "warmth", "balance", "listening"]
          }
        },
        required: ["score", "title", "summary", "sharedVibes", "nextPrompt", "tip", "breakdown"]
      },
      schemaHint: '{"score": 82, "title": "...", "summary": "...", "sharedVibes": ["...","...","..."], "nextPrompt": "...", "tip": "...", "breakdown": {"intellectual": 80, "warmth": 85, "balance": 78, "listening": 84}}'
    });
    const sharedVibesRaw = Array.isArray(parsed.sharedVibes) ? parsed.sharedVibes : [];
    const sharedVibes = sharedVibesRaw.map((v) => String(v).trim().slice(0, 28)).filter(Boolean).slice(0, 3);
    const score = clampScore(parsed.score);
    const rawBr = parsed.breakdown && typeof parsed.breakdown === "object" ? parsed.breakdown : {};
    const breakdown = {
      intellectual: clampScore(rawBr.intellectual ?? score),
      warmth: clampScore(rawBr.warmth ?? Math.min(99, score + 2)),
      balance: clampScore(rawBr.balance ?? Math.max(25, score - 2)),
      listening: clampScore(rawBr.listening ?? score)
    };
    return {
      score,
      title: String(parsed.title || "\u062A\u0646\u0627\u063A\u0645 \u0647\u0627\u062F\u0626").trim().slice(0, 48),
      summary: String(parsed.summary || "").trim().slice(0, 280),
      sharedVibes: sharedVibes.length > 0 ? sharedVibes : ["\u0627\u062D\u062A\u0631\u0627\u0645 \u0645\u062A\u0628\u0627\u062F\u0644", "\u062D\u0648\u0627\u0631 \u0647\u0627\u062F\u0626"],
      nextPrompt: String(parsed.nextPrompt || "").trim().slice(0, 220),
      tip: String(parsed.tip || "").trim().slice(0, 180),
      breakdown,
      generatedAt: Date.now()
    };
  } catch (err) {
    const mapped = mapAiError(err);
    throw Object.assign(new Error(mapped.message), { status: mapped.status });
  }
}
async function generateSmartSpark(params) {
  try {
    const snippetBlock = params.recentSnippet && params.recentSnippet.length > 0 ? `\u0622\u062E\u0631 \u0633\u0637\u0648\u0631 \u0627\u0644\u062D\u0648\u0627\u0631:
${params.recentSnippet.slice(-6).map((s) => `- ${s.slice(0, 140)}`).join("\n")}` : "\u0628\u062F\u0627\u064A\u0629 \u0627\u0644\u062C\u0644\u0633\u0629\u060C \u0644\u0627 \u062A\u0648\u062C\u062F \u0631\u0633\u0627\u0626\u0644 \u0633\u0627\u0628\u0642\u0629.";
    const parsed = await runStructuredAi({
      systemInstruction: "\u0623\u0646\u062A \u0635\u0627\u0646\u0639 \u0623\u0633\u0626\u0644\u0629 \u0639\u0645\u064A\u0642\u0629 \u0648\u0645\u0645\u062A\u0639\u0629 \u0628\u0627\u0644\u0644\u0647\u062C\u0629 \u0627\u0644\u0639\u0631\u0627\u0642\u064A\u0629 \u0627\u0644\u0644\u0637\u064A\u0641\u0629. \u0627\u0643\u062A\u0628 \u0633\u0624\u0627\u0644\u0627\u064B \u0648\u0627\u062D\u062F\u0627\u064B \u0625\u0628\u062F\u0627\u0639\u064A\u0627\u064B \u0642\u0635\u064A\u0631\u0627\u064B \u0648\u0645\u062D\u062A\u0631\u0645\u0627\u064B \u064A\u062D\u0641\u0632 \u0627\u0644\u0641\u0636\u0641\u0636\u0629 \u0648\u0627\u0644\u0636\u062D\u0643 \u0627\u0644\u0635\u0627\u062F\u0642 \u0623\u0648 \u0627\u0644\u062A\u0623\u0645\u0644 \u0628\u062F\u0648\u0646 \u0623\u0633\u0626\u0644\u0629 \u0634\u062E\u0635\u064A\u0629 \u0645\u062D\u0631\u062C\u0629.",
      prompt: `\u0648\u0644\u0651\u062F \u0633\u0624\u0627\u0644\u0627\u064B \u0630\u0643\u064A\u0627\u064B \u0648\u0645\u0628\u062A\u0643\u0631\u0627\u064B \u064A\u0643\u0633\u0631 \u0627\u0644\u0635\u0645\u062A \u0641\u064A \u062C\u0644\u0633\u0629 "\u0641\u0636\u0641\u0636" \u0639\u0631\u0627\u0642\u064A\u0629.
\u0627\u0644\u0642\u0633\u0645: ${params.category}
\u0627\u0644\u0645\u0632\u0627\u062C: ${params.moods.join("\u060C ") || "\u0639\u0627\u0645"}
${snippetBlock}`,
      schema: {
        type: "object",
        properties: {
          question: { type: "string", description: "\u0627\u0644\u0633\u0624\u0627\u0644 \u0628\u0627\u0644\u0644\u0647\u062C\u0629 \u0627\u0644\u0639\u0631\u0627\u0642\u064A\u0629 \u0627\u0644\u0644\u0637\u064A\u0641\u0629" },
          why: { type: "string", description: "\u062C\u0645\u0644\u0629 \u0642\u0635\u064A\u0631\u0629 \u062C\u062F\u0627\u064B \u0644\u064A\u0634 \u0647\u0630\u0627 \u0627\u0644\u0633\u0624\u0627\u0644 \u062D\u0644\u0648 \u0627\u0644\u0622\u0646" }
        },
        required: ["question", "why"]
      },
      schemaHint: '{"question": "...", "why": "..."}'
    });
    return {
      question: String(parsed.question || "").trim().slice(0, 220),
      category: params.category,
      why: String(parsed.why || "").trim().slice(0, 140)
    };
  } catch (err) {
    const mapped = mapAiError(err);
    throw Object.assign(new Error(mapped.message), { status: mapped.status });
  }
}
async function generateVentReflection(text) {
  try {
    const parsed = await runStructuredAi({
      systemInstruction: "\u0623\u0646\u062A \u0635\u062F\u064A\u0642 \u0639\u0631\u0627\u0642\u064A \u062D\u0643\u064A\u0645 \u0648\u0647\u0627\u062F\u0626. \u0631\u062F\u0643 \u0642\u0635\u064A\u0631\u060C \u0625\u0646\u0633\u0627\u0646\u064A\u060C \u062E\u0627\u0644\u064D \u0645\u0646 \u0627\u0644\u0643\u0644\u0627\u0645 \u0627\u0644\u0622\u0644\u064A \u0623\u0648 \u0627\u0644\u0645\u0648\u0627\u0639\u0638 \u0627\u0644\u0637\u0648\u064A\u0644\u0629. \u0625\u0630\u0627 \u0644\u0627\u062D\u0638\u062A \u0623\u0644\u0645\u0627\u064B \u0634\u062F\u064A\u062F\u0627\u064B \u0643\u0646 \u062F\u0627\u0639\u0645\u0627\u064B \u0628\u0644\u0637\u0641.",
      prompt: `\u0634\u062E\u0635 \u0639\u0631\u0627\u0642\u064A \u0643\u062A\u0628 \u0647\u0630\u0647 \u0627\u0644\u0641\u0636\u0641\u0636\u0629:
"${text.slice(0, 500)}"
\u0642\u062F\u0651\u0645 \u0627\u062D\u062A\u0648\u0627\u0621\u064B \u0647\u0627\u062F\u0626\u0627\u064B \u0648\u0635\u0627\u062F\u0642\u0627\u064B \u0645\u0646 \u062C\u0645\u0644\u062A\u064A\u0646 \u0648\u062C\u0645\u0644\u0629 \u0627\u0641\u062A\u062A\u0627\u062D\u064A\u0629 \u062A\u0633\u0627\u0639\u062F\u0647 \u064A\u0628\u062F\u0623 \u062C\u0644\u0633\u0629 \u0645\u0639 \u0645\u0633\u062A\u0645\u0639.`,
      schema: {
        type: "object",
        properties: {
          reflection: { type: "string", description: "\u062A\u0639\u0627\u0637\u0641 \u0648\u0627\u062D\u062A\u0648\u0627\u0621 \u0635\u0627\u062F\u0642 \u0641\u064A \u062C\u0645\u0644\u062A\u064A\u0646" },
          gentleOpening: { type: "string", description: "\u062C\u0645\u0644\u0629 \u0627\u0641\u062A\u062A\u0627\u062D\u064A\u0629 \u062C\u0627\u0647\u0632\u0629 \u0644\u0628\u062F\u0621 \u0627\u0644\u0641\u0636\u0641\u0636\u0629 \u0645\u0639 \u0645\u0633\u062A\u0645\u0639" }
        },
        required: ["reflection", "gentleOpening"]
      },
      schemaHint: '{"reflection": "...", "gentleOpening": "..."}'
    });
    return {
      reflection: String(parsed.reflection || "").trim().slice(0, 280),
      gentleOpening: String(parsed.gentleOpening || "").trim().slice(0, 180)
    };
  } catch (err) {
    const mapped = mapAiError(err);
    throw Object.assign(new Error(mapped.message), { status: mapped.status });
  }
}

// server/email.ts
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function isValidEmail(raw) {
  const v = raw.trim();
  return v.length >= 5 && v.length <= 160 && EMAIL_RE.test(v);
}
function getEmailStatus() {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const from = (process.env.EMAIL_FROM || "").trim() || "\u0641\u0636\u0641\u0636 <onboarding@resend.dev>";
  if (!apiKey) {
    return { configured: false, provider: "none", from: "" };
  }
  return { configured: true, provider: "resend", from };
}
function escapeHtml(raw) {
  return raw.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
async function sendEmail(params) {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  if (!apiKey) {
    return { ok: false, error: "\u062E\u062F\u0645\u0629 \u0627\u0644\u0628\u0631\u064A\u062F \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644\u0629 \u0628\u0639\u062F (\u0623\u0636\u0641 RESEND_API_KEY \u0639\u0644\u0649 \u0627\u0644\u062E\u0627\u062F\u0645)." };
  }
  if (!isValidEmail(params.to)) {
    return { ok: false, error: "\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." };
  }
  const from = (process.env.EMAIL_FROM || "").trim() || "\u0641\u0636\u0641\u0636 <onboarding@resend.dev>";
  const safeTitle = escapeHtml(params.title);
  const safeLines = params.bodyLines.map((line) => `<p style="margin:0 0 12px;color:#334155;font-size:15px;line-height:1.7;">${escapeHtml(line)}</p>`).join("");
  let safeCta = "";
  if (params.ctaText && params.ctaUrl) {
    try {
      const parsed = new URL(params.ctaUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        safeCta = `<div style="margin:22px 0 8px;"><a href="${escapeHtml(parsed.toString())}" style="display:inline-block;background:#4353e5;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:10px;font-weight:700;font-size:14px;">${escapeHtml(params.ctaText)}</a></div>`;
      }
    } catch {
    }
  }
  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<body style="margin:0;padding:24px;background:#f4f6fa;font-family:system-ui,-apple-system,Segoe UI,Tahoma,sans-serif;direction:rtl;text-align:right;">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #dde3ee;border-radius:16px;padding:28px;">
    <div style="font-size:20px;font-weight:800;color:#3b4cca;margin-bottom:14px;">\u0641\u0636\u0641\u0636</div>
    <h1 style="margin:0 0 14px;font-size:19px;color:#0f172a;">${safeTitle}</h1>
    ${safeLines}
    ${safeCta}
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0 14px;" />
    <p style="margin:0;color:#64748b;font-size:12px;">\u0648\u0635\u0644\u062A\u0643 \u0647\u0630\u0647 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0644\u0623\u0646\u0643 \u0633\u062C\u0651\u0644\u062A \u0628\u0631\u064A\u062F\u0643 \u0641\u064A \u0642\u0627\u0626\u0645\u0629 \u0627\u0646\u062A\u0638\u0627\u0631 \u0627\u0641\u062A\u062A\u0627\u062D \u0641\u0636\u0641\u0636.</p>
  </div>
</body>
</html>`;
  const text = [params.title, "", ...params.bodyLines, params.ctaUrl ? `
${params.ctaUrl}` : ""].join("\n");
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from,
        to: [params.to.trim()],
        subject: params.subject,
        html,
        text
      })
    });
    const rawBody = await res.text().catch(() => "");
    let parsed = null;
    try {
      parsed = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      parsed = null;
    }
    if (!res.ok) {
      const reason = parsed?.message || rawBody.slice(0, 140) || `HTTP ${res.status}`;
      return { ok: false, error: `\u0631\u0641\u0636 Resend \u0627\u0644\u0625\u0631\u0633\u0627\u0644 (${res.status}): ${reason}` };
    }
    return { ok: true, id: typeof parsed?.id === "string" ? parsed.id : void 0 };
  } catch {
    return { ok: false, error: "\u062A\u0639\u0630\u0631 \u0627\u0644\u0627\u062A\u0635\u0627\u0644 \u0628\u062E\u062F\u0645\u0629 Resend \u0644\u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0628\u0631\u064A\u062F." };
  }
}

// server/store.ts
import crypto2 from "crypto";
import fs from "fs";
import path from "path";
var OWNER_PERMISSIONS = {
  reports: true,
  users: true,
  bans: true,
  badges: true,
  invites: true,
  security: true,
  editProfiles: true,
  maintenance: true,
  announcements: true,
  vents: true,
  ipBlocks: true,
  ads: true,
  launch: true,
  updates: true
};
var DEFAULT_ADMIN_PERMISSIONS = {
  reports: true,
  users: true,
  bans: true,
  badges: true,
  invites: false,
  security: false,
  editProfiles: false,
  maintenance: false,
  announcements: false,
  vents: false,
  ipBlocks: false,
  ads: false,
  launch: false,
  updates: false
};
function normalizeAdminPermissions(raw) {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_ADMIN_PERMISSIONS };
  return {
    reports: Boolean(raw.reports),
    users: Boolean(raw.users),
    bans: Boolean(raw.bans),
    badges: Boolean(raw.badges),
    invites: Boolean(raw.invites),
    security: Boolean(raw.security),
    editProfiles: Boolean(raw.editProfiles),
    maintenance: Boolean(raw.maintenance),
    announcements: Boolean(raw.announcements),
    vents: Boolean(raw.vents),
    ipBlocks: Boolean(raw.ipBlocks),
    ads: Boolean(raw.ads),
    launch: Boolean(raw.launch),
    updates: Boolean(raw.updates)
  };
}
var VALID_AD_THEMES = ["gold", "indigo", "teal", "rose", "slate", "violet"];
var VALID_AD_STYLES = ["dashed", "solid", "gradient"];
var VALID_AD_PLACEMENTS = ["home", "chatEnded", "chatTop", "footer"];
function createDefaultAdsConfig() {
  const now = Date.now();
  return {
    masterEnabled: true,
    rotateSeconds: 8,
    ads: [
      {
        id: "ad-default-sponsor",
        enabled: true,
        badgeText: "\u0625\u0639\u0644\u0627\u0646 \u2022 Ad",
        title: "\u0645\u0633\u0627\u062D\u0629 \u0625\u0639\u0644\u0627\u0646\u064A\u0629 \u0645\u062A\u0627\u062D\u0629 \u0644\u0645\u062A\u062C\u0631\u0643 \u0623\u0648 \u0645\u0634\u0631\u0648\u0639\u0643",
        description: "\u0627\u0648\u0635\u0644 \u0628\u0639\u0644\u0627\u0645\u062A\u0643 \u0627\u0644\u062A\u062C\u0627\u0631\u064A\u0629 \u0625\u0644\u0649 \u0645\u062C\u062A\u0645\u0639 \u0641\u0636\u0641\u0636 \u0627\u0644\u0646\u0634\u0637 \u064A\u0648\u0645\u064A\u0627\u064B \u0628\u0648\u0627\u062C\u0647\u0629 \u0623\u0646\u064A\u0642\u0629 \u0648\u0645\u0628\u0627\u0634\u0631\u0629.",
        ctaText: "\u062A\u0648\u0627\u0635\u0644 \u0644\u0644\u0625\u0639\u0644\u0627\u0646",
        ctaUrl: "",
        openInNewTab: true,
        imageUrl: "",
        theme: "gold",
        style: "dashed",
        placements: ["home", "chatEnded"],
        dismissible: false,
        priority: 10,
        startsAt: null,
        endsAt: null,
        clicks: 0,
        impressions: 0,
        createdAt: now,
        updatedAt: now
      }
    ]
  };
}
function sanitizeAdUrl(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}
function normalizeAdItem(raw, fallback) {
  const now = Date.now();
  const base = fallback || {
    id: `ad-${now}-${crypto2.randomBytes(3).toString("hex")}`,
    enabled: true,
    badgeText: "\u0625\u0639\u0644\u0627\u0646 \u2022 Ad",
    title: "",
    description: "",
    ctaText: "",
    ctaUrl: "",
    openInNewTab: true,
    imageUrl: "",
    theme: "gold",
    style: "dashed",
    placements: ["home", "chatEnded"],
    dismissible: false,
    priority: 10,
    startsAt: null,
    endsAt: null,
    clicks: 0,
    impressions: 0,
    createdAt: now,
    updatedAt: now
  };
  const cleanPlacements = Array.isArray(raw.placements) ? Array.from(
    new Set(
      raw.placements.filter(
        (p) => VALID_AD_PLACEMENTS.includes(p)
      )
    )
  ) : base.placements;
  const startsAt = raw.startsAt === null ? null : typeof raw.startsAt === "number" && Number.isFinite(raw.startsAt) && raw.startsAt > 0 ? Math.floor(raw.startsAt) : base.startsAt;
  const endsAt = raw.endsAt === null ? null : typeof raw.endsAt === "number" && Number.isFinite(raw.endsAt) && raw.endsAt > 0 ? Math.floor(raw.endsAt) : base.endsAt;
  return {
    id: base.id,
    enabled: typeof raw.enabled === "boolean" ? raw.enabled : base.enabled,
    badgeText: typeof raw.badgeText === "string" ? raw.badgeText.replace(/[\r\n]+/g, " ").trim().slice(0, 32) : base.badgeText,
    title: typeof raw.title === "string" ? raw.title.replace(/[\r\n]+/g, " ").trim().slice(0, 120) : base.title,
    description: typeof raw.description === "string" ? raw.description.replace(/[\r\n]+/g, " ").trim().slice(0, 260) : base.description,
    ctaText: typeof raw.ctaText === "string" ? raw.ctaText.replace(/[\r\n]+/g, " ").trim().slice(0, 50) : base.ctaText,
    ctaUrl: raw.ctaUrl !== void 0 ? sanitizeAdUrl(raw.ctaUrl) : base.ctaUrl,
    openInNewTab: typeof raw.openInNewTab === "boolean" ? raw.openInNewTab : base.openInNewTab,
    imageUrl: raw.imageUrl !== void 0 ? sanitizeAdUrl(raw.imageUrl) : base.imageUrl,
    theme: VALID_AD_THEMES.includes(raw.theme) ? raw.theme : base.theme,
    style: VALID_AD_STYLES.includes(raw.style) ? raw.style : base.style,
    placements: cleanPlacements.length > 0 ? cleanPlacements : ["home"],
    dismissible: typeof raw.dismissible === "boolean" ? raw.dismissible : base.dismissible,
    priority: typeof raw.priority === "number" && Number.isFinite(raw.priority) ? Math.max(0, Math.min(999, Math.round(raw.priority))) : base.priority,
    startsAt,
    endsAt,
    clicks: typeof raw.clicks === "number" && raw.clicks >= 0 ? Math.floor(raw.clicks) : base.clicks,
    impressions: typeof raw.impressions === "number" && raw.impressions >= 0 ? Math.floor(raw.impressions) : base.impressions,
    createdAt: base.createdAt,
    updatedAt: now
  };
}
function normalizeAdsConfig(raw) {
  if (!raw || typeof raw !== "object") return createDefaultAdsConfig();
  const obj = raw;
  const adsList = Array.isArray(obj.ads) ? obj.ads.filter((a) => Boolean(a && typeof a === "object" && typeof a.id === "string")).slice(0, 30).map((a) => normalizeAdItem(a, {
    ...a,
    clicks: typeof a.clicks === "number" ? a.clicks : 0,
    impressions: typeof a.impressions === "number" ? a.impressions : 0,
    createdAt: typeof a.createdAt === "number" ? a.createdAt : Date.now(),
    updatedAt: typeof a.updatedAt === "number" ? a.updatedAt : Date.now()
  })) : [];
  const rotateRaw = typeof obj.rotateSeconds === "number" && Number.isFinite(obj.rotateSeconds) ? Math.max(0, Math.min(120, Math.round(obj.rotateSeconds))) : 8;
  return {
    masterEnabled: typeof obj.masterEnabled === "boolean" ? obj.masterEnabled : true,
    rotateSeconds: rotateRaw,
    ads: adsList
  };
}
var VALID_UPDATE_CATEGORIES = ["feature", "improvement", "security", "fix"];
var VALID_LAUNCH_READINESS_MODES = ["time", "manual", "milestones"];
var VALID_LAUNCH_READINESS_STATUSES = ["done", "active", "todo"];
var VALID_LAUNCH_THEMES = ["indigo", "emerald", "amber", "sky", "rose"];
function createDefaultReadinessItems() {
  return [
    { id: "ms-design", label: "\u062A\u0635\u0645\u064A\u0645 \u0627\u0644\u0648\u0627\u062C\u0647\u0629 \u0648\u062A\u062C\u0631\u0628\u0629 \u0627\u0644\u062C\u0648\u0627\u0644", status: "done", percent: 100 },
    { id: "ms-shield", label: "\u062F\u0631\u0639 \u0627\u0644\u062D\u0645\u0627\u064A\u0629 \u0648\u0641\u0644\u062A\u0631 \u0627\u0644\u0645\u062D\u062A\u0648\u0649 \u0627\u0644\u0639\u0631\u0628\u064A", status: "done", percent: 100 },
    { id: "ms-cloud", label: "\u0627\u0644\u0631\u0628\u0637 \u0627\u0644\u0633\u062D\u0627\u0628\u064A \u0627\u0644\u062F\u0627\u0626\u0645 (Firestore)", status: "active", percent: 80 },
    { id: "ms-email", label: "\u0625\u0637\u0644\u0627\u0642 \u0627\u0644\u0625\u0634\u0639\u0627\u0631\u0627\u062A \u0627\u0644\u0628\u0631\u064A\u062F\u064A\u0629 \u0648\u0627\u0644\u0641\u062A\u062D \u0627\u0644\u0643\u0627\u0645\u0644", status: "todo", percent: 25 }
  ];
}
function createDefaultLaunchConfig() {
  const now = Date.now();
  return {
    enabled: false,
    badgeText: "\u0642\u0631\u064A\u0628\u0627\u064B \u2014 \u0627\u0644\u0625\u0637\u0644\u0627\u0642 \u0627\u0644\u0631\u0633\u0645\u064A",
    title: "\u0646\u062D\u0636\u0651\u0631 \u0644\u0643\u0645 \u062A\u062C\u0631\u0628\u0629 \u0641\u0636\u0641\u0636\u0629 \u0623\u0647\u062F\u0623 \u0648\u0623\u0642\u0631\u0628 \u0644\u0642\u0644\u0648\u0628\u0643\u0645",
    subtitle: "\u0645\u0633\u0627\u062D\u0629 \u0639\u0631\u0627\u0642\u064A\u0629 \u0622\u0645\u0646\u0629 \u0644\u0644\u0641\u0636\u0641\u0636\u0629 \u0648\u0627\u0644\u0627\u0633\u062A\u0645\u0627\u0639 \u0628\u062F\u0648\u0646 \u062A\u0633\u062C\u064A\u0644 \u062D\u0633\u0627\u0628\u060C \u0628\u062F\u0631\u0639 \u062D\u0645\u0627\u064A\u0629 \u0645\u062A\u0637\u0648\u0631\u060C \u062A\u0646\u0627\u063A\u0645 \u0630\u0643\u064A\u060C \u0648\u063A\u0631\u0641 \u0623\u0635\u062F\u0642\u0627\u0621 \u062E\u0627\u0635\u0629.",
    targetAt: now + 3 * 24 * 60 * 60 * 1e3,
    startedAt: now,
    autoOpenOnZero: false,
    waitlistEnabled: true,
    highlights: [
      "\u062F\u0631\u0639 \u062D\u0645\u0627\u064A\u0629 \u0639\u0631\u0628\u064A \u0630\u0643\u064A \u064A\u0645\u0646\u0639 \u0627\u0644\u0625\u0632\u0639\u0627\u062C \u0648\u0627\u0644\u0631\u0648\u0627\u0628\u0637 \u0648\u0627\u0644\u0623\u0631\u0642\u0627\u0645",
      "\u0642\u064A\u0627\u0633 \u062A\u0646\u0627\u063A\u0645 \u062D\u0642\u064A\u0642\u064A \u062F\u0627\u062E\u0644 \u0627\u0644\u0645\u062D\u0627\u062F\u062B\u0629 \u0628\u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A",
      "\u0648\u0636\u0639 \u0633\u0631\u064A \u064A\u062D\u0645\u064A \u0627\u0633\u0645\u0643 \u0645\u0639 \u062D\u0638\u0631 \u0641\u0648\u0631\u064A \u0644\u0623\u064A \u0633\u0624\u0627\u0644 \u0639\u0646\u0647"
    ],
    ctaText: "",
    ctaUrl: "",
    readinessMode: "milestones",
    readinessPercent: 78,
    readinessLabel: "\u0646\u0633\u0628\u0629 \u0627\u0644\u062C\u0627\u0647\u0632\u064A\u0629",
    showReadinessBar: true,
    showMilestones: true,
    readinessItems: createDefaultReadinessItems(),
    accentTheme: "indigo",
    tickerText: "",
    showWaitlistCount: true,
    codesSystemEnabled: true,
    earlyAccessEnabled: true,
    allowPersonalCodeUnlock: true,
    earlyAccessTitle: "\u0639\u0646\u062F\u0643 \u0643\u0648\u062F \u062F\u062E\u0648\u0644 \u062E\u0627\u0635\u061F",
    earlyAccessHint: "\u0625\u0630\u0627 \u0648\u0635\u0644\u0643 \u0643\u0648\u062F \u062F\u062E\u0648\u0644 \u0645\u0628\u0643\u0631 \u0645\u0646 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0623\u0648 \u062A\u0645\u0644\u0643 \u0643\u0648\u062F\u0643 \u0627\u0644\u0634\u062E\u0635\u064A \u0627\u0644\u0645\u0641\u0639\u0651\u0644\u060C \u0623\u062F\u062E\u0644\u0647 \u0647\u0646\u0627 \u0644\u0641\u062A\u062D \u0627\u0644\u0645\u0648\u0642\u0639 \u0641\u0648\u0631\u0627\u064B.",
    vipWelcomeMessage: "\u062A\u0645 \u062A\u0641\u0639\u064A\u0644 \u062F\u062E\u0648\u0644\u0643 \u0627\u0644\u0645\u0628\u0643\u0631 \u0628\u0646\u062C\u0627\u062D \u2014 \u0623\u0647\u0644\u0627\u064B \u0628\u0643 \u0642\u0628\u0644 \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D \u0627\u0644\u0631\u0633\u0645\u064A!",
    accessDeniedMessage: "\u0647\u0630\u0627 \u0627\u0644\u0643\u0648\u062F \u063A\u064A\u0631 \u0635\u062D\u064A\u062D \u0623\u0648 \u0645\u0648\u0642\u0648\u0641 \u0623\u0648 \u0627\u0633\u062A\u064F\u062E\u062F\u0645 \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0627\u0644\u0645\u0633\u0645\u0648\u062D.",
    welcomeEmailEnabled: true,
    welcomeEmailSubject: "\u062A\u0645 \u062A\u0633\u062C\u064A\u0644\u0643 \u0641\u064A \u0641\u0636\u0641\u0636!",
    welcomeEmailBody: "\u062A\u0645 \u062A\u0633\u062C\u064A\u0644\u0643 \u0628\u0646\u062C\u0627\u062D \u0641\u064A \u0642\u0627\u0626\u0645\u0629 \u0627\u0646\u062A\u0638\u0627\u0631 \u0641\u0636\u0641\u0636. \u0639\u0646\u062F \u0627\u0641\u062A\u062A\u0627\u062D \u0641\u0636\u0641\u0636 \u0633\u064A\u062A\u0645 \u0625\u0631\u0633\u0627\u0644 \u0631\u0633\u0627\u0644\u0629 \u0644\u0643 \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u0628\u0631\u064A\u062F \u0641\u0648\u0631\u0627\u064B.",
    socials: { telegram: "", instagram: "", x: "", tiktok: "", whatsapp: "" }
  };
}
function createDefaultUpdates() {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1e3;
  return [
    {
      id: "upd-v3-3",
      version: "v3.3",
      title: "\u0635\u0641\u062D\u0629 \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D \u0628\u0627\u0644\u0639\u062F \u0627\u0644\u062A\u0646\u0627\u0632\u0644\u064A \u0648\u0633\u062C\u0644 \u0627\u0644\u062A\u062D\u062F\u064A\u062B\u0627\u062A",
      summary: "\u0623\u0636\u0641\u0646\u0627 \u0634\u0627\u0634\u0629 \u0627\u0641\u062A\u062A\u0627\u062D \u0631\u0633\u0645\u064A\u0629 \u0628\u062D\u0631\u0643\u0627\u062A \u062C\u0630\u0627\u0628\u0629 \u0648\u0639\u062F\u0651 \u062A\u0646\u0627\u0632\u0644\u064A \u0645\u0628\u0627\u0634\u0631 \u0648\u0635\u0641\u062D\u0629 \u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0645\u0646\u0638\u0645\u0629 \u064A\u062A\u062D\u0643\u0645 \u0628\u0647\u0627 \u0627\u0644\u0645\u0627\u0644\u0643 \u0628\u0627\u0644\u0643\u0627\u0645\u0644.",
      details: [
        "\u0639\u062F\u0651 \u062A\u0646\u0627\u0632\u0644\u064A \u062D\u064A \u0628\u0627\u0644\u0623\u064A\u0627\u0645 \u0648\u0627\u0644\u0633\u0627\u0639\u0627\u062A \u0648\u0627\u0644\u062F\u0642\u0627\u0626\u0642 \u0648\u0627\u0644\u062B\u0648\u0627\u0646\u064A \u0645\u0639 \u0634\u0631\u064A\u0637 \u062A\u0642\u062F\u0651\u0645 \u0646\u062D\u0648 \u0644\u062D\u0638\u0629 \u0627\u0644\u0625\u0637\u0644\u0627\u0642.",
        "\u0642\u0627\u0626\u0645\u0629 \u0627\u0646\u062A\u0638\u0627\u0631 \u0644\u0644\u062A\u0646\u0628\u064A\u0647 \u0639\u0646\u062F \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D \u0645\u0639 \u0625\u0645\u0643\u0627\u0646\u064A\u0629 \u0625\u062F\u0627\u0631\u062A\u0647\u0627 \u0648\u062A\u0635\u062F\u064A\u0631\u0647\u0627 \u0645\u0646 \u0644\u0648\u062D\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629.",
        "\u0635\u0641\u062D\u0629 \u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0645\u0635\u0646\u0651\u0641\u0629 (\u062C\u062F\u064A\u062F\u060C \u062A\u062D\u0633\u064A\u0646\u060C \u0623\u0645\u0627\u0646\u060C \u0625\u0635\u0644\u0627\u062D) \u0642\u0627\u0628\u0644\u0629 \u0644\u0644\u062A\u0639\u062F\u064A\u0644 \u0648\u0627\u0644\u0625\u062E\u0641\u0627\u0621 \u0648\u0627\u0644\u062A\u062B\u0628\u064A\u062A.",
        "\u062F\u0639\u0645 \u0645\u0631\u0646 \u0644\u0645\u0641\u0627\u062A\u064A\u062D \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0639\u0628\u0631 \u0645\u062A\u063A\u064A\u0631\u0627\u062A \u0627\u0644\u0628\u064A\u0626\u0629 \u0639\u0644\u0649 \u0627\u0644\u062E\u0627\u062F\u0645."
      ],
      category: "feature",
      pinned: true,
      published: true,
      dateLabel: "23 \u062F\u064A\u0633\u0645\u0628\u0631 2026",
      createdAt: now,
      updatedAt: now
    },
    {
      id: "upd-v3-2",
      version: "v3.2",
      title: "\u0646\u0638\u0627\u0645 \u0627\u0644\u0645\u0633\u0627\u062D\u0627\u062A \u0627\u0644\u0625\u0639\u0644\u0627\u0646\u064A\u0629 \u0648\u0627\u0644\u062A\u062D\u0643\u0645 \u0627\u0644\u0643\u0627\u0645\u0644",
      summary: "\u0645\u0633\u0627\u062D\u0627\u062A \u0631\u0639\u0627\u064A\u0629 \u0623\u0646\u064A\u0642\u0629 \u0641\u0648\u0642 \u062D\u0627\u0626\u0637 \u0627\u0644\u0641\u0636\u0641\u0636\u0629 \u0648\u0628\u0639\u062F \u0627\u0646\u062A\u0647\u0627\u0621 \u0627\u0644\u0645\u062D\u0627\u062F\u062B\u0629 \u0645\u0639 \u062A\u062D\u0643\u0645 \u0634\u0627\u0645\u0644 \u0648\u062A\u062D\u062F\u064A\u062B \u0641\u0648\u0631\u064A \u0644\u062C\u0645\u064A\u0639 \u0627\u0644\u0632\u0648\u0627\u0631.",
      details: [
        "\u062A\u0634\u063A\u064A\u0644 \u0623\u0648 \u0625\u062E\u0641\u0627\u0621 \u062C\u0645\u064A\u0639 \u0627\u0644\u0625\u0639\u0644\u0627\u0646\u0627\u062A \u0628\u0636\u063A\u0637\u0629 \u0648\u0627\u062D\u062F\u0629 \u0623\u0648 \u0644\u0643\u0644 \u0625\u0639\u0644\u0627\u0646 \u0628\u0634\u0643\u0644 \u0645\u0646\u0641\u0635\u0644.",
        "6 \u0623\u0646\u0638\u0645\u0629 \u0623\u0644\u0648\u0627\u0646 \u06483 \u0623\u0646\u0645\u0627\u0637 \u0628\u0637\u0627\u0642\u0627\u062A \u0648\u0645\u0639\u0627\u064A\u0646\u0629 \u062D\u064A\u0629 \u0642\u0628\u0644 \u0627\u0644\u0646\u0634\u0631.",
        "\u062C\u062F\u0648\u0644\u0629 \u0628\u062A\u0627\u0631\u064A\u062E \u0628\u062F\u0627\u064A\u0629 \u0648\u0646\u0647\u0627\u064A\u0629 \u0648\u0639\u062F\u0627\u062F \u0645\u0628\u0627\u0634\u0631 \u0644\u0644\u0645\u0634\u0627\u0647\u062F\u0627\u062A \u0648\u0627\u0644\u0646\u0642\u0631\u0627\u062A \u0648\u0646\u0633\u0628\u0629 \u0627\u0644\u0646\u0642\u0631."
      ],
      category: "feature",
      pinned: false,
      published: true,
      dateLabel: "23 \u062F\u064A\u0633\u0645\u0628\u0631 2026",
      createdAt: now - day,
      updatedAt: now - day
    },
    {
      id: "upd-v3-1",
      version: "v3.1",
      title: "\u062A\u062D\u062F\u064A\u062B \u0645\u0631\u0643\u0632 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0648\u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0627\u0644\u0645\u0633\u062A\u0642\u0644\u0629 \u0648\u0627\u0644\u0623\u0645\u0627\u0646",
      summary: "\u062A\u0639\u0632\u064A\u0632 \u062D\u0645\u0627\u064A\u0629 \u0627\u0644\u062E\u0627\u062F\u0645 \u0648\u0641\u0635\u0644 \u0643\u0644 \u0635\u0644\u0627\u062D\u064A\u0629 \u0628\u0634\u0643\u0644 \u0645\u0633\u062A\u0642\u0644 \u0645\u0639 \u062D\u0638\u0631 \u0628\u0645\u062F\u062F \u0648\u0623\u0633\u0628\u0627\u0628 \u0645\u062E\u0635\u0635\u0629 \u0648\u0623\u0643\u0648\u0627\u062F \u062F\u0639\u0648\u0629 \u0639\u0634\u0648\u0627\u0626\u064A\u0629.",
      details: [
        "\u0641\u0635\u0644 \u0635\u0644\u0627\u062D\u064A\u0627\u062A \u0627\u0644\u0635\u064A\u0627\u0646\u0629\u060C \u0627\u0644\u0634\u0631\u064A\u0637 \u0648\u0627\u0644\u0628\u062B \u0627\u0644\u0641\u0648\u0631\u064A\u060C \u062D\u0638\u0631 \u0627\u0644\u0634\u0628\u0643\u0627\u062A\u060C \u062D\u0630\u0641 \u0627\u0644\u0641\u0636\u0641\u0636\u0627\u062A\u060C \u0627\u0644\u0625\u0639\u0644\u0627\u0646\u0627\u062A\u060C \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D\u060C \u0648\u0627\u0644\u062A\u062D\u062F\u064A\u062B\u0627\u062A.",
        "\u062D\u0638\u0631 \u0645\u0624\u0642\u062A \u0628\u0645\u062F\u0629 \u0645\u062E\u0635\u0635\u0629 (\u062F\u0642\u0627\u0626\u0642/\u0633\u0627\u0639\u0627\u062A/\u0623\u064A\u0627\u0645 \u062D\u062A\u0649 \u0633\u0646\u0629 \u0623\u0648 \u062F\u0627\u0626\u0645) \u0645\u0639 \u0623\u0633\u0628\u0627\u0628 \u062C\u0627\u0647\u0632\u0629 \u0623\u0648 \u0646\u0635 \u062D\u0631.",
        "\u062A\u0648\u0644\u064A\u062F \u0623\u0643\u0648\u0627\u062F \u062F\u0639\u0648\u0629 \u0639\u0634\u0648\u0627\u0626\u064A\u0629 \u0641\u0631\u062F\u064A\u0629 \u0648\u0628\u0627\u0644\u062F\u0641\u0639\u0627\u062A\u060C \u0648\u0632\u0631 \xAB\u0627\u0644\u0631\u0626\u064A\u0633\u064A\u0629\xBB \u062F\u0627\u062E\u0644 \u0634\u0631\u064A\u0637 \u0627\u0644\u0645\u062D\u0627\u062F\u062B\u0629.",
        "\u062A\u0634\u0641\u064A\u0631 \u0643\u0644\u0645\u0627\u062A \u0627\u0644\u0645\u0631\u0648\u0631 \u0648\u0627\u0644\u062A\u062D\u0642\u0642 \u0627\u0644\u0635\u0627\u0631\u0645 \u0645\u0646 \u0627\u0644\u062C\u0644\u0633\u0627\u062A \u0648\u062D\u0645\u0627\u064A\u0629 \u0643\u0644 \u0645\u0633\u0627\u0631\u0627\u062A \u0627\u0644\u0625\u062F\u0627\u0631\u0629."
      ],
      category: "security",
      pinned: false,
      published: true,
      dateLabel: "22 \u062F\u064A\u0633\u0645\u0628\u0631 2026",
      createdAt: now - 2 * day,
      updatedAt: now - 2 * day
    },
    {
      id: "upd-v3-0",
      version: "v3.0",
      title: "\u0625\u0637\u0644\u0627\u0642 \u0641\u0636\u0641\u0636 \u0648\u062A\u0646\u0627\u063A\u0645 \u0627\u0644\u0630\u0643\u0627\u0621 \u0627\u0644\u0627\u0635\u0637\u0646\u0627\u0639\u064A \u0648\u0627\u0644\u0648\u0636\u0639 \u0627\u0644\u0633\u0631\u064A",
      summary: "\u0647\u0648\u064A\u0629 \u062C\u062F\u064A\u062F\u0629 \u0623\u0647\u062F\u0623 \u0648\u0623\u0643\u062B\u0631 \u062A\u0631\u062A\u064A\u0628\u0627\u064B \u0645\u0639 \u0646\u0638\u0627\u0645 \u0623\u0635\u062F\u0642\u0627\u0621 \u062F\u0627\u0626\u0645\u060C \u062A\u0646\u0627\u063A\u0645 \u0630\u0643\u064A\u060C \u0648\u0648\u0636\u0639 \u0633\u0631\u064A \u064A\u062D\u0645\u064A \u062E\u0635\u0648\u0635\u064A\u0629 \u0627\u0644\u0627\u0633\u0645.",
      details: [
        "\u0642\u064A\u0627\u0633 \u0646\u0633\u0628\u0629 \u0627\u0644\u062A\u0646\u0627\u063A\u0645 \u062F\u0627\u062E\u0644 \u0627\u0644\u0645\u062D\u0627\u062F\u062B\u0629 \u0648\u0627\u0642\u062A\u0631\u0627\u062D \u0623\u0633\u0626\u0644\u0629 \u0644\u0643\u0633\u0631 \u0627\u0644\u0635\u0645\u062A.",
        "\u0625\u0645\u0643\u0627\u0646\u064A\u0629 \u0625\u0636\u0627\u0641\u0629 \u0627\u0633\u0645 \u0627\u062E\u062A\u064A\u0627\u0631\u064A \u0648\u062A\u0641\u0639\u064A\u0644 \u0627\u0644\u0648\u0636\u0639 \u0627\u0644\u0633\u0631\u064A \u0644\u0645\u0646\u0639 \u0638\u0647\u0648\u0631\u0647 \u0648\u062D\u0638\u0631 \u0627\u0644\u0633\u0627\u0626\u0644 \u0645\u0624\u0642\u062A\u0627\u064B.",
        "\u062D\u0627\u0626\u0637 \u0627\u0644\u0641\u0636\u0641\u0636\u0629 \u0627\u0644\u0645\u062C\u0647\u0648\u0644 \u0648\u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0627\u0644\u0648\u0627\u062C\u0647\u0629 \u0627\u0644\u0645\u062A\u062C\u0627\u0648\u0628\u0629 \u0645\u0639 \u0627\u0644\u062C\u0648\u0627\u0644."
      ],
      category: "improvement",
      pinned: false,
      published: true,
      dateLabel: "20 \u062F\u064A\u0633\u0645\u0628\u0631 2026",
      createdAt: now - 4 * day,
      updatedAt: now - 4 * day
    }
  ];
}
function normalizeLaunchReadinessItems(raw) {
  if (!Array.isArray(raw)) return createDefaultReadinessItems();
  return raw.filter((item) => Boolean(item && typeof item === "object")).slice(0, 10).map((item, idx) => {
    const statusRaw = String(item.status || "todo");
    const status = VALID_LAUNCH_READINESS_STATUSES.includes(
      statusRaw
    ) ? statusRaw : "todo";
    const defaultPct = status === "done" ? 100 : status === "active" ? 50 : 0;
    const pctRaw = Number(item.percent);
    const percent = Number.isFinite(pctRaw) ? Math.min(100, Math.max(0, Math.round(pctRaw))) : defaultPct;
    const cleanId = String(item.id || `ms-${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
    return {
      id: cleanId || `ms-${idx + 1}`,
      label: String(item.label || "").replace(/[\r\n]+/g, " ").trim().slice(0, 80) || "\u0645\u0631\u062D\u0644\u0629 \u062A\u062C\u0647\u064A\u0632",
      status,
      percent
    };
  });
}
function normalizeLaunchSocials(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  return {
    telegram: s.telegram ? sanitizeAdUrl(String(s.telegram)) : "",
    instagram: s.instagram ? sanitizeAdUrl(String(s.instagram)) : "",
    x: s.x ? sanitizeAdUrl(String(s.x)) : "",
    tiktok: s.tiktok ? sanitizeAdUrl(String(s.tiktok)) : "",
    whatsapp: s.whatsapp ? sanitizeAdUrl(String(s.whatsapp)) : ""
  };
}
function normalizeLaunchConfig(raw) {
  const def = createDefaultLaunchConfig();
  if (!raw || typeof raw !== "object") return def;
  const obj = raw;
  const targetAt = typeof obj.targetAt === "number" && Number.isFinite(obj.targetAt) && obj.targetAt > 0 ? Math.floor(obj.targetAt) : def.targetAt;
  const startedAt = typeof obj.startedAt === "number" && Number.isFinite(obj.startedAt) && obj.startedAt > 0 ? Math.floor(obj.startedAt) : def.startedAt;
  const highlights = Array.isArray(obj.highlights) ? obj.highlights.map((h) => String(h || "").replace(/[\r\n]+/g, " ").trim().slice(0, 120)).filter(Boolean).slice(0, 6) : def.highlights;
  const readinessMode = VALID_LAUNCH_READINESS_MODES.includes(
    obj.readinessMode
  ) ? obj.readinessMode : def.readinessMode;
  const accentTheme = VALID_LAUNCH_THEMES.includes(
    obj.accentTheme
  ) ? obj.accentTheme : def.accentTheme;
  const pctRaw = Number(obj.readinessPercent);
  const readinessPercent = Number.isFinite(pctRaw) ? Math.min(100, Math.max(0, Math.round(pctRaw))) : def.readinessPercent;
  return {
    enabled: typeof obj.enabled === "boolean" ? obj.enabled : def.enabled,
    badgeText: typeof obj.badgeText === "string" ? obj.badgeText.replace(/[\r\n]+/g, " ").trim().slice(0, 50) : def.badgeText,
    title: typeof obj.title === "string" ? obj.title.replace(/[\r\n]+/g, " ").trim().slice(0, 120) || def.title : def.title,
    subtitle: typeof obj.subtitle === "string" ? obj.subtitle.replace(/[\r\n]+/g, " ").trim().slice(0, 320) : def.subtitle,
    targetAt,
    startedAt,
    autoOpenOnZero: typeof obj.autoOpenOnZero === "boolean" ? obj.autoOpenOnZero : def.autoOpenOnZero,
    waitlistEnabled: typeof obj.waitlistEnabled === "boolean" ? obj.waitlistEnabled : def.waitlistEnabled,
    highlights,
    ctaText: typeof obj.ctaText === "string" ? obj.ctaText.replace(/[\r\n]+/g, " ").trim().slice(0, 50) : "",
    ctaUrl: obj.ctaUrl !== void 0 ? sanitizeAdUrl(obj.ctaUrl) : "",
    readinessMode,
    readinessPercent,
    readinessLabel: typeof obj.readinessLabel === "string" ? obj.readinessLabel.replace(/[\r\n]+/g, " ").trim().slice(0, 40) || def.readinessLabel : def.readinessLabel,
    showReadinessBar: typeof obj.showReadinessBar === "boolean" ? obj.showReadinessBar : def.showReadinessBar,
    showMilestones: typeof obj.showMilestones === "boolean" ? obj.showMilestones : def.showMilestones,
    readinessItems: obj.readinessItems !== void 0 ? normalizeLaunchReadinessItems(obj.readinessItems) : def.readinessItems,
    accentTheme,
    tickerText: typeof obj.tickerText === "string" ? obj.tickerText.replace(/[\r\n]+/g, " ").trim().slice(0, 140) : def.tickerText,
    showWaitlistCount: typeof obj.showWaitlistCount === "boolean" ? obj.showWaitlistCount : def.showWaitlistCount,
    codesSystemEnabled: typeof obj.codesSystemEnabled === "boolean" ? obj.codesSystemEnabled : def.codesSystemEnabled,
    earlyAccessEnabled: typeof obj.earlyAccessEnabled === "boolean" ? obj.earlyAccessEnabled : def.earlyAccessEnabled,
    allowPersonalCodeUnlock: typeof obj.allowPersonalCodeUnlock === "boolean" ? obj.allowPersonalCodeUnlock : def.allowPersonalCodeUnlock,
    earlyAccessTitle: typeof obj.earlyAccessTitle === "string" ? obj.earlyAccessTitle.replace(/[\r\n]+/g, " ").trim().slice(0, 80) || def.earlyAccessTitle : def.earlyAccessTitle,
    earlyAccessHint: typeof obj.earlyAccessHint === "string" ? obj.earlyAccessHint.replace(/[\r\n]+/g, " ").trim().slice(0, 140) : def.earlyAccessHint,
    vipWelcomeMessage: typeof obj.vipWelcomeMessage === "string" ? obj.vipWelcomeMessage.replace(/[\r\n]+/g, " ").trim().slice(0, 180) : def.vipWelcomeMessage,
    accessDeniedMessage: typeof obj.accessDeniedMessage === "string" ? obj.accessDeniedMessage.replace(/[\r\n]+/g, " ").trim().slice(0, 180) : def.accessDeniedMessage,
    welcomeEmailEnabled: typeof obj.welcomeEmailEnabled === "boolean" ? obj.welcomeEmailEnabled : def.welcomeEmailEnabled,
    welcomeEmailSubject: typeof obj.welcomeEmailSubject === "string" ? obj.welcomeEmailSubject.replace(/[\r\n]+/g, " ").trim().slice(0, 120) || def.welcomeEmailSubject : def.welcomeEmailSubject,
    welcomeEmailBody: typeof obj.welcomeEmailBody === "string" ? obj.welcomeEmailBody.trim().slice(0, 500) || def.welcomeEmailBody : def.welcomeEmailBody,
    socials: obj.socials !== void 0 ? normalizeLaunchSocials(obj.socials) : def.socials
  };
}
function normalizeUpdateItem(raw, fallback) {
  const now = Date.now();
  const base = fallback || {
    id: `upd-${now}-${crypto2.randomBytes(3).toString("hex")}`,
    version: "v1.0",
    title: "",
    summary: "",
    details: [],
    category: "feature",
    pinned: false,
    published: true,
    dateLabel: new Intl.DateTimeFormat("ar-IQ", {
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(new Date(now)),
    createdAt: now,
    updatedAt: now
  };
  const details = Array.isArray(raw.details) ? raw.details.map((d) => String(d || "").replace(/[\r\n]+/g, " ").trim().slice(0, 220)).filter(Boolean).slice(0, 12) : base.details;
  return {
    id: base.id,
    version: typeof raw.version === "string" ? raw.version.replace(/[\r\n]+/g, " ").trim().slice(0, 24) || base.version : base.version,
    title: typeof raw.title === "string" ? raw.title.replace(/[\r\n]+/g, " ").trim().slice(0, 120) : base.title,
    summary: typeof raw.summary === "string" ? raw.summary.replace(/[\r\n]+/g, " ").trim().slice(0, 320) : base.summary,
    details,
    category: VALID_UPDATE_CATEGORIES.includes(raw.category) ? raw.category : base.category,
    pinned: typeof raw.pinned === "boolean" ? raw.pinned : base.pinned,
    published: typeof raw.published === "boolean" ? raw.published : base.published,
    dateLabel: typeof raw.dateLabel === "string" ? raw.dateLabel.replace(/[\r\n]+/g, " ").trim().slice(0, 48) || base.dateLabel : base.dateLabel,
    createdAt: base.createdAt,
    updatedAt: now
  };
}
var DEFAULT_SECURITY_CONFIG = {
  iraqOnlyEnabled: true,
  blockVpn: false,
  blockLinks: true,
  blockPhones: true,
  strictProfanity: true,
  antiBlackmail: true,
  antiFlood: true,
  maxStrikesBeforeBan: 5,
  minChatSecondsBeforeSkip: 20,
  fastSkipLimit: 3,
  fastSkipCooldownSec: 45,
  secretNameBanMinutes: 15,
  ventWallEnabled: true,
  maintenanceMode: false,
  maintenanceMessage: "\u0646\u0639\u0645\u0644 \u062D\u0627\u0644\u064A\u0627\u064B \u0639\u0644\u0649 \u062A\u062D\u062F\u064A\u062B \u0648\u062A\u0637\u0648\u064A\u0631 \u0645\u0646\u0635\u0629 \u0641\u0636\u0641\u0636 \u0644\u062A\u062C\u0631\u0628\u0629 \u0623\u0641\u0636\u0644 \u0648\u0623\u0633\u0631\u0639. \u0646\u0631\u062C\u0639 \u0644\u0643\u0645 \u0642\u0631\u064A\u0628\u0627\u064B \u2764\uFE0F",
  maintenanceEta: "\u062F\u0642\u0627\u0626\u0642 \u0642\u0644\u064A\u0644\u0629"
};
var DATA_DIR = path.resolve(process.cwd(), "data");
var STORE_PATH = path.join(DATA_DIR, "store.json");
var USER_ID_RE = /^u_[a-zA-Z0-9-]{8,64}$/;
var INVITE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var state = loadStore();
function loadStore() {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, "utf8");
      const parsed = JSON.parse(raw);
      return {
        secret: typeof parsed.secret === "string" && parsed.secret.length >= 32 ? parsed.secret : crypto2.randomBytes(32).toString("hex"),
        adminPasswordHash: typeof parsed.adminPasswordHash === "string" ? parsed.adminPasswordHash : null,
        ownerTokenVersion: typeof parsed.ownerTokenVersion === "number" && parsed.ownerTokenVersion >= 1 ? Math.floor(parsed.ownerTokenVersion) : 1,
        ownerUserId: typeof parsed.ownerUserId === "string" ? parsed.ownerUserId : null,
        ownerTagline: typeof parsed.ownerTagline === "string" ? parsed.ownerTagline.slice(0, 80) : "",
        announcement: parsed.announcement && typeof parsed.announcement === "object" && parsed.announcement.text ? parsed.announcement : null,
        adsConfig: parsed.adsConfig !== void 0 ? normalizeAdsConfig(parsed.adsConfig) : createDefaultAdsConfig(),
        launchConfig: parsed.launchConfig !== void 0 ? normalizeLaunchConfig(parsed.launchConfig) : createDefaultLaunchConfig(),
        launchWaitlist: Array.isArray(parsed.launchWaitlist) ? parsed.launchWaitlist.slice(0, 500) : [],
        launchAccessCodes: Array.isArray(parsed.launchAccessCodes) ? parsed.launchAccessCodes.slice(0, 500) : [],
        updates: Array.isArray(parsed.updates) ? parsed.updates.filter((u) => Boolean(u && typeof u === "object" && typeof u.id === "string")).slice(0, 60).map((u) => normalizeUpdateItem(u, u)) : createDefaultUpdates(),
        delegatedAdmins: Array.isArray(parsed.delegatedAdmins) ? parsed.delegatedAdmins : [],
        invites: {
          active: Array.isArray(parsed.invites?.active) ? parsed.invites.active : [],
          used: Array.isArray(parsed.invites?.used) ? parsed.invites.used : []
        },
        users: parsed.users && typeof parsed.users === "object" ? parsed.users : {},
        dms: parsed.dms && typeof parsed.dms === "object" ? parsed.dms : {},
        reports: Array.isArray(parsed.reports) ? parsed.reports : [],
        securityConfig: {
          ...DEFAULT_SECURITY_CONFIG,
          ...parsed.securityConfig && typeof parsed.securityConfig === "object" ? parsed.securityConfig : {}
        },
        securityEvents: Array.isArray(parsed.securityEvents) ? parsed.securityEvents : [],
        blockedIpHashes: Array.isArray(parsed.blockedIpHashes) ? parsed.blockedIpHashes : [],
        customBannedWords: Array.isArray(parsed.customBannedWords) ? parsed.customBannedWords : [],
        vents: Array.isArray(parsed.vents) ? parsed.vents : []
      };
    }
  } catch (err) {
    console.error("Failed to read store.json, initializing fresh store:", err);
  }
  const fresh = {
    secret: crypto2.randomBytes(32).toString("hex"),
    adminPasswordHash: null,
    ownerTokenVersion: 1,
    ownerUserId: null,
    ownerTagline: "",
    announcement: null,
    adsConfig: createDefaultAdsConfig(),
    launchConfig: createDefaultLaunchConfig(),
    launchWaitlist: [],
    launchAccessCodes: [],
    updates: createDefaultUpdates(),
    delegatedAdmins: [],
    invites: { active: [], used: [] },
    users: {},
    dms: {},
    reports: [],
    securityConfig: { ...DEFAULT_SECURITY_CONFIG },
    securityEvents: [],
    blockedIpHashes: [],
    customBannedWords: [],
    vents: []
  };
  persistStore(fresh);
  return fresh;
}
function persistStore(target = state) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true, mode: 448 });
    } else {
      try {
        fs.chmodSync(DATA_DIR, 448);
      } catch {
      }
    }
    const tmpPath = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(target, null, 2), { encoding: "utf8", mode: 384 });
    fs.renameSync(tmpPath, STORE_PATH);
    try {
      fs.chmodSync(STORE_PATH, 384);
    } catch {
    }
  } catch (err) {
    console.error("Failed to persist store:", err);
  }
}
function getStoreSecret() {
  return process.env.TOKEN_SECRET?.trim() || state.secret;
}
function hmacSign(payload) {
  return crypto2.createHmac("sha256", getStoreSecret()).update(payload).digest("base64url");
}
function safeEqual(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto2.timingSafeEqual(bufA, bufB);
}
function isValidUserId(id) {
  return typeof id === "string" && USER_ID_RE.test(id.trim());
}
function deriveShortCode(userId) {
  const digest = crypto2.createHash("sha256").update(userId).digest();
  const num = digest.readUInt32BE(0) % 9e3 + 1e3;
  return String(num);
}
function getOrCreateUser(userId, gender) {
  const id = userId.trim();
  let user = state.users[id];
  let changed = false;
  if (!user) {
    let shortCode = deriveShortCode(id);
    const existingCodes = new Set(Object.values(state.users).map((u) => u.shortCode));
    let attempts = 0;
    while (existingCodes.has(shortCode) && attempts < 20) {
      shortCode = String(1e3 + Math.floor(Math.random() * 9e3));
      attempts++;
    }
    const now = Date.now();
    user = {
      userId: id,
      shortCode,
      gender: gender === "boy" || gender === "girl" ? gender : null,
      role: "chat",
      reputation: 100,
      reportsCount: 0,
      profanityStrikes: 0,
      banned: false,
      banReason: null,
      bannedAt: null,
      friendIds: [],
      friendAddedAt: {},
      pendingRequests: [],
      createdAt: now,
      lastSeen: now
    };
    state.users[id] = user;
    changed = true;
  } else {
    if ((gender === "boy" || gender === "girl") && user.gender !== gender) {
      user.gender = gender;
      changed = true;
    }
    if (!user.shortCode) {
      user.shortCode = deriveShortCode(id);
      changed = true;
    }
    if (!user.createdAt) {
      user.createdAt = user.lastSeen || Date.now();
      changed = true;
    }
    if (!user.role) {
      user.role = "chat";
      changed = true;
    }
  }
  if (changed) persistStore();
  return user;
}
function setUserRole(userId, role) {
  const user = state.users[userId.trim()];
  if (!user) return;
  if (user.role !== role) {
    user.role = role;
    persistStore();
  }
}
function getUser(userId) {
  return state.users[userId.trim()];
}
function findUserByShortCode(rawCode) {
  const clean = rawCode.replace(/^#/, "").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,10}$/.test(clean)) return void 0;
  return Object.values(state.users).find((u) => (u.shortCode || "").toUpperCase() === clean);
}
function setUserShortCode(userId, rawCode) {
  const clean = rawCode.replace(/^#/, "").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,10}$/.test(clean)) {
    return {
      ok: false,
      message: "\u0627\u0644\u0643\u0648\u062F \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0645\u0646 2 \u0625\u0644\u0649 10 \u0623\u062D\u0631\u0641 \u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0629 \u0623\u0648 \u0623\u0631\u0642\u0627\u0645 (\u0623\u0648 - \u0648 _)."
    };
  }
  const user = getOrCreateUser(userId);
  const taken = Object.values(state.users).find(
    (u) => u.userId !== user.userId && (u.shortCode || "").toUpperCase() === clean
  );
  if (taken) {
    return { ok: false, message: "\u0647\u0630\u0627 \u0627\u0644\u0643\u0648\u062F \u0645\u0633\u062A\u062E\u062F\u0645 \u0628\u0627\u0644\u0641\u0639\u0644 \u0645\u0646 \u0634\u062E\u0635 \u0622\u062E\u0631." };
  }
  const oldCode = user.shortCode;
  user.shortCode = clean;
  if (Array.isArray(state.delegatedAdmins)) {
    for (const adm of state.delegatedAdmins) {
      if (adm.userId === user.userId) {
        adm.shortCode = clean;
      }
    }
  }
  if (state.announcement && state.announcement.authorShortCode === oldCode) {
    state.announcement.authorShortCode = clean;
  }
  logSecurityEvent({
    type: "CONFIG_UPDATED",
    severity: "info",
    summary: `\u062A\u0645 \u062A\u063A\u064A\u064A\u0631 \u0643\u0648\u062F \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0645\u0646 #${oldCode} \u0625\u0644\u0649 #${clean}`,
    actorShortCode: clean
  });
  persistStore();
  return { ok: true, shortCode: clean };
}
function setUserBio(userId, rawBio) {
  const user = getOrCreateUser(userId);
  const bio = rawBio.replace(/[\r\n]+/g, " ").trim().slice(0, 90);
  user.bio = bio;
  persistStore();
  return bio;
}
function setUserProfileSettings(userId, patch) {
  const user = getOrCreateUser(userId);
  if (typeof patch.displayName === "string") {
    user.displayName = patch.displayName.replace(/[\r\n]+/g, " ").trim().slice(0, 22);
  }
  if (typeof patch.secretMode === "boolean") {
    user.secretMode = patch.secretMode;
  }
  persistStore();
  return {
    displayName: user.displayName || "",
    secretMode: Boolean(user.secretMode)
  };
}
function getActiveTempBan(userId) {
  const user = state.users[userId.trim()];
  if (!user || !user.tempBanUntil) {
    return { active: false, until: null, remainingSec: 0, reason: null };
  }
  const now = Date.now();
  if (user.tempBanUntil <= now) {
    user.tempBanUntil = null;
    user.tempBanReason = null;
    persistStore();
    return { active: false, until: null, remainingSec: 0, reason: null };
  }
  return {
    active: true,
    until: user.tempBanUntil,
    remainingSec: Math.max(1, Math.ceil((user.tempBanUntil - now) / 1e3)),
    reason: user.tempBanReason || "\u062D\u0638\u0631 \u0645\u0624\u0642\u062A \u0628\u0633\u0628\u0628 \u0645\u062E\u0627\u0644\u0641\u0629 \u0627\u0644\u062E\u0635\u0648\u0635\u064A\u0629"
  };
}
function setUserTempBan(userId, minutes, reason, eventType = "TEMP_BAN") {
  const user = state.users[userId.trim()];
  if (!user) return null;
  if (minutes <= 0) {
    user.tempBanUntil = null;
    user.tempBanReason = null;
    persistStore();
    return { until: 0, remainingSec: 0, reason: "" };
  }
  const clampedMin = Math.min(525600, Math.max(1, Math.round(minutes)));
  const until = Date.now() + clampedMin * 6e4;
  user.tempBanUntil = until;
  user.tempBanReason = reason.trim().slice(0, 200) || "\u062D\u0638\u0631 \u0645\u0624\u0642\u062A \u0645\u0646 \u0627\u0644\u0645\u0646\u0635\u0629";
  user.reputation = Math.max(0, user.reputation - 10);
  logSecurityEvent({
    type: eventType,
    severity: "high",
    summary: `\u062D\u0638\u0631 \u0645\u0624\u0642\u062A (${clampedMin} \u062F) \u0644\u0644\u0645\u0633\u062A\u062E\u062F\u0645 #${user.shortCode}: ${user.tempBanReason}`,
    actorShortCode: user.shortCode
  });
  persistStore();
  return {
    until,
    remainingSec: clampedMin * 60,
    reason: user.tempBanReason
  };
}
function getAnnouncement() {
  return state.announcement;
}
function setAnnouncement(text, authorShortCode) {
  const clean = text.replace(/[\r\n]+/g, " ").trim().slice(0, 160);
  if (!clean) {
    state.announcement = null;
  } else {
    state.announcement = {
      text: clean,
      updatedAt: Date.now(),
      authorShortCode: authorShortCode || null
    };
  }
  logSecurityEvent({
    type: "ANNOUNCEMENT_UPDATED",
    severity: "info",
    summary: clean ? `\u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u0627\u0644\u0639\u0627\u0644\u0645\u064A: ${clean.slice(0, 50)}` : "\u0625\u0632\u0627\u0644\u0629 \u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u0627\u0644\u0639\u0627\u0644\u0645\u064A",
    actorShortCode: authorShortCode || void 0
  });
  persistStore();
  return state.announcement;
}
function getOwnerTagline() {
  return state.ownerTagline || "";
}
function setOwnerTagline(raw) {
  state.ownerTagline = raw.replace(/[\r\n]+/g, " ").trim().slice(0, 80);
  persistStore();
  return state.ownerTagline;
}
function recordReferral(referrerCode, newUserId) {
  const newUser = getOrCreateUser(newUserId);
  if (newUser.referredBy) return false;
  const target = findUserByShortCode(referrerCode);
  if (!target || target.userId === newUser.userId) return false;
  newUser.referredBy = target.shortCode;
  target.invitesCount = (target.invitesCount || 0) + 1;
  persistStore();
  return true;
}
function recordGratitudeStamp(targetUserId, tag) {
  const target = state.users[targetUserId.trim()];
  if (!target) return null;
  target.gratitudeCount = (target.gratitudeCount || 0) + 1;
  if (!target.gratitudeTags) target.gratitudeTags = {};
  target.gratitudeTags[tag] = (target.gratitudeTags[tag] || 0) + 1;
  target.reputation = Math.min(100, target.reputation + 2);
  persistStore();
  return { gratitudeCount: target.gratitudeCount, trustScore: target.reputation };
}
var DEFAULT_BADGE_PRESETS = {
  owner: { label: "\u0631\u0627\u0639\u064A \u0641\u0636\u0641\u0636", color: "gold", glow: true },
  admin: { label: "\u0645\u0634\u0631\u0641 \u0641\u0636\u0641\u0636", color: "indigo", glow: true },
  vip: { label: "\u0639\u0636\u0648 \u0645\u0645\u064A\u0632", color: "emerald", glow: true },
  listener_pro: { label: "\u0645\u0633\u062A\u0645\u0639 \u0630\u0647\u0628\u064A", color: "teal", glow: false },
  founder: { label: "\u0645\u0628\u0627\u062F\u0631 \u0623\u0648\u0627\u0626\u0644", color: "violet", glow: true },
  peacemaker: { label: "\u0635\u0627\u0646\u0639 \u0633\u0644\u0627\u0645", color: "emerald", glow: false },
  spark: { label: "\u0631\u0648\u062D \u0627\u0644\u062D\u0648\u0627\u0631", color: "rose", glow: false }
};
var ALLOWED_BADGE_KEYS = new Set(Object.keys(DEFAULT_BADGE_PRESETS));
var ALLOWED_BADGE_COLORS = /* @__PURE__ */ new Set(["gold", "indigo", "emerald", "rose", "violet", "teal"]);
function normalizeUserBadge(raw, allowOwnerBadge) {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw;
  const rawKey = typeof obj.key === "string" ? obj.key.trim() : "";
  if (!ALLOWED_BADGE_KEYS.has(rawKey)) return null;
  const key = rawKey;
  if (key === "owner" && !allowOwnerBadge) return null;
  const preset = DEFAULT_BADGE_PRESETS[key];
  const label = typeof obj.label === "string" && obj.label.trim().length >= 2 ? obj.label.trim().slice(0, 24) : preset.label;
  const color = typeof obj.color === "string" && ALLOWED_BADGE_COLORS.has(obj.color) ? obj.color : preset.color;
  const glow = typeof obj.glow === "boolean" ? obj.glow : preset.glow;
  return { key, label, color, glow };
}
function setUserBadge(userId, badge) {
  const user = state.users[userId.trim()];
  if (!user) return null;
  user.badge = badge;
  logSecurityEvent({
    type: "BADGE_UPDATED",
    severity: "info",
    summary: badge ? `\u062A\u0645 \u0645\u0646\u062D \u0648\u062F\u062C\u062A "${badge.label}" \u0644\u0644\u0645\u0633\u062A\u062E\u062F\u0645 #${user.shortCode}` : `\u062A\u0645\u062A \u0625\u0632\u0627\u0644\u0629 \u0627\u0644\u0648\u062F\u062C\u062A \u0645\u0646 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 #${user.shortCode}`,
    actorShortCode: user.shortCode
  });
  persistStore();
  return user;
}
function getOwnerUserId() {
  return state.ownerUserId;
}
function claimOwnerAccount(userId) {
  const user = getOrCreateUser(userId);
  if (state.ownerUserId && state.ownerUserId !== user.userId) {
    const existing = state.users[state.ownerUserId];
    return {
      ok: false,
      locked: true,
      message: `\u062A\u0645 \u0631\u0628\u0637 \u062D\u0633\u0627\u0628 \u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639 \u0645\u0633\u0628\u0642\u0627\u064B (${existing ? `#${existing.shortCode}` : state.ownerUserId}) \u0648\u0644\u0627 \u064A\u0645\u0643\u0646 \u0644\u063A\u064A\u0631\u0647 \u0623\u062E\u0630\u0647. \u0627\u0644\u0645\u0627\u0644\u0643 \u0627\u0644\u062D\u0627\u0644\u064A \u0641\u0642\u0637 \u064A\u0642\u062F\u0631 \u064A\u0646\u0642\u0644 \u0627\u0644\u0645\u0644\u0643\u064A\u0629.`
    };
  }
  state.ownerUserId = user.userId;
  user.staffRole = "owner";
  state.delegatedAdmins = state.delegatedAdmins.filter((a) => a.userId !== user.userId);
  if (!user.badge || user.badge.key === "admin") {
    user.badge = {
      key: "owner",
      label: DEFAULT_BADGE_PRESETS.owner.label,
      color: "gold",
      glow: true
    };
  }
  logSecurityEvent({
    type: "STAFF_UPDATED",
    severity: "info",
    summary: `\u062A\u0645 \u0642\u0641\u0644 \u0648\u0631\u0628\u0637 \u062D\u0633\u0627\u0628 \u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639 \u0627\u0644\u0623\u0648\u0644 #${user.shortCode}`,
    actorShortCode: user.shortCode
  });
  persistStore();
  return { ok: true, owner: user };
}
function resolveUserByIdOrCode(raw) {
  const clean = raw.trim();
  if (!clean) return void 0;
  if (state.users[clean]) return state.users[clean];
  return findUserByShortCode(clean);
}
function transferOwnerAccount(targetRaw) {
  const target = resolveUserByIdOrCode(targetRaw);
  if (!target) {
    return { ok: false, message: "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u0646\u0642\u0644 \u0627\u0644\u0645\u0644\u0643\u064A\u0629 \u0644\u0647 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." };
  }
  const oldOwnerId = state.ownerUserId;
  if (oldOwnerId && oldOwnerId !== target.userId) {
    const prev = state.users[oldOwnerId];
    if (prev) {
      prev.staffRole = null;
      if (prev.badge?.key === "owner") prev.badge = null;
    }
  }
  state.ownerUserId = target.userId;
  target.staffRole = "owner";
  target.banned = false;
  target.banReason = null;
  target.tempBanUntil = null;
  target.tempBanReason = null;
  state.delegatedAdmins = state.delegatedAdmins.filter((a) => a.userId !== target.userId);
  target.badge = {
    key: "owner",
    label: DEFAULT_BADGE_PRESETS.owner.label,
    color: "gold",
    glow: true
  };
  logSecurityEvent({
    type: "STAFF_UPDATED",
    severity: "warn",
    summary: `\u062A\u0645 \u0646\u0642\u0644 \u0645\u0644\u0643\u064A\u0629 \u0627\u0644\u0645\u0648\u0642\u0639 \u0625\u0644\u0649 #${target.shortCode}`,
    actorShortCode: target.shortCode
  });
  persistStore();
  return { ok: true, oldOwnerId, newOwner: target };
}
function listDelegatedAdmins() {
  return state.delegatedAdmins.map((a) => ({
    userId: a.userId,
    shortCode: a.shortCode,
    label: a.label,
    permissions: normalizeAdminPermissions(a.permissions),
    createdAt: a.createdAt
  }));
}
function grantAdminToUser(params) {
  const user = resolveUserByIdOrCode(params.userId);
  if (!user) return { ok: false, message: "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F. \u062A\u0623\u0643\u062F \u0645\u0646 \u0627\u062E\u062A\u064A\u0627\u0631\u0647 \u0645\u0646 \u0627\u0644\u0642\u0627\u0626\u0645\u0629 \u0623\u0648 \u0643\u062A\u0627\u0628\u0629 \u0643\u0648\u062F\u0647 #XXXX." };
  if (user.userId === state.ownerUserId) {
    return { ok: false, message: "\u0647\u0630\u0627 \u0627\u0644\u062D\u0633\u0627\u0628 \u0647\u0648 \u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639 \u0628\u0627\u0644\u0641\u0639\u0644." };
  }
  const pass = params.password.trim();
  if (pass.length < 6) {
    return { ok: false, message: "\u064A\u062C\u0628 \u0623\u0646 \u062A\u062A\u0643\u0648\u0646 \u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0627\u0644\u0645\u0634\u0631\u0641 \u0645\u0646 6 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644." };
  }
  const label = (params.label || "").trim().slice(0, 32) || `\u0645\u0634\u0631\u0641 #${user.shortCode}`;
  const permissions = normalizeAdminPermissions(params.permissions);
  const entry = {
    userId: user.userId,
    shortCode: user.shortCode,
    label,
    passwordHash: hashPassword(pass),
    permissions,
    createdAt: Date.now()
  };
  state.delegatedAdmins = state.delegatedAdmins.filter((a) => a.userId !== user.userId);
  state.delegatedAdmins.unshift(entry);
  user.staffRole = "admin";
  if (!user.badge || user.badge.key === "admin") {
    user.badge = {
      key: "admin",
      label: label || DEFAULT_BADGE_PRESETS.admin.label,
      color: "indigo",
      glow: true
    };
  }
  logSecurityEvent({
    type: "STAFF_UPDATED",
    severity: "info",
    summary: `\u062A\u0645 \u0645\u0646\u062D \u0635\u0644\u0627\u062D\u064A\u0629 \u0645\u0634\u0631\u0641 \u0644\u0644\u0645\u0633\u062A\u062E\u062F\u0645 #${user.shortCode}`,
    actorShortCode: user.shortCode
  });
  persistStore();
  return {
    ok: true,
    admin: {
      userId: entry.userId,
      shortCode: entry.shortCode,
      label: entry.label,
      permissions,
      createdAt: entry.createdAt
    }
  };
}
function updateDelegatedAdmin(params) {
  const entry = state.delegatedAdmins.find((a) => a.userId === params.userId.trim());
  if (!entry) return { ok: false, message: "\u0627\u0644\u0645\u0634\u0631\u0641 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." };
  if (typeof params.password === "string" && params.password.trim()) {
    const pass = params.password.trim();
    if (pass.length < 6 || pass.length > 128) {
      return { ok: false, message: "\u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0627\u0644\u0645\u0634\u0631\u0641 \u064A\u062C\u0628 \u0623\u0646 \u062A\u0643\u0648\u0646 \u0628\u064A\u0646 6 \u0648 128 \u062D\u0631\u0641\u0627\u064B." };
    }
    entry.passwordHash = hashPassword(pass);
    entry.tokenVersion = (entry.tokenVersion || 1) + 1;
  }
  if (typeof params.label === "string" && params.label.trim()) {
    entry.label = params.label.trim().slice(0, 32);
    const u = state.users[entry.userId];
    if (u?.badge?.key === "admin") {
      u.badge.label = entry.label;
    }
  }
  if (params.permissions && typeof params.permissions === "object") {
    entry.permissions = normalizeAdminPermissions({
      ...normalizeAdminPermissions(entry.permissions),
      ...params.permissions
    });
  }
  logSecurityEvent({
    type: "STAFF_UPDATED",
    severity: "info",
    summary: `\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0635\u0644\u0627\u062D\u064A\u0627\u062A/\u0631\u0645\u0632 \u0627\u0644\u0645\u0634\u0631\u0641 #${entry.shortCode}`,
    actorShortCode: entry.shortCode
  });
  persistStore();
  return {
    ok: true,
    admin: {
      userId: entry.userId,
      shortCode: entry.shortCode,
      label: entry.label,
      permissions: normalizeAdminPermissions(entry.permissions),
      createdAt: entry.createdAt
    }
  };
}
function revokeAdminFromUser(userId) {
  const id = userId.trim();
  if (id === state.ownerUserId) return false;
  const before = state.delegatedAdmins.length;
  state.delegatedAdmins = state.delegatedAdmins.filter((a) => a.userId !== id);
  const user = state.users[id];
  if (user) {
    user.staffRole = null;
    if (user.badge?.key === "admin") {
      user.badge = null;
    }
    logSecurityEvent({
      type: "STAFF_UPDATED",
      severity: "warn",
      summary: `\u062A\u0645 \u0633\u062D\u0628 \u0635\u0644\u0627\u062D\u064A\u0629 \u0627\u0644\u0645\u0634\u0631\u0641 \u0645\u0646 #${user.shortCode}`,
      actorShortCode: user.shortCode
    });
  }
  persistStore();
  return state.delegatedAdmins.length !== before || Boolean(user);
}
function updateUserByAdmin(userId, patch) {
  const user = state.users[userId.trim()];
  if (!user) return null;
  if ("gender" in patch) {
    user.gender = patch.gender === "boy" || patch.gender === "girl" ? patch.gender : null;
  }
  if (typeof patch.displayName === "string") {
    user.displayName = patch.displayName.replace(/[\r\n]+/g, " ").trim().slice(0, 22);
  }
  if (typeof patch.bio === "string") {
    user.bio = patch.bio.replace(/[\r\n]+/g, " ").trim().slice(0, 90);
  }
  if (typeof patch.secretMode === "boolean") {
    user.secretMode = patch.secretMode;
  }
  if (patch.role === "venter" || patch.role === "listener" || patch.role === "chat") {
    user.role = patch.role;
  }
  if (typeof patch.reputation === "number" && Number.isFinite(patch.reputation)) {
    user.reputation = Math.max(0, Math.min(100, Math.round(patch.reputation)));
  }
  logSecurityEvent({
    type: "CONFIG_UPDATED",
    severity: "info",
    summary: `\u062A\u0645 \u062A\u0639\u062F\u064A\u0644 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 #${user.shortCode} \u0645\u0646 \u0644\u0648\u062D\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629`,
    actorShortCode: user.shortCode
  });
  persistStore();
  return user;
}
function resetUserByAdmin(userId, clearFriends = false) {
  const user = state.users[userId.trim()];
  if (!user) return null;
  user.gender = null;
  user.role = "chat";
  user.bio = "";
  user.displayName = "";
  user.secretMode = false;
  user.reputation = 100;
  user.reportsCount = 0;
  user.profanityStrikes = 0;
  user.gratitudeCount = 0;
  user.gratitudeTags = {};
  user.banned = false;
  user.banReason = null;
  user.bannedAt = null;
  user.tempBanUntil = null;
  user.tempBanReason = null;
  if (clearFriends) {
    for (const fid of user.friendIds) {
      const f = state.users[fid];
      if (f) {
        f.friendIds = f.friendIds.filter((id) => id !== user.userId);
        delete f.friendAddedAt[user.userId];
      }
      delete state.dms[dmKey(user.userId, fid)];
    }
    user.friendIds = [];
    user.friendAddedAt = {};
    user.pinnedFriendIds = [];
    user.blockedUserIds = [];
    user.pendingRequests = [];
  }
  logSecurityEvent({
    type: "CONFIG_UPDATED",
    severity: "warn",
    summary: `\u062A\u0645 \u062A\u0635\u0641\u064A\u0631 \u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 #${user.shortCode}${clearFriends ? " \u0645\u0639 \u0627\u0644\u0623\u0635\u062F\u0642\u0627\u0621 \u0648\u0627\u0644\u0631\u0633\u0627\u0626\u0644" : ""}`,
    actorShortCode: user.shortCode
  });
  persistStore();
  return user;
}
function resetDatabase(preserveAdminPassword = true) {
  const next = {
    secret: state.secret,
    adminPasswordHash: preserveAdminPassword ? state.adminPasswordHash : null,
    ownerTokenVersion: (state.ownerTokenVersion || 1) + 1,
    ownerUserId: null,
    ownerTagline: "",
    announcement: null,
    adsConfig: state.adsConfig || createDefaultAdsConfig(),
    launchConfig: state.launchConfig || createDefaultLaunchConfig(),
    launchWaitlist: [],
    launchAccessCodes: [],
    updates: state.updates || createDefaultUpdates(),
    delegatedAdmins: [],
    invites: { active: [], used: [] },
    users: {},
    dms: {},
    reports: [],
    securityConfig: { ...DEFAULT_SECURITY_CONFIG },
    securityEvents: [
      {
        id: `ev-${Date.now()}-reset`,
        type: "CONFIG_UPDATED",
        severity: "warn",
        summary: "\u062A\u0645 \u062A\u0635\u0641\u064A\u0631 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0628\u0627\u0644\u0643\u0627\u0645\u0644",
        timestamp: Date.now()
      }
    ],
    blockedIpHashes: [],
    customBannedWords: [],
    vents: []
  };
  state = next;
  persistStore(next);
}
function purgeNonOwnerUsers(mode, onlineUserIds) {
  let removed = 0;
  const adminIds = new Set(state.delegatedAdmins.map((a) => a.userId));
  const keptUsers = {};
  const removedIds = /* @__PURE__ */ new Set();
  for (const [uid, u] of Object.entries(state.users)) {
    const isProtected = uid === state.ownerUserId || adminIds.has(uid);
    const shouldRemove = !isProtected && (mode === "all" || !onlineUserIds.has(uid));
    if (shouldRemove) {
      removed += 1;
      removedIds.add(uid);
    } else {
      keptUsers[uid] = u;
    }
  }
  if (removed > 0) {
    state.users = keptUsers;
    for (const u of Object.values(state.users)) {
      u.friendIds = u.friendIds.filter((fid) => !removedIds.has(fid));
      u.pendingRequests = u.pendingRequests.filter((r) => !removedIds.has(r.fromUserId));
      if (u.pinnedFriendIds) u.pinnedFriendIds = u.pinnedFriendIds.filter((fid) => !removedIds.has(fid));
      if (u.blockedUserIds) u.blockedUserIds = u.blockedUserIds.filter((bid) => !removedIds.has(bid));
    }
    for (const key of Object.keys(state.dms)) {
      const [a, b] = key.split("::");
      if (removedIds.has(a) || removedIds.has(b)) {
        delete state.dms[key];
      }
    }
    logSecurityEvent({
      type: "CONFIG_UPDATED",
      severity: "warn",
      summary: `\u062A\u0645 \u0645\u0633\u062D ${removed} \u0645\u0633\u062A\u062E\u062F\u0645 (${mode === "all" ? "\u062C\u0645\u064A\u0639 \u063A\u064A\u0631 \u0627\u0644\u0645\u0627\u0644\u0643/\u0627\u0644\u0645\u0634\u0631\u0641\u064A\u0646" : "\u063A\u064A\u0631 \u0627\u0644\u0645\u062A\u0635\u0644\u064A\u0646 \u0641\u0642\u0637"})`
    });
    persistStore();
  }
  return removed;
}
function touchUser(userId) {
  const user = state.users[userId.trim()];
  if (user) {
    user.lastSeen = Date.now();
    persistStore();
  }
}
function signUserToken(userId) {
  const sig = hmacSign(`user:${userId}`);
  return `${userId}.${sig}`;
}
function verifyUserToken(token) {
  if (typeof token !== "string" || !token.includes(".")) return null;
  const dotIdx = token.lastIndexOf(".");
  const userId = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!isValidUserId(userId)) return null;
  const expected = hmacSign(`user:${userId}`);
  return safeEqual(sig, expected) ? userId : null;
}
function signExpatToken(code) {
  const payload = Buffer.from(JSON.stringify({ code, issuedAt: Date.now() })).toString("base64url");
  const sig = hmacSign(`expat:${payload}`);
  return `${payload}.${sig}`;
}
function verifyExpatToken(token) {
  if (typeof token !== "string" || !token.includes(".")) return false;
  const dotIdx = token.lastIndexOf(".");
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expected = hmacSign(`expat:${payload}`);
  return safeEqual(sig, expected);
}
function getSecurityConfig() {
  return { ...state.securityConfig };
}
function getModerationPolicy() {
  return {
    blockLinks: state.securityConfig.blockLinks,
    blockPhones: state.securityConfig.blockPhones,
    strictProfanity: state.securityConfig.strictProfanity,
    antiBlackmail: state.securityConfig.antiBlackmail,
    customBannedWords: state.customBannedWords
  };
}
function updateSecurityConfig(patch) {
  const next = { ...state.securityConfig };
  const boolKeys = [
    "iraqOnlyEnabled",
    "blockVpn",
    "blockLinks",
    "blockPhones",
    "strictProfanity",
    "antiBlackmail",
    "antiFlood",
    "ventWallEnabled",
    "maintenanceMode"
  ];
  for (const key of boolKeys) {
    if (typeof patch[key] === "boolean") {
      next[key] = patch[key];
    }
  }
  if (typeof patch.maxStrikesBeforeBan === "number" && Number.isFinite(patch.maxStrikesBeforeBan)) {
    next.maxStrikesBeforeBan = Math.min(10, Math.max(2, Math.round(patch.maxStrikesBeforeBan)));
  }
  if (typeof patch.minChatSecondsBeforeSkip === "number" && Number.isFinite(patch.minChatSecondsBeforeSkip)) {
    next.minChatSecondsBeforeSkip = Math.min(90, Math.max(0, Math.round(patch.minChatSecondsBeforeSkip)));
  }
  if (typeof patch.fastSkipLimit === "number" && Number.isFinite(patch.fastSkipLimit)) {
    next.fastSkipLimit = Math.min(10, Math.max(1, Math.round(patch.fastSkipLimit)));
  }
  if (typeof patch.fastSkipCooldownSec === "number" && Number.isFinite(patch.fastSkipCooldownSec)) {
    next.fastSkipCooldownSec = Math.min(300, Math.max(10, Math.round(patch.fastSkipCooldownSec)));
  }
  if (typeof patch.secretNameBanMinutes === "number" && Number.isFinite(patch.secretNameBanMinutes)) {
    next.secretNameBanMinutes = Math.min(180, Math.max(1, Math.round(patch.secretNameBanMinutes)));
  }
  if (typeof patch.maintenanceMessage === "string") {
    next.maintenanceMessage = patch.maintenanceMessage.replace(/[\r\n]+/g, " ").trim().slice(0, 240);
  }
  if (typeof patch.maintenanceEta === "string") {
    next.maintenanceEta = patch.maintenanceEta.replace(/[\r\n]+/g, " ").trim().slice(0, 60);
  }
  state.securityConfig = next;
  logSecurityEvent({
    type: "CONFIG_UPDATED",
    severity: "info",
    summary: "\u062A\u0645 \u062A\u062D\u062F\u064A\u062B \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u062F\u0631\u0639 \u0627\u0644\u062D\u0645\u0627\u064A\u0629 \u0627\u0644\u0645\u062A\u0637\u0648\u0631"
  });
  persistStore();
  return { ...state.securityConfig };
}
function logSecurityEvent(params) {
  const ev = {
    id: `sec_${Date.now()}_${crypto2.randomBytes(3).toString("hex")}`,
    type: params.type,
    severity: params.severity,
    summary: params.summary.slice(0, 220),
    actorShortCode: params.actorShortCode,
    ipMasked: params.ipMasked,
    timestamp: Date.now()
  };
  state.securityEvents.unshift(ev);
  if (state.securityEvents.length > 250) {
    state.securityEvents = state.securityEvents.slice(0, 250);
  }
  persistStore();
  return ev;
}
function isIpHashBlocked(ipHash) {
  return state.blockedIpHashes.some((e) => e.ipHash === ipHash);
}
function addBlockedIpHash(ipHash, ipMasked, reason) {
  const existing = state.blockedIpHashes.find((e) => e.ipHash === ipHash);
  if (existing) return existing;
  const entry = {
    ipHash,
    ipMasked,
    reason: reason.trim().slice(0, 140) || "\u062D\u0638\u0631 \u0625\u062F\u0627\u0631\u064A \u0644\u0644\u0634\u0628\u0643\u0629",
    blockedAt: Date.now()
  };
  state.blockedIpHashes.unshift(entry);
  if (state.blockedIpHashes.length > 200) {
    state.blockedIpHashes = state.blockedIpHashes.slice(0, 200);
  }
  logSecurityEvent({
    type: "IP_BLOCKED",
    severity: "high",
    summary: `\u062A\u0645 \u062D\u0638\u0631 \u0639\u0646\u0648\u0627\u0646 \u0634\u0628\u0643\u0629 (${ipMasked})`,
    ipMasked
  });
  persistStore();
  return entry;
}
function removeBlockedIpHash(ipHash) {
  const before = state.blockedIpHashes.length;
  state.blockedIpHashes = state.blockedIpHashes.filter((e) => e.ipHash !== ipHash);
  if (state.blockedIpHashes.length !== before) {
    persistStore();
    return true;
  }
  return false;
}
function addCustomBannedWord(raw) {
  const clean = raw.trim().slice(0, 60);
  if (clean.length >= 2 && !state.customBannedWords.includes(clean)) {
    state.customBannedWords.unshift(clean);
    if (state.customBannedWords.length > 100) {
      state.customBannedWords = state.customBannedWords.slice(0, 100);
    }
    persistStore();
  }
  return [...state.customBannedWords];
}
function removeCustomBannedWord(word) {
  const before = state.customBannedWords.length;
  state.customBannedWords = state.customBannedWords.filter((w) => w !== word);
  if (state.customBannedWords.length !== before) {
    persistStore();
  }
  return [...state.customBannedWords];
}
function getSecurityOverview(stats) {
  const now = Date.now();
  const last24hEvents = state.securityEvents.filter((e) => now - e.timestamp < 24 * 60 * 60 * 1e3);
  const threatsBlocked24h = last24hEvents.filter(
    (e) => e.type === "MODERATION_BLOCK" || e.type === "FLOOD_BLOCK" || e.type === "AUTO_BAN" || e.type === "ADMIN_LOCKOUT" || e.type === "VPN_BLOCKED" || e.type === "IP_BLOCKED"
  ).length;
  return {
    config: { ...state.securityConfig },
    events: state.securityEvents.slice(0, 100),
    blockedIps: state.blockedIpHashes,
    customBannedWords: state.customBannedWords,
    stats: {
      onlineCount: stats.onlineCount,
      activeRooms: stats.activeRooms,
      totalUsers: Object.keys(state.users).length,
      bannedUsers: Object.values(state.users).filter((u) => u.banned).length,
      pendingReports: state.reports.filter((r) => r.status === "pending").length,
      threatsBlocked24h,
      ventsCount: state.vents.length
    }
  };
}
function listPublicVents(viewerUserId) {
  return state.vents.slice(0, 40).map((v) => {
    const author = state.users[v.authorUserId];
    return {
      id: v.id,
      authorShortCode: v.authorShortCode,
      authorBadge: author?.badge || null,
      authorStaffRole: author?.staffRole || null,
      mood: v.mood,
      text: v.text,
      hearts: v.hearts,
      heartedByMe: Boolean(viewerUserId && v.heartedBy.includes(viewerUserId)),
      createdAt: v.createdAt
    };
  });
}
function createVentPost(params) {
  const post = {
    id: `v_${Date.now()}_${crypto2.randomBytes(3).toString("hex")}`,
    authorUserId: params.authorUserId,
    authorShortCode: params.authorShortCode,
    mood: params.mood.slice(0, 32) || "\u0641\u0636\u0641\u0636\u0629 \u0645\u0641\u062A\u0648\u062D\u0629",
    text: params.text.trim().slice(0, 260),
    hearts: 0,
    heartedBy: [],
    createdAt: Date.now()
  };
  state.vents.unshift(post);
  if (state.vents.length > 80) {
    state.vents = state.vents.slice(0, 80);
  }
  persistStore();
  return post;
}
function toggleHeartVent(ventId, userId) {
  const post = state.vents.find((v) => v.id === ventId);
  if (!post) return null;
  const idx = post.heartedBy.indexOf(userId);
  if (idx === -1) {
    post.heartedBy.push(userId);
    post.hearts = post.heartedBy.length;
  } else {
    post.heartedBy.splice(idx, 1);
    post.hearts = post.heartedBy.length;
  }
  persistStore();
  return {
    id: post.id,
    authorShortCode: post.authorShortCode,
    mood: post.mood,
    text: post.text,
    hearts: post.hearts,
    heartedByMe: post.heartedBy.includes(userId),
    createdAt: post.createdAt
  };
}
function deleteVentPost(ventId) {
  const before = state.vents.length;
  state.vents = state.vents.filter((v) => v.id !== ventId);
  if (state.vents.length !== before) {
    logSecurityEvent({
      type: "VENT_DELETED",
      severity: "info",
      summary: "\u062A\u0645 \u062D\u0630\u0641 \u0645\u0646\u0634\u0648\u0631 \u0645\u0646 \u062D\u0627\u0626\u0637 \u0627\u0644\u0641\u0636\u0641\u0636\u0629 \u0628\u0648\u0627\u0633\u0637\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629"
    });
    persistStore();
    return true;
  }
  return false;
}
function getAdminStatus() {
  const usesEnvOverride = Boolean(process.env.ADMIN_PASSCODE?.trim());
  const configured = usesEnvOverride || Boolean(state.adminPasswordHash);
  return { configured, usesEnvOverride };
}
function hashPassword(password) {
  const salt = crypto2.randomBytes(16).toString("hex");
  const derived = crypto2.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPasswordHash(password, stored) {
  if (!password || password.length > 128) return false;
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, hash] = parts;
  if (!salt || !hash || !/^[0-9a-f]{32}$/i.test(salt) || !/^[0-9a-f]{128}$/i.test(hash)) {
    return false;
  }
  try {
    const derived = crypto2.scryptSync(password, salt, 64).toString("hex");
    return safeEqual(derived, hash);
  } catch {
    return false;
  }
}
function setupAdminPassword(password) {
  if (getAdminStatus().configured) return false;
  state.adminPasswordHash = hashPassword(password);
  state.ownerTokenVersion = (state.ownerTokenVersion || 1) + 1;
  persistStore();
  return true;
}
function changeAdminPassword(currentPassword, newPassword) {
  const status = getAdminStatus();
  if (status.usesEnvOverride) {
    return {
      ok: false,
      message: "\u0631\u0645\u0632 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0645\u0636\u0628\u0648\u0637 \u0639\u0628\u0631 \u0645\u062A\u063A\u064A\u0631\u0627\u062A \u0627\u0644\u0628\u064A\u0626\u0629 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645 \u0648\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0639\u062F\u064A\u0644\u0647 \u0645\u0646 \u0627\u0644\u0648\u0627\u062C\u0647\u0629."
    };
  }
  if (!verifyAdminPassword(currentPassword)) {
    return { ok: false, message: "\u0631\u0645\u0632 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0627\u0644\u062D\u0627\u0644\u064A \u063A\u064A\u0631 \u0635\u062D\u064A\u062D." };
  }
  if (newPassword.trim().length < 8 || newPassword.trim().length > 128) {
    return { ok: false, message: "\u064A\u062C\u0628 \u0623\u0646 \u064A\u062A\u0643\u0648\u0646 \u0627\u0644\u0631\u0645\u0632 \u0627\u0644\u062C\u062F\u064A\u062F \u0645\u0646 8 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644." };
  }
  state.adminPasswordHash = hashPassword(newPassword.trim());
  state.ownerTokenVersion = (state.ownerTokenVersion || 1) + 1;
  logSecurityEvent({
    type: "CONFIG_UPDATED",
    severity: "info",
    summary: "\u062A\u0645 \u062A\u063A\u064A\u064A\u0631 \u0631\u0645\u0632 \u062F\u062E\u0648\u0644 \u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639 \u0628\u0646\u062C\u0627\u062D \u0648\u0625\u0628\u0637\u0627\u0644 \u0627\u0644\u062C\u0644\u0633\u0627\u062A \u0627\u0644\u0642\u062F\u064A\u0645\u0629"
  });
  persistStore();
  return { ok: true };
}
function verifyAdminPassword(password) {
  if (!password || password.length > 128) return false;
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return safeEqual(password, envPass);
  }
  if (!state.adminPasswordHash) return false;
  return verifyPasswordHash(password, state.adminPasswordHash);
}
function verifyStaffLogin(password) {
  if (!password || password.length > 128) return null;
  if (verifyAdminPassword(password)) {
    const owner = state.ownerUserId ? state.users[state.ownerUserId] : null;
    return {
      staffRole: "owner",
      userId: owner?.userId || null,
      shortCode: owner?.shortCode || null,
      label: "\u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639",
      permissions: { ...OWNER_PERMISSIONS }
    };
  }
  for (const admin of state.delegatedAdmins) {
    if (verifyPasswordHash(password, admin.passwordHash)) {
      return {
        staffRole: "admin",
        userId: admin.userId,
        shortCode: admin.shortCode,
        label: admin.label,
        permissions: normalizeAdminPermissions(admin.permissions)
      };
    }
  }
  return null;
}
function signAdminToken(meta) {
  const exp = Date.now() + 8 * 60 * 60 * 1e3;
  const isAdmin = meta?.staffRole === "admin";
  const adminEntry = isAdmin && meta?.userId ? state.delegatedAdmins.find((a) => a.userId === meta.userId) : null;
  const tv = isAdmin ? adminEntry?.tokenVersion || 1 : state.ownerTokenVersion || 1;
  const payloadObj = {
    role: "admin",
    staffRole: isAdmin ? "admin" : "owner",
    userId: meta?.userId ?? null,
    shortCode: meta?.shortCode ?? null,
    label: meta?.label || (isAdmin ? "\u0645\u0634\u0631\u0641" : "\u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639"),
    permissions: isAdmin ? normalizeAdminPermissions(meta?.permissions) : { ...OWNER_PERMISSIONS },
    tv,
    exp
  };
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const sig = hmacSign(`admin:${payload}`);
  return `${payload}.${sig}`;
}
function parseAdminToken(authHeader) {
  if (typeof authHeader !== "string") return null;
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : authHeader.trim();
  if (!token.includes(".")) return null;
  const dotIdx = token.lastIndexOf(".");
  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expected = hmacSign(`admin:${payload}`);
  if (!safeEqual(sig, expected)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (parsed.role !== "admin" || typeof parsed.exp !== "number" || parsed.exp <= Date.now()) {
      return null;
    }
    const staffRole = parsed.staffRole === "admin" ? "admin" : "owner";
    if (staffRole === "admin") {
      const liveEntry = parsed.userId ? state.delegatedAdmins.find((a) => a.userId === parsed.userId) : null;
      if (!liveEntry) return null;
      const expectedTv = liveEntry.tokenVersion || 1;
      if (parsed.tv !== expectedTv) return null;
      return {
        role: "admin",
        staffRole: "admin",
        userId: liveEntry.userId,
        shortCode: liveEntry.shortCode,
        label: liveEntry.label,
        permissions: normalizeAdminPermissions(liveEntry.permissions),
        tv: expectedTv,
        exp: parsed.exp
      };
    }
    const expectedOwnerTv = state.ownerTokenVersion || 1;
    if (parsed.tv !== expectedOwnerTv) return null;
    const owner = state.ownerUserId ? state.users[state.ownerUserId] : null;
    return {
      role: "admin",
      staffRole: "owner",
      userId: owner?.userId ?? (typeof parsed.userId === "string" ? parsed.userId : null),
      shortCode: owner?.shortCode ?? (typeof parsed.shortCode === "string" ? parsed.shortCode : null),
      label: typeof parsed.label === "string" ? parsed.label : "\u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639",
      permissions: { ...OWNER_PERMISSIONS },
      tv: expectedOwnerTv,
      exp: parsed.exp
    };
  } catch {
    return null;
  }
}
function randomSegment(len) {
  let out = "";
  for (let i = 0; i < len; i++) {
    out += INVITE_CHARS[crypto2.randomInt(0, INVITE_CHARS.length)];
  }
  return out;
}
function generateInvite(note) {
  let code = "";
  const allCodes = /* @__PURE__ */ new Set([
    ...state.invites.active.map((c) => c.code),
    ...state.invites.used.map((c) => c.code)
  ]);
  do {
    code = `FD-${randomSegment(4)}-${randomSegment(4)}`;
  } while (allCodes.has(code));
  const invite = {
    code,
    note: note.trim().slice(0, 60),
    createdAt: Date.now()
  };
  state.invites.active.unshift(invite);
  persistStore();
  return invite;
}
function generateBatchInvites(count, note, prefixRaw = "") {
  const safeCount = Math.min(20, Math.max(1, Math.round(count)));
  const cleanPrefix = normalizeCustomInviteCode(prefixRaw).replace(/[^A-Z0-9]/g, "").slice(0, 6) || "FD";
  const allCodes = /* @__PURE__ */ new Set([
    ...state.invites.active.map((c) => c.code.toUpperCase()),
    ...state.invites.used.map((c) => c.code.toUpperCase())
  ]);
  const created = [];
  const cleanNote = note.trim().slice(0, 60);
  const now = Date.now();
  for (let i = 0; i < safeCount; i++) {
    let code = "";
    do {
      code = `${cleanPrefix}-${randomSegment(4)}-${randomSegment(4)}`;
    } while (allCodes.has(code));
    allCodes.add(code);
    const invite = {
      code,
      note: cleanNote,
      createdAt: now
    };
    created.push(invite);
    state.invites.active.unshift(invite);
  }
  persistStore();
  return created;
}
function normalizeCustomInviteCode(raw) {
  return raw.normalize("NFKC").replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\u061C\uFEFF]/g, "").replace(/[\u2010-\u2015\u2212]/g, "-").trim().replace(/\s+/g, "").toUpperCase();
}
function createCustomInvite(rawCode, note) {
  const code = normalizeCustomInviteCode(rawCode);
  if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
    return {
      ok: false,
      message: "\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0645\u062E\u0635\u0635 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0645\u0646 3 \u0625\u0644\u0649 24 \u062D\u0631\u0641\u0627\u064B \u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0627\u064B \u0623\u0648 \u0631\u0642\u0645\u0627\u064B (\u0623\u0648 - \u0648 _)."
    };
  }
  const allCodes = /* @__PURE__ */ new Set([
    ...state.invites.active.map((c) => c.code.toUpperCase()),
    ...state.invites.used.map((c) => c.code.toUpperCase())
  ]);
  if (allCodes.has(code)) {
    return { ok: false, message: "\u0647\u0630\u0627 \u0627\u0644\u0643\u0648\u062F \u0645\u0648\u062C\u0648\u062F \u0623\u0648 \u0645\u0633\u062A\u062E\u062F\u0645 \u0645\u0633\u0628\u0642\u0627\u064B." };
  }
  const invite = {
    code,
    note: note.trim().slice(0, 60),
    createdAt: Date.now()
  };
  state.invites.active.unshift(invite);
  logSecurityEvent({
    type: "CONFIG_UPDATED",
    severity: "info",
    summary: `\u062A\u0645 \u0625\u0646\u0634\u0627\u0621 \u0643\u0648\u062F \u062F\u0639\u0648\u0629 \u0645\u062E\u0635\u0635 (${code})`
  });
  persistStore();
  return { ok: true, invite };
}
function updateInviteCode(oldCodeRaw, newCodeRaw, newNote) {
  const oldCode = normalizeCustomInviteCode(oldCodeRaw);
  const newCode = normalizeCustomInviteCode(newCodeRaw);
  if (!/^[A-Z0-9_-]{3,24}$/.test(newCode)) {
    return {
      ok: false,
      message: "\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u062C\u062F\u064A\u062F \u064A\u062C\u0628 \u0623\u0646 \u064A\u0643\u0648\u0646 \u0645\u0646 3 \u0625\u0644\u0649 24 \u062D\u0631\u0641\u0627\u064B \u0625\u0646\u062C\u0644\u064A\u0632\u064A\u0627\u064B \u0623\u0648 \u0631\u0642\u0645\u0627\u064B (\u0623\u0648 - \u0648 _)."
    };
  }
  const idx = state.invites.active.findIndex((i) => i.code.toUpperCase() === oldCode);
  if (idx === -1) {
    return { ok: false, message: "\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0645\u0637\u0644\u0648\u0628 \u062A\u0639\u062F\u064A\u0644\u0647 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." };
  }
  if (oldCode !== newCode) {
    const clash = state.invites.active.some((i, j) => j !== idx && i.code.toUpperCase() === newCode) || state.invites.used.some((i) => i.code.toUpperCase() === newCode);
    if (clash) {
      return { ok: false, message: "\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u062C\u062F\u064A\u062F \u0645\u0633\u062A\u062E\u062F\u0645 \u0623\u0648 \u0645\u0648\u062C\u0648\u062F \u0645\u0633\u0628\u0642\u0627\u064B." };
    }
  }
  const target = state.invites.active[idx];
  target.code = newCode;
  if (typeof newNote === "string") {
    target.note = newNote.trim().slice(0, 60);
  }
  logSecurityEvent({
    type: "CONFIG_UPDATED",
    severity: "info",
    summary: `\u062A\u0645 \u062A\u0639\u062F\u064A\u0644 \u0643\u0648\u062F \u062F\u0639\u0648\u0629 \u0645\u063A\u062A\u0631\u0628 \u0645\u0646 (${oldCode}) \u0625\u0644\u0649 (${newCode})`
  });
  persistStore();
  return { ok: true, invite: target };
}
function listInvites() {
  return {
    active: state.invites.active,
    used: state.invites.used
  };
}
function deleteInvite(code) {
  const before = state.invites.active.length;
  state.invites.active = state.invites.active.filter((i) => i.code !== code);
  if (state.invites.active.length !== before) {
    persistStore();
    return true;
  }
  return false;
}
function redeemInvite(rawCode, ipMasked) {
  const normalized = rawCode.normalize("NFKC").replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\u061C\uFEFF]/g, "").replace(/[\u2010-\u2015\u2212]/g, "-").trim().replace(/\s+/g, "").toUpperCase();
  const idx = state.invites.active.findIndex((i) => i.code === normalized);
  if (idx === -1) return null;
  const [invite] = state.invites.active.splice(idx, 1);
  state.invites.used.unshift({
    code: invite.code,
    note: invite.note,
    createdAt: invite.createdAt,
    usedAt: Date.now(),
    usedIpMasked: ipMasked
  });
  logSecurityEvent({
    type: "INVITE_REDEEMED",
    severity: "info",
    summary: `\u062A\u0645 \u062A\u0641\u0639\u064A\u0644 \u0643\u0648\u062F \u0645\u063A\u062A\u0631\u0628 (${invite.code})`,
    ipMasked
  });
  persistStore();
  return signExpatToken(invite.code);
}
function recordModerationStrike(userId) {
  const user = getOrCreateUser(userId);
  const maxStrikes = state.securityConfig.maxStrikesBeforeBan || 5;
  const penalty = Math.max(15, Math.ceil(100 / maxStrikes));
  user.profanityStrikes += 1;
  user.reputation = Math.max(0, user.reputation - penalty);
  if (!user.banned && (user.profanityStrikes >= maxStrikes || user.reputation <= 0)) {
    user.banned = true;
    user.banReason = "\u062A\u062C\u0627\u0648\u0632 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0645\u0646 \u0627\u0644\u0645\u062E\u0627\u0644\u0641\u0627\u062A \u0648\u0641\u0642 \u062F\u0631\u0639 \u0627\u0644\u062D\u0645\u0627\u064A\u0629";
    user.bannedAt = Date.now();
    logSecurityEvent({
      type: "AUTO_BAN",
      severity: "high",
      summary: `\u062D\u0638\u0631 \u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0644\u0645\u0633\u062A\u062E\u062F\u0645 #${user.shortCode} \u0644\u062A\u0643\u0631\u0627\u0631 \u0627\u0644\u0645\u062E\u0627\u0644\u0641\u0627\u062A`,
      actorShortCode: user.shortCode
    });
  }
  persistStore();
  return { banned: user.banned, banReason: user.banReason };
}
function recordUserReport(targetUserId) {
  const user = getOrCreateUser(targetUserId);
  user.reportsCount += 1;
  user.reputation = Math.max(0, user.reputation - 35);
  if (!user.banned && (user.reportsCount >= 3 || user.reputation <= 0)) {
    user.banned = true;
    user.banReason = "\u062A\u0639\u062F\u062F \u0627\u0644\u0628\u0644\u0627\u063A\u0627\u062A \u0645\u0646 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646 \u0627\u0644\u0622\u062E\u0631\u064A\u0646";
    user.bannedAt = Date.now();
    logSecurityEvent({
      type: "AUTO_BAN",
      severity: "high",
      summary: `\u062D\u0638\u0631 \u062A\u0644\u0642\u0627\u0626\u064A \u0644\u0644\u0645\u0633\u062A\u062E\u062F\u0645 #${user.shortCode} \u0628\u0639\u062F \u062A\u0639\u062F\u062F \u0627\u0644\u0628\u0644\u0627\u063A\u0627\u062A`,
      actorShortCode: user.shortCode
    });
  }
  persistStore();
  return { banned: user.banned, banReason: user.banReason };
}
function listBannedUsers() {
  return Object.values(state.users).filter((u) => u.banned).sort((a, b) => (b.bannedAt || 0) - (a.bannedAt || 0)).map((u) => ({
    userId: u.userId,
    shortCode: u.shortCode,
    banReason: u.banReason || "\u0645\u062E\u0627\u0644\u0641\u0629 \u0642\u0648\u0627\u0639\u062F \u0627\u0644\u0645\u062C\u062A\u0645\u0639",
    bannedAt: u.bannedAt || Date.now(),
    reportsCount: u.reportsCount,
    profanityStrikes: u.profanityStrikes
  }));
}
function listTempBannedUsers() {
  const now = Date.now();
  return Object.values(state.users).filter((u) => typeof u.tempBanUntil === "number" && u.tempBanUntil > now).sort((a, b) => (a.tempBanUntil || 0) - (b.tempBanUntil || 0)).map((u) => ({
    userId: u.userId,
    shortCode: u.shortCode,
    tempBanUntil: u.tempBanUntil,
    tempBanReason: u.tempBanReason || "\u062D\u0638\u0631 \u0645\u0624\u0642\u062A",
    remainingSec: Math.max(1, Math.ceil((u.tempBanUntil - now) / 1e3))
  }));
}
function unbanUser(userId) {
  const user = state.users[userId];
  if (!user || !user.banned) return false;
  user.banned = false;
  user.banReason = null;
  user.bannedAt = null;
  user.reportsCount = 0;
  user.profanityStrikes = 0;
  user.reputation = 100;
  persistStore();
  return true;
}
function unbanAllUsers() {
  let count = 0;
  for (const user of Object.values(state.users)) {
    if (user.banned) count++;
    user.banned = false;
    user.banReason = null;
    user.bannedAt = null;
    user.reportsCount = 0;
    user.profanityStrikes = 0;
    user.reputation = 100;
  }
  persistStore();
  return count;
}
function banUserByAdmin(userId, reason) {
  const user = state.users[userId];
  if (!user) return null;
  user.banned = true;
  user.banReason = reason?.trim() || "\u062D\u0638\u0631 \u0625\u062F\u0627\u0631\u064A \u0628\u0639\u062F \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0633\u0644\u0648\u0643";
  user.bannedAt = Date.now();
  logSecurityEvent({
    type: "AUTO_BAN",
    severity: "high",
    summary: `\u062D\u0638\u0631 \u0625\u062F\u0627\u0631\u064A \u0644\u0644\u0645\u0633\u062A\u062E\u062F\u0645 #${user.shortCode}`,
    actorShortCode: user.shortCode
  });
  persistStore();
  return user;
}
function listAllUsers(isOnlineFn) {
  return Object.values(state.users).map((u) => ({
    userId: u.userId,
    shortCode: u.shortCode || deriveShortCode(u.userId),
    gender: u.gender,
    role: u.role || "chat",
    staffRole: u.staffRole || null,
    badge: u.badge || null,
    bio: u.bio || "",
    displayName: u.displayName || "",
    secretMode: Boolean(u.secretMode),
    gratitudeCount: u.gratitudeCount || 0,
    reputation: u.reputation,
    reportsCount: u.reportsCount,
    profanityStrikes: u.profanityStrikes,
    banned: u.banned,
    banReason: u.banReason,
    bannedAt: u.bannedAt,
    tempBanUntil: u.tempBanUntil && u.tempBanUntil > Date.now() ? u.tempBanUntil : null,
    tempBanReason: u.tempBanUntil && u.tempBanUntil > Date.now() ? u.tempBanReason || null : null,
    friendsCount: u.friendIds.length,
    createdAt: u.createdAt || u.lastSeen,
    lastSeen: u.lastSeen,
    online: isOnlineFn(u.userId)
  })).sort((a, b) => {
    if (a.staffRole === "owner" && b.staffRole !== "owner") return -1;
    if (b.staffRole === "owner" && a.staffRole !== "owner") return 1;
    if (a.online !== b.online) return a.online ? -1 : 1;
    return b.lastSeen - a.lastSeen;
  });
}
function createReportRecord(params) {
  const rec = {
    id: `rep_${Date.now()}_${crypto2.randomBytes(3).toString("hex")}`,
    reporterUserId: params.reporterUserId,
    reporterShortCode: params.reporterShortCode,
    reportedUserId: params.reportedUserId,
    reportedShortCode: params.reportedShortCode,
    reportedGender: params.reportedGender,
    reason: params.reason.trim().slice(0, 120) || "\u0645\u062E\u0627\u0644\u0641\u0629 \u0642\u0648\u0627\u0639\u062F \u0627\u0644\u0645\u062C\u062A\u0645\u0639",
    details: params.details.trim().slice(0, 400),
    transcript: params.transcript.slice(-30),
    status: "pending",
    createdAt: Date.now(),
    reviewedAt: null,
    adminNote: null
  };
  state.reports.unshift(rec);
  if (state.reports.length > 500) {
    state.reports = state.reports.slice(0, 500);
  }
  logSecurityEvent({
    type: "REPORT_CREATED",
    severity: "warn",
    summary: `\u0628\u0644\u0627\u063A \u062C\u062F\u064A\u062F \u0636\u062F #${params.reportedShortCode} (${rec.reason})`,
    actorShortCode: params.reporterShortCode
  });
  persistStore();
  return rec;
}
function listReports() {
  const pendingCount = state.reports.filter((r) => r.status === "pending").length;
  return {
    reports: state.reports,
    pendingCount
  };
}
function reviewReport(reportId, action, adminNote) {
  const report = state.reports.find((r) => r.id === reportId);
  if (!report) return null;
  const target = getOrCreateUser(report.reportedUserId);
  const cleanNote = adminNote?.trim().slice(0, 300) || null;
  report.reviewedAt = Date.now();
  report.adminNote = cleanNote;
  let userBanned = target.banned;
  let banReason = target.banReason;
  if (action === "ban") {
    report.status = "reviewed_banned";
    target.banned = true;
    target.banReason = cleanNote || `\u0645\u0631\u0627\u062C\u0639\u0629 \u0628\u0644\u0627\u063A: ${report.reason}`;
    target.bannedAt = Date.now();
    userBanned = true;
    banReason = target.banReason;
  } else if (action === "warn") {
    report.status = "reviewed_warned";
    target.profanityStrikes += 1;
    target.reputation = Math.max(0, target.reputation - 25);
    const maxStrikes = state.securityConfig.maxStrikesBeforeBan || 5;
    if (!target.banned && (target.profanityStrikes >= maxStrikes || target.reputation <= 0)) {
      target.banned = true;
      target.banReason = cleanNote || `\u062A\u0631\u0627\u0643\u0645 \u0627\u0644\u0625\u0646\u0630\u0627\u0631\u0627\u062A \u0648\u0627\u0644\u0628\u0644\u0627\u063A\u0627\u062A: ${report.reason}`;
      target.bannedAt = Date.now();
      userBanned = true;
      banReason = target.banReason;
    }
  } else {
    report.status = "dismissed";
    if (target.reportsCount > 0) {
      target.reportsCount = Math.max(0, target.reportsCount - 1);
      target.reputation = Math.min(100, target.reputation + 35);
    }
  }
  logSecurityEvent({
    type: "REPORT_REVIEWED",
    severity: "info",
    summary: `\u0645\u0631\u0627\u062C\u0639\u0629 \u0628\u0644\u0627\u063A #${report.reportedShortCode} \u2014 \u0625\u062C\u0631\u0627\u0621: ${action === "ban" ? "\u062D\u0638\u0631" : action === "warn" ? "\u0625\u0646\u0630\u0627\u0631" : "\u0631\u0641\u0636"}`,
    actorShortCode: report.reportedShortCode
  });
  persistStore();
  return {
    report,
    userBanned,
    targetUserId: target.userId,
    banReason
  };
}
function addPendingFriendRequest(targetUserId, fromUserId, fromGender) {
  const target = getOrCreateUser(targetUserId);
  if (target.friendIds.includes(fromUserId)) return;
  if (!target.pendingRequests.some((r) => r.fromUserId === fromUserId)) {
    target.pendingRequests.unshift({
      fromUserId,
      gender: fromGender,
      createdAt: Date.now()
    });
    persistStore();
  }
}
function respondFriendRequest(userId, fromUserId, accept) {
  const user = getOrCreateUser(userId);
  const fromUser = getOrCreateUser(fromUserId);
  user.pendingRequests = user.pendingRequests.filter((r) => r.fromUserId !== fromUserId);
  fromUser.pendingRequests = fromUser.pendingRequests.filter((r) => r.fromUserId !== userId);
  const now = Date.now();
  if (accept) {
    if (!user.friendIds.includes(fromUserId)) {
      user.friendIds.unshift(fromUserId);
      user.friendAddedAt[fromUserId] = now;
    }
    if (!fromUser.friendIds.includes(userId)) {
      fromUser.friendIds.unshift(userId);
      fromUser.friendAddedAt[userId] = now;
    }
  }
  persistStore();
  return {
    accepted: accept,
    addedAt: user.friendAddedAt[fromUserId] || now,
    userGender: user.gender,
    friendGender: fromUser.gender
  };
}
function isBlockedBetween(a, b) {
  const ua = state.users[a];
  const ub = state.users[b];
  if (ua?.blockedUserIds?.includes(b)) return true;
  if (ub?.blockedUserIds?.includes(a)) return true;
  return false;
}
function removeFriend(userId, friendUserId) {
  const user = state.users[userId];
  const other = state.users[friendUserId];
  if (!user) return false;
  const before = user.friendIds.length;
  user.friendIds = user.friendIds.filter((id) => id !== friendUserId);
  if (user.pinnedFriendIds) user.pinnedFriendIds = user.pinnedFriendIds.filter((id) => id !== friendUserId);
  delete user.friendAddedAt[friendUserId];
  if (other) {
    other.friendIds = other.friendIds.filter((id) => id !== userId);
    if (other.pinnedFriendIds) other.pinnedFriendIds = other.pinnedFriendIds.filter((id) => id !== userId);
    delete other.friendAddedAt[userId];
  }
  persistStore();
  return user.friendIds.length !== before;
}
function blockUserForUser(userId, targetUserId) {
  const user = getOrCreateUser(userId);
  if (!targetUserId || userId === targetUserId) return false;
  if (!user.blockedUserIds) user.blockedUserIds = [];
  if (!user.blockedUserIds.includes(targetUserId)) {
    user.blockedUserIds.unshift(targetUserId);
    if (user.blockedUserIds.length > 200) user.blockedUserIds = user.blockedUserIds.slice(0, 200);
  }
  user.pendingRequests = user.pendingRequests.filter((r) => r.fromUserId !== targetUserId);
  const target = state.users[targetUserId];
  if (target) {
    target.pendingRequests = target.pendingRequests.filter((r) => r.fromUserId !== userId);
  }
  removeFriend(userId, targetUserId);
  persistStore();
  return true;
}
function unblockUserForUser(userId, targetUserId) {
  const user = state.users[userId];
  if (!user?.blockedUserIds) return false;
  const before = user.blockedUserIds.length;
  user.blockedUserIds = user.blockedUserIds.filter((id) => id !== targetUserId);
  persistStore();
  return user.blockedUserIds.length !== before;
}
function togglePinFriend(userId, friendUserId) {
  const user = getOrCreateUser(userId);
  if (!user.friendIds.includes(friendUserId)) return false;
  if (!user.pinnedFriendIds) user.pinnedFriendIds = [];
  let pinned = false;
  if (user.pinnedFriendIds.includes(friendUserId)) {
    user.pinnedFriendIds = user.pinnedFriendIds.filter((id) => id !== friendUserId);
  } else {
    user.pinnedFriendIds.unshift(friendUserId);
    pinned = true;
  }
  persistStore();
  return pinned;
}
function getFriendsSnapshot(userId, isOnlineFn) {
  const user = getOrCreateUser(userId);
  const pinnedSet = new Set(user.pinnedFriendIds || []);
  const friends = user.friendIds.map((fid) => {
    const f = state.users[fid];
    const history = state.dms[dmKey(userId, fid)];
    const last = history && history.length > 0 ? history[history.length - 1] : null;
    const isSecret = Boolean(f?.secretMode);
    return {
      userId: fid,
      shortCode: f?.shortCode || deriveShortCode(fid),
      gender: f?.gender ?? null,
      online: isOnlineFn(fid),
      addedAt: user.friendAddedAt[fid] || Date.now(),
      badge: f?.badge || null,
      staffRole: f?.staffRole || null,
      bio: f?.bio || "",
      displayName: isSecret ? "" : f?.displayName || "",
      secretMode: isSecret,
      pinned: pinnedSet.has(fid),
      trustScore: f?.reputation ?? 100,
      gratitudeCount: f?.gratitudeCount || 0,
      lastMessage: last ? last.text.slice(0, 60) : "",
      lastMessageAt: last ? last.timestamp : null
    };
  }).sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (a.online !== b.online) return a.online ? -1 : 1;
    return (b.lastMessageAt || b.addedAt) - (a.lastMessageAt || a.addedAt);
  });
  const pending = user.pendingRequests.map((r) => {
    const reqUser = state.users[r.fromUserId];
    const isSecret = Boolean(reqUser?.secretMode);
    return {
      fromUserId: r.fromUserId,
      shortCode: reqUser?.shortCode || deriveShortCode(r.fromUserId),
      gender: reqUser?.gender ?? r.gender ?? null,
      badge: reqUser?.badge || null,
      staffRole: reqUser?.staffRole || null,
      bio: reqUser?.bio || "",
      displayName: isSecret ? "" : reqUser?.displayName || "",
      secretMode: isSecret
    };
  });
  const blocked = (user.blockedUserIds || []).map((bid) => {
    const bu = state.users[bid];
    return {
      userId: bid,
      shortCode: bu?.shortCode || deriveShortCode(bid),
      gender: bu?.gender ?? null
    };
  });
  return { friends, pending, blocked };
}
function dmKey(a, b) {
  return a < b ? `${a}::${b}` : `${b}::${a}`;
}
function areFriends(a, b) {
  const user = state.users[a];
  return Boolean(user && user.friendIds.includes(b));
}
function getDmHistory(a, b) {
  if (!areFriends(a, b)) return [];
  const key = dmKey(a, b);
  return (state.dms[key] || []).slice(-100);
}
function appendDmMessage(senderId, friendId, text) {
  if (!areFriends(senderId, friendId)) return null;
  const key = dmKey(senderId, friendId);
  const msg = {
    id: `dm-${Date.now()}-${crypto2.randomBytes(3).toString("hex")}`,
    senderId,
    text: text.trim().slice(0, 1e3),
    timestamp: Date.now()
  };
  if (!state.dms[key]) state.dms[key] = [];
  state.dms[key].push(msg);
  if (state.dms[key].length > 150) {
    state.dms[key] = state.dms[key].slice(-150);
  }
  persistStore();
  return msg;
}
function getAdsConfig() {
  if (!state.adsConfig) state.adsConfig = createDefaultAdsConfig();
  return {
    masterEnabled: state.adsConfig.masterEnabled,
    rotateSeconds: state.adsConfig.rotateSeconds,
    ads: [...state.adsConfig.ads].sort(
      (a, b) => b.priority !== a.priority ? b.priority - a.priority : b.updatedAt - a.updatedAt
    )
  };
}
function getPublicAds(now = Date.now()) {
  const cfg = getAdsConfig();
  if (!cfg.masterEnabled) {
    return { masterEnabled: false, rotateSeconds: cfg.rotateSeconds, ads: [] };
  }
  const active = cfg.ads.filter((ad) => {
    if (!ad.enabled) return false;
    if (ad.startsAt && now < ad.startsAt) return false;
    if (ad.endsAt && now > ad.endsAt) return false;
    return Boolean(ad.title.trim() || ad.description.trim() || ad.imageUrl);
  }).map(({ clicks: _c, impressions: _i, ...pub }) => pub);
  return { masterEnabled: true, rotateSeconds: cfg.rotateSeconds, ads: active };
}
function updateAdsSettings(patch) {
  if (!state.adsConfig) state.adsConfig = createDefaultAdsConfig();
  if (typeof patch.masterEnabled === "boolean") {
    state.adsConfig.masterEnabled = patch.masterEnabled;
  }
  if (typeof patch.rotateSeconds === "number" && Number.isFinite(patch.rotateSeconds)) {
    state.adsConfig.rotateSeconds = Math.max(0, Math.min(120, Math.round(patch.rotateSeconds)));
  }
  logSecurityEvent({
    type: "ADS_UPDATED",
    severity: "info",
    summary: `\u062A\u062D\u062F\u064A\u062B \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u0625\u0639\u0644\u0627\u0646\u0627\u062A (\u0627\u0644\u062D\u0627\u0644\u0629: ${state.adsConfig.masterEnabled ? "\u0645\u0641\u0639\u0651\u0644\u0629" : "\u0645\u062E\u0641\u064A\u0629"})`
  });
  persistStore();
  return getAdsConfig();
}
function createAd(payload) {
  if (!state.adsConfig) state.adsConfig = createDefaultAdsConfig();
  if (state.adsConfig.ads.length >= 30) {
    return { ok: false, message: "\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0644\u0625\u0639\u0644\u0627\u0646\u0627\u062A \u0647\u0648 30 \u0625\u0639\u0644\u0627\u0646\u0627\u064B." };
  }
  const ad = normalizeAdItem({ ...payload, clicks: 0, impressions: 0 });
  if (!ad.title && !ad.description && !ad.imageUrl) {
    return { ok: false, message: "\u0623\u0636\u0641 \u0639\u0646\u0648\u0627\u0646\u0627\u064B \u0623\u0648 \u0648\u0635\u0641\u0627\u064B \u0623\u0648 \u0635\u0648\u0631\u0629 \u0644\u0644\u0625\u0639\u0644\u0627\u0646." };
  }
  state.adsConfig.ads.unshift(ad);
  logSecurityEvent({
    type: "ADS_UPDATED",
    severity: "info",
    summary: `\u0625\u0636\u0627\u0641\u0629 \u0625\u0639\u0644\u0627\u0646 \u062C\u062F\u064A\u062F: ${ad.title.slice(0, 40) || ad.id}`
  });
  persistStore();
  return { ok: true, ad };
}
function updateAd(id, payload) {
  if (!state.adsConfig) state.adsConfig = createDefaultAdsConfig();
  const idx = state.adsConfig.ads.findIndex((a) => a.id === id);
  if (idx === -1) return { ok: false, message: "\u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." };
  const updated = normalizeAdItem(
    { ...payload, clicks: state.adsConfig.ads[idx].clicks, impressions: state.adsConfig.ads[idx].impressions },
    state.adsConfig.ads[idx]
  );
  if (!updated.title && !updated.description && !updated.imageUrl) {
    return { ok: false, message: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0631\u0643 \u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u0641\u0627\u0631\u063A\u0627\u064B \u062A\u0645\u0627\u0645\u0627\u064B." };
  }
  state.adsConfig.ads[idx] = updated;
  logSecurityEvent({
    type: "ADS_UPDATED",
    severity: "info",
    summary: `\u062A\u0639\u062F\u064A\u0644 \u0625\u0639\u0644\u0627\u0646: ${updated.title.slice(0, 40) || updated.id} (${updated.enabled ? "\u0645\u0641\u0639\u0651\u0644" : "\u0645\u062E\u0641\u064A"})`
  });
  persistStore();
  return { ok: true, ad: updated };
}
function duplicateAd(id) {
  if (!state.adsConfig) state.adsConfig = createDefaultAdsConfig();
  if (state.adsConfig.ads.length >= 30) {
    return { ok: false, message: "\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0644\u0625\u0639\u0644\u0627\u0646\u0627\u062A \u0647\u0648 30 \u0625\u0639\u0644\u0627\u0646\u0627\u064B." };
  }
  const source = state.adsConfig.ads.find((a) => a.id === id);
  if (!source) return { ok: false, message: "\u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." };
  const now = Date.now();
  const copy = {
    ...source,
    id: `ad-${now}-${crypto2.randomBytes(3).toString("hex")}`,
    enabled: false,
    title: source.title ? `${source.title.slice(0, 108)} (\u0646\u0633\u062E\u0629)` : "",
    clicks: 0,
    impressions: 0,
    createdAt: now,
    updatedAt: now
  };
  state.adsConfig.ads.unshift(copy);
  persistStore();
  return { ok: true, ad: copy };
}
function deleteAd(id) {
  if (!state.adsConfig) return false;
  const before = state.adsConfig.ads.length;
  state.adsConfig.ads = state.adsConfig.ads.filter((a) => a.id !== id);
  if (state.adsConfig.ads.length !== before) {
    logSecurityEvent({
      type: "ADS_UPDATED",
      severity: "info",
      summary: `\u062D\u0630\u0641 \u0645\u0633\u0627\u062D\u0629 \u0625\u0639\u0644\u0627\u0646\u064A\u0629 (${id})`
    });
    persistStore();
    return true;
  }
  return false;
}
function resetAdStats(id) {
  if (!state.adsConfig) return null;
  const ad = state.adsConfig.ads.find((a) => a.id === id);
  if (!ad) return null;
  ad.clicks = 0;
  ad.impressions = 0;
  persistStore();
  return ad;
}
function recordAdClick(id) {
  if (!state.adsConfig) return false;
  const ad = state.adsConfig.ads.find((a) => a.id === id);
  if (!ad || !ad.enabled) return false;
  ad.clicks = (ad.clicks || 0) + 1;
  persistStore();
  return true;
}
function recordAdImpression(id) {
  if (!state.adsConfig) return false;
  const ad = state.adsConfig.ads.find((a) => a.id === id);
  if (!ad || !ad.enabled) return false;
  ad.impressions = (ad.impressions || 0) + 1;
  persistStore();
  return true;
}
var LAUNCH_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function generateUniqueLaunchCode() {
  const existing = new Set((state.launchAccessCodes || []).map((c) => c.code.toUpperCase()));
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const bytes = crypto2.randomBytes(4);
    let suffix = "";
    for (let i = 0; i < 4; i += 1) {
      suffix += LAUNCH_CODE_ALPHABET[bytes[i] % LAUNCH_CODE_ALPHABET.length];
    }
    const candidate = `FDFD-${suffix}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `FDFD-${crypto2.randomBytes(3).toString("hex").toUpperCase()}`;
}
function sanitizeLaunchCodeStr(raw) {
  return raw.trim().replace(/^#+/, "").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24);
}
function normalizeFriendCodeStr(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/^#+/, "").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 16);
}
function getLaunchConfig() {
  if (!state.launchConfig) state.launchConfig = createDefaultLaunchConfig();
  return {
    ...state.launchConfig,
    highlights: [...state.launchConfig.highlights],
    readinessItems: (state.launchConfig.readinessItems || []).map((x) => ({ ...x })),
    socials: { ...state.launchConfig.socials || { telegram: "", instagram: "", x: "", tiktok: "", whatsapp: "" } }
  };
}
function getPublicLaunchConfig() {
  const cfg = getLaunchConfig();
  const isZeroAndAutoOpen = cfg.autoOpenOnZero && Date.now() >= cfg.targetAt;
  return {
    ...cfg,
    enabled: cfg.enabled && !isZeroAndAutoOpen,
    waitlistCount: (state.launchWaitlist || []).length
  };
}
function updateLaunchConfig(patch) {
  const current = getLaunchConfig();
  const cleanPatch = {};
  if (typeof patch.enabled === "boolean") cleanPatch.enabled = patch.enabled;
  if (typeof patch.badgeText === "string") cleanPatch.badgeText = patch.badgeText;
  if (typeof patch.title === "string") cleanPatch.title = patch.title;
  if (typeof patch.subtitle === "string") cleanPatch.subtitle = patch.subtitle;
  if (typeof patch.targetAt === "number" && Number.isFinite(patch.targetAt) && patch.targetAt > 0) {
    cleanPatch.targetAt = Math.floor(patch.targetAt);
  }
  if (typeof patch.startedAt === "number" && Number.isFinite(patch.startedAt) && patch.startedAt > 0) {
    cleanPatch.startedAt = Math.floor(patch.startedAt);
  }
  if (typeof patch.autoOpenOnZero === "boolean") cleanPatch.autoOpenOnZero = patch.autoOpenOnZero;
  if (typeof patch.waitlistEnabled === "boolean") cleanPatch.waitlistEnabled = patch.waitlistEnabled;
  if (Array.isArray(patch.highlights)) cleanPatch.highlights = patch.highlights;
  if (typeof patch.ctaText === "string") cleanPatch.ctaText = patch.ctaText;
  if (typeof patch.ctaUrl === "string") cleanPatch.ctaUrl = patch.ctaUrl;
  if (patch.readinessMode !== void 0) cleanPatch.readinessMode = patch.readinessMode;
  if (typeof patch.readinessPercent === "number") cleanPatch.readinessPercent = patch.readinessPercent;
  if (typeof patch.readinessLabel === "string") cleanPatch.readinessLabel = patch.readinessLabel;
  if (typeof patch.showReadinessBar === "boolean") cleanPatch.showReadinessBar = patch.showReadinessBar;
  if (typeof patch.showMilestones === "boolean") cleanPatch.showMilestones = patch.showMilestones;
  if (Array.isArray(patch.readinessItems)) cleanPatch.readinessItems = patch.readinessItems;
  if (patch.accentTheme !== void 0) cleanPatch.accentTheme = patch.accentTheme;
  if (typeof patch.tickerText === "string") cleanPatch.tickerText = patch.tickerText;
  if (typeof patch.showWaitlistCount === "boolean") cleanPatch.showWaitlistCount = patch.showWaitlistCount;
  if (typeof patch.codesSystemEnabled === "boolean") cleanPatch.codesSystemEnabled = patch.codesSystemEnabled;
  if (typeof patch.earlyAccessEnabled === "boolean") cleanPatch.earlyAccessEnabled = patch.earlyAccessEnabled;
  if (typeof patch.allowPersonalCodeUnlock === "boolean") {
    cleanPatch.allowPersonalCodeUnlock = patch.allowPersonalCodeUnlock;
  }
  if (typeof patch.earlyAccessTitle === "string") cleanPatch.earlyAccessTitle = patch.earlyAccessTitle;
  if (typeof patch.earlyAccessHint === "string") cleanPatch.earlyAccessHint = patch.earlyAccessHint;
  if (typeof patch.vipWelcomeMessage === "string") cleanPatch.vipWelcomeMessage = patch.vipWelcomeMessage;
  if (typeof patch.accessDeniedMessage === "string") cleanPatch.accessDeniedMessage = patch.accessDeniedMessage;
  if (typeof patch.welcomeEmailEnabled === "boolean") cleanPatch.welcomeEmailEnabled = patch.welcomeEmailEnabled;
  if (typeof patch.welcomeEmailSubject === "string") cleanPatch.welcomeEmailSubject = patch.welcomeEmailSubject;
  if (typeof patch.welcomeEmailBody === "string") cleanPatch.welcomeEmailBody = patch.welcomeEmailBody;
  if (patch.socials && typeof patch.socials === "object") cleanPatch.socials = patch.socials;
  const targetChanged = typeof cleanPatch.targetAt === "number" && cleanPatch.targetAt !== current.targetAt;
  const next = normalizeLaunchConfig({
    ...current,
    ...cleanPatch,
    startedAt: targetChanged ? Math.min(Date.now(), cleanPatch.targetAt - 1e3) : cleanPatch.startedAt ?? current.startedAt
  });
  state.launchConfig = next;
  logSecurityEvent({
    type: "LAUNCH_UPDATED",
    severity: "info",
    summary: `\u062A\u062D\u062F\u064A\u062B \u0635\u0641\u062D\u0629 \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D (\u0627\u0644\u062D\u0627\u0644\u0629: ${next.enabled ? "\u0645\u0641\u0639\u0651\u0644\u0629" : "\u0645\u063A\u0644\u0642\u0629"})`
  });
  persistStore();
  return getLaunchConfig();
}
function listLaunchAccessCodes() {
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  return [...state.launchAccessCodes].sort((a, b) => b.createdAt - a.createdAt);
}
function getLaunchAccessCode(rawCode) {
  const code = sanitizeLaunchCodeStr(rawCode);
  if (!code) return null;
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  return state.launchAccessCodes.find((c) => c.code.toUpperCase() === code) || null;
}
function getLaunchAccessCodeByAny(rawCode, allowFriendCode = true) {
  const code = sanitizeLaunchCodeStr(rawCode);
  if (!code) return null;
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  const direct = state.launchAccessCodes.find((c) => c.code.toUpperCase() === code);
  if (direct) return direct;
  if (!allowFriendCode) return null;
  return state.launchAccessCodes.find(
    (c) => c.friendCode && normalizeFriendCodeStr(c.friendCode) === code
  ) || null;
}
function listKnownFriendCodeUsers() {
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  const byFriend = /* @__PURE__ */ new Map();
  const byUserId = /* @__PURE__ */ new Map();
  for (const c of state.launchAccessCodes) {
    if (c.friendCode) byFriend.set(normalizeFriendCodeStr(c.friendCode), c);
    if (c.userId) byUserId.set(c.userId, c);
  }
  return Object.values(state.users || {}).filter((u) => Boolean(u && u.shortCode)).sort((a, b) => (b.lastSeenAt || 0) - (a.lastSeenAt || 0)).slice(0, 60).map((u) => {
    const sc = normalizeFriendCodeStr(u.shortCode);
    const linked = byUserId.get(u.userId) || byFriend.get(sc);
    return {
      userId: u.userId,
      shortCode: sc,
      displayName: (u.displayName || "").trim(),
      gender: u.gender || null,
      unlocked: Boolean(linked?.enabled),
      ...linked ? { code: linked.code } : {}
    };
  });
}
function createLaunchAccessCode(params) {
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  if (state.launchAccessCodes.length >= 500) {
    return { ok: false, message: "\u0648\u0635\u0644\u062A \u0644\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0623\u0643\u0648\u0627\u062F \u0627\u0644\u062F\u062E\u0648\u0644 \u0627\u0644\u062E\u0627\u0635 (500 \u0643\u0648\u062F)." };
  }
  const friendCode = normalizeFriendCodeStr(params.friendCode || "");
  const matchedUser = friendCode ? findUserByShortCode(friendCode) : void 0;
  const resolvedUserId = (params.userId || matchedUser?.userId || "").slice(0, 80);
  const desiredCode = params.code ? sanitizeLaunchCodeStr(params.code) : "";
  const code = desiredCode.length >= 3 ? desiredCode : generateUniqueLaunchCode();
  if (state.launchAccessCodes.some((c) => c.code.toUpperCase() === code)) {
    return { ok: false, message: "\u0647\u0630\u0627 \u0627\u0644\u0643\u0648\u062F \u0645\u0648\u062C\u0648\u062F \u0645\u0633\u0628\u0642\u0627\u064B. \u0627\u062E\u062A\u0631 \u0643\u0648\u062F\u0627\u064B \u0645\u062E\u062A\u0644\u0641\u0627\u064B." };
  }
  if (friendCode && state.launchAccessCodes.some(
    (c) => c.friendCode && normalizeFriendCodeStr(c.friendCode) === friendCode
  )) {
    return {
      ok: false,
      message: `\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0634\u062E\u0635\u064A #${friendCode} \u0645\u0631\u062A\u0628\u0637 \u0628\u0643\u0648\u062F \u062F\u062E\u0648\u0644 \u0622\u062E\u0631 \u0628\u0627\u0644\u0641\u0639\u0644. \u0639\u062F\u0651\u0644\u0647 \u0623\u0648 \u0641\u0639\u0651\u0644\u0647 \u0645\u0646 \u0627\u0644\u0642\u0627\u0626\u0645\u0629.`
    };
  }
  const maxUsesRaw = Number(params.maxUses ?? 1);
  const maxUses = Number.isFinite(maxUsesRaw) ? Math.min(500, Math.max(1, Math.round(maxUsesRaw))) : 1;
  const expiresAt = typeof params.expiresAt === "number" && Number.isFinite(params.expiresAt) && params.expiresAt > 0 ? Math.floor(params.expiresAt) : null;
  const autoLabel = String(params.label || "").replace(/[\r\n]+/g, " ").trim().slice(0, 80) || (matchedUser?.displayName ? `${matchedUser.displayName} (#${friendCode})` : "") || (friendCode ? `\u0645\u0633\u062A\u062E\u062F\u0645 #${friendCode}` : "");
  const item = {
    code,
    label: autoLabel,
    email: String(params.email || "").replace(/[\r\n]+/g, " ").trim().toLowerCase().slice(0, 120),
    note: String(params.note || "").replace(/[\r\n]+/g, " ").trim().slice(0, 160),
    enabled: params.enabled !== false,
    maxUses,
    usesCount: 0,
    expiresAt,
    createdAt: Date.now(),
    lastUsedAt: null,
    ...params.waitlistId ? { waitlistId: params.waitlistId.slice(0, 100) } : {},
    ...friendCode ? { friendCode } : {},
    ...resolvedUserId ? { userId: resolvedUserId } : {},
    tokenVersion: 1
  };
  state.launchAccessCodes.unshift(item);
  persistStore();
  return { ok: true, item };
}
function updateLaunchAccessCode(rawCode, patch) {
  const code = sanitizeLaunchCodeStr(rawCode);
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  const item = state.launchAccessCodes.find((c) => c.code.toUpperCase() === code);
  if (!item) return { ok: false, message: "\u0627\u0644\u0643\u0648\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." };
  if (typeof patch.label === "string") {
    item.label = patch.label.replace(/[\r\n]+/g, " ").trim().slice(0, 80);
  }
  if (typeof patch.email === "string") {
    item.email = patch.email.replace(/[\r\n]+/g, " ").trim().toLowerCase().slice(0, 120);
  }
  if (typeof patch.note === "string") {
    item.note = patch.note.replace(/[\r\n]+/g, " ").trim().slice(0, 160);
  }
  if (typeof patch.friendCode === "string") {
    const cleanFc = normalizeFriendCodeStr(patch.friendCode);
    if (cleanFc) {
      const clash = state.launchAccessCodes.find(
        (c) => c.code.toUpperCase() !== item.code.toUpperCase() && c.friendCode && normalizeFriendCodeStr(c.friendCode) === cleanFc
      );
      if (clash) {
        return { ok: false, message: `\u0627\u0644\u0643\u0648\u062F \u0627\u0644\u0634\u062E\u0635\u064A #${cleanFc} \u0645\u0633\u062A\u062E\u062F\u0645 \u0628\u0627\u0644\u0641\u0639\u0644 \u0641\u064A \u0643\u0648\u062F \u0622\u062E\u0631.` };
      }
      item.friendCode = cleanFc;
      const u = findUserByShortCode(cleanFc);
      if (u) item.userId = u.userId;
    } else {
      delete item.friendCode;
      delete item.userId;
    }
  }
  if (typeof patch.enabled === "boolean") {
    if (!patch.enabled && item.enabled) {
      item.tokenVersion = (item.tokenVersion || 1) + 1;
    }
    item.enabled = patch.enabled;
  }
  if (typeof patch.maxUses === "number" && Number.isFinite(patch.maxUses)) {
    item.maxUses = Math.min(500, Math.max(1, Math.round(patch.maxUses)));
  }
  if (patch.expiresAt !== void 0) {
    item.expiresAt = typeof patch.expiresAt === "number" && Number.isFinite(patch.expiresAt) && patch.expiresAt > 0 ? Math.floor(patch.expiresAt) : null;
  }
  if (patch.resetUses) {
    item.usesCount = 0;
  }
  if (patch.bumpTokenVersion) {
    item.tokenVersion = (item.tokenVersion || 1) + 1;
  }
  persistStore();
  return { ok: true, item: { ...item } };
}
function deleteLaunchAccessCode(rawCode) {
  const code = sanitizeLaunchCodeStr(rawCode);
  if (!Array.isArray(state.launchAccessCodes)) return false;
  const before = state.launchAccessCodes.length;
  state.launchAccessCodes = state.launchAccessCodes.filter((c) => c.code.toUpperCase() !== code);
  if (state.launchAccessCodes.length !== before) {
    persistStore();
    return true;
  }
  return false;
}
function upsertLaunchCodesFromCloud(codes, waitlist = [], cloudConfig) {
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  if (!Array.isArray(state.launchWaitlist)) state.launchWaitlist = [];
  if (cloudConfig && typeof cloudConfig === "object") {
    state.launchConfig = normalizeLaunchConfig({ ...getLaunchConfig(), ...cloudConfig });
  }
  let codesMerged = 0;
  const codeMap = /* @__PURE__ */ new Map();
  for (const existing of state.launchAccessCodes) {
    codeMap.set(existing.code.toUpperCase(), existing);
  }
  for (const raw of codes.slice(0, 500)) {
    const code = sanitizeLaunchCodeStr(String(raw?.code || ""));
    if (code.length < 3) continue;
    const next = {
      code,
      label: String(raw.label || "").slice(0, 80),
      email: String(raw.email || "").toLowerCase().slice(0, 120),
      note: String(raw.note || "").slice(0, 160),
      enabled: Boolean(raw.enabled),
      maxUses: Math.min(500, Math.max(1, Math.round(Number(raw.maxUses) || 1))),
      usesCount: Math.max(0, Math.round(Number(raw.usesCount) || 0)),
      expiresAt: typeof raw.expiresAt === "number" && raw.expiresAt > 0 ? Math.floor(raw.expiresAt) : null,
      createdAt: typeof raw.createdAt === "number" && raw.createdAt > 0 ? raw.createdAt : Date.now(),
      lastUsedAt: typeof raw.lastUsedAt === "number" && raw.lastUsedAt > 0 ? raw.lastUsedAt : null,
      ...raw.waitlistId ? { waitlistId: String(raw.waitlistId).slice(0, 100) } : {},
      ...raw.friendCode ? { friendCode: normalizeFriendCodeStr(raw.friendCode) } : {},
      ...raw.userId ? { userId: String(raw.userId).slice(0, 80) } : {},
      tokenVersion: Math.max(1, Math.round(Number(raw.tokenVersion) || 1))
    };
    codeMap.set(code, next);
    codesMerged += 1;
  }
  state.launchAccessCodes = Array.from(codeMap.values());
  let waitlistMerged = 0;
  const wlByEmail = /* @__PURE__ */ new Map();
  for (const w of state.launchWaitlist) {
    wlByEmail.set(w.contact.toLowerCase(), w);
  }
  for (const raw of waitlist.slice(0, 500)) {
    const contact = String(raw?.contact || "").trim().toLowerCase().slice(0, 120);
    if (contact.length < 3) continue;
    const prev = wlByEmail.get(contact);
    if (!prev) {
      wlByEmail.set(contact, {
        id: String(raw.id || `wl-${Date.now()}-${crypto2.randomBytes(3).toString("hex")}`).slice(0, 80),
        contact,
        note: String(raw.note || "").slice(0, 160),
        createdAt: typeof raw.createdAt === "number" && raw.createdAt > 0 ? raw.createdAt : Date.now(),
        ...raw.code ? { code: sanitizeLaunchCodeStr(String(raw.code)) } : {},
        ...raw.friendCode ? { friendCode: normalizeFriendCodeStr(raw.friendCode) } : {},
        ...raw.referredByCode ? { referredByCode: sanitizeLaunchCodeStr(String(raw.referredByCode)) } : {},
        ...typeof raw.position === "number" && raw.position > 0 ? { position: Math.floor(raw.position) } : {},
        ...typeof raw.welcomeEmailSent === "boolean" ? { welcomeEmailSent: raw.welcomeEmailSent } : {},
        ...typeof raw.welcomeEmailError === "string" && raw.welcomeEmailError ? { welcomeEmailError: raw.welcomeEmailError.slice(0, 220) } : {}
      });
      waitlistMerged += 1;
    } else {
      if (!prev.code && raw.code) prev.code = sanitizeLaunchCodeStr(String(raw.code));
      if (!prev.friendCode && raw.friendCode) prev.friendCode = normalizeFriendCodeStr(raw.friendCode);
      if (!prev.referredByCode && raw.referredByCode) {
        prev.referredByCode = sanitizeLaunchCodeStr(String(raw.referredByCode));
      }
      if (prev.welcomeEmailSent === void 0 && typeof raw.welcomeEmailSent === "boolean") {
        prev.welcomeEmailSent = raw.welcomeEmailSent;
      }
    }
  }
  state.launchWaitlist = Array.from(wlByEmail.values()).sort((a, b) => b.createdAt - a.createdAt);
  persistStore();
  return { codesMerged, waitlistMerged };
}
function signLaunchPass(code, tokenVersion) {
  const safeCode = sanitizeLaunchCodeStr(code);
  const exp = Date.now() + 30 * 24 * 60 * 60 * 1e3;
  const nonce = crypto2.randomBytes(6).toString("hex");
  const payload = `${safeCode}.${tokenVersion}.${exp}.${nonce}`;
  const sig = crypto2.createHmac("sha256", state.secret).update(`launch::${payload}`).digest("base64url");
  return `${payload}.${sig}`;
}
function verifyLaunchPassToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.trim().split(".");
  if (parts.length !== 5) return null;
  const [code, verStr, expStr, nonce, sig] = parts;
  if (!code || !verStr || !expStr || !nonce || !sig) return null;
  const exp = Number(expStr);
  const ver = Number(verStr);
  if (!Number.isFinite(exp) || Date.now() > exp || !Number.isFinite(ver)) return null;
  const payload = `${code}.${verStr}.${expStr}.${nonce}`;
  const expectedSig = crypto2.createHmac("sha256", state.secret).update(`launch::${payload}`).digest("base64url");
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto2.timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  const cfg = getLaunchConfig();
  if (!cfg.codesSystemEnabled || !cfg.earlyAccessEnabled) return null;
  const record = getLaunchAccessCode(code);
  if (!record || !record.enabled) return null;
  if (record.expiresAt && Date.now() > record.expiresAt) return null;
  if ((record.tokenVersion || 1) !== ver) return null;
  return {
    code: record.code,
    label: record.label,
    welcomeMessage: cfg.vipWelcomeMessage
  };
}
function redeemLaunchAccessCode(rawCode, existingToken) {
  const cfg = getLaunchConfig();
  if (!cfg.codesSystemEnabled || !cfg.earlyAccessEnabled) {
    return { ok: false, message: "\u0646\u0638\u0627\u0645 \u0623\u0643\u0648\u0627\u062F \u0627\u0644\u062F\u062E\u0648\u0644 \u0627\u0644\u062E\u0627\u0635 \u0645\u062A\u0648\u0642\u0641 \u062D\u0627\u0644\u064A\u0627\u064B." };
  }
  const deniedMsg = cfg.accessDeniedMessage || "\u0647\u0630\u0627 \u0627\u0644\u0643\u0648\u062F \u063A\u064A\u0631 \u0635\u062D\u064A\u062D \u0623\u0648 \u0645\u0648\u0642\u0648\u0641 \u0623\u0648 \u0627\u0633\u062A\u064F\u062E\u062F\u0645 \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0627\u0644\u0645\u0633\u0645\u0648\u062D.";
  const code = sanitizeLaunchCodeStr(rawCode);
  if (code.length < 3) {
    return { ok: false, message: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0643\u0648\u062F \u062F\u062E\u0648\u0644 \u0635\u062D\u064A\u062D." };
  }
  const record = getLaunchAccessCodeByAny(code, cfg.allowPersonalCodeUnlock !== false);
  if (!record || !record.enabled) {
    return { ok: false, message: deniedMsg };
  }
  if (record.expiresAt && Date.now() > record.expiresAt) {
    return { ok: false, message: "\u0627\u0646\u062A\u0647\u062A \u0635\u0644\u0627\u062D\u064A\u0629 \u0647\u0630\u0627 \u0627\u0644\u0643\u0648\u062F." };
  }
  const existingVerified = verifyLaunchPassToken(existingToken);
  if (existingVerified && existingVerified.code === record.code) {
    return {
      ok: true,
      token: existingToken,
      code: record.code,
      label: record.label,
      welcomeMessage: cfg.vipWelcomeMessage
    };
  }
  if (record.usesCount >= record.maxUses) {
    return { ok: false, message: "\u062A\u0645 \u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0647\u0630\u0627 \u0627\u0644\u0643\u0648\u062F \u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0627\u0644\u0645\u0633\u0645\u0648\u062D \u0628\u0647." };
  }
  record.usesCount += 1;
  record.lastUsedAt = Date.now();
  persistStore();
  logSecurityEvent({
    type: "LAUNCH_CODE_USED",
    severity: "info",
    summary: `\u062F\u062E\u0648\u0644 \u062E\u0627\u0635 \u0628\u0643\u0648\u062F ${record.code}${record.friendCode ? ` (#${record.friendCode})` : ""}${record.label ? ` (${record.label})` : ""} [${record.usesCount}/${record.maxUses}]`
  });
  const token = signLaunchPass(record.code, record.tokenVersion || 1);
  return {
    ok: true,
    token,
    code: record.code,
    label: record.label,
    welcomeMessage: cfg.vipWelcomeMessage
  };
}
function listLaunchWaitlist() {
  if (!Array.isArray(state.launchWaitlist)) state.launchWaitlist = [];
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  const codeByStr = /* @__PURE__ */ new Map();
  const codeByEmail = /* @__PURE__ */ new Map();
  const codeByFriend = /* @__PURE__ */ new Map();
  for (const c of state.launchAccessCodes) {
    codeByStr.set(c.code.toUpperCase(), c);
    if (c.email) codeByEmail.set(c.email.toLowerCase(), c);
    if (c.friendCode) codeByFriend.set(normalizeFriendCodeStr(c.friendCode), c);
  }
  const refCounts = /* @__PURE__ */ new Map();
  for (const entry of state.launchWaitlist) {
    const ref = entry.referredByCode ? sanitizeLaunchCodeStr(entry.referredByCode) : "";
    if (ref) refCounts.set(ref, (refCounts.get(ref) || 0) + 1);
  }
  const sortedAsc = [...state.launchWaitlist].sort((a, b) => a.createdAt - b.createdAt);
  const posById = /* @__PURE__ */ new Map();
  sortedAsc.forEach((entry, idx) => {
    posById.set(entry.id, entry.position && entry.position > 0 ? entry.position : idx + 1);
  });
  return [...state.launchWaitlist].sort((a, b) => b.createdAt - a.createdAt).map((entry) => {
    const cleanFriend = normalizeFriendCodeStr(entry.friendCode || "");
    const linked = entry.code && codeByStr.get(entry.code.toUpperCase()) || cleanFriend && codeByFriend.get(cleanFriend) || codeByEmail.get(entry.contact.toLowerCase());
    const resolvedCode = entry.code || linked?.code;
    const resolvedFriend = cleanFriend || linked?.friendCode || "";
    const countA = resolvedCode ? refCounts.get(resolvedCode.toUpperCase()) || 0 : 0;
    const countB = resolvedFriend && resolvedFriend !== (resolvedCode || "").toUpperCase() ? refCounts.get(resolvedFriend) || 0 : 0;
    return {
      ...entry,
      code: resolvedCode,
      ...resolvedFriend ? { friendCode: resolvedFriend } : {},
      referralsCount: countA + countB,
      position: posById.get(entry.id) || 1,
      unlocked: Boolean(linked?.enabled)
    };
  });
}
function lookupWaitlistCodeByEmail(rawEmail) {
  const email = rawEmail.trim().toLowerCase();
  if (!email) return { found: false };
  const match = listLaunchWaitlist().find((w) => w.contact.toLowerCase() === email);
  if (!match || !match.code) return { found: false };
  return {
    found: true,
    code: match.code,
    ...match.friendCode ? { friendCode: match.friendCode } : {},
    referralsCount: match.referralsCount || 0,
    position: match.position || 1,
    unlocked: Boolean(match.unlocked)
  };
}
function updateWaitlistWelcomeEmailStatus(id, sent, error) {
  if (!Array.isArray(state.launchWaitlist)) return;
  const entry = state.launchWaitlist.find((x) => x.id === id);
  if (!entry) return;
  entry.welcomeEmailSent = sent;
  if (error) entry.welcomeEmailError = error.slice(0, 220);
  else delete entry.welcomeEmailError;
  persistStore();
}
function addLaunchWaitlistEntry(contactRaw, noteRaw = "", friendCodeRaw = "", referredByCodeRaw = "") {
  if (!Array.isArray(state.launchWaitlist)) state.launchWaitlist = [];
  if (!Array.isArray(state.launchAccessCodes)) state.launchAccessCodes = [];
  if (state.launchWaitlist.length >= 500) {
    return { ok: false, message: "\u0627\u0643\u062A\u0645\u0644\u062A \u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631 \u062D\u0627\u0644\u064A\u0627\u064B." };
  }
  const contact = contactRaw.replace(/[\r\n]+/g, " ").trim().slice(0, 120);
  if (contact.length < 3) {
    return { ok: false, message: "\u0623\u062F\u062E\u0644 \u0628\u0631\u064A\u062F\u0627\u064B \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u064B \u0635\u062D\u064A\u062D\u0627\u064B \u0644\u0644\u062A\u0646\u0628\u064A\u0647." };
  }
  const note = noteRaw.replace(/[\r\n]+/g, " ").trim().slice(0, 160);
  const friendCode = normalizeFriendCodeStr(friendCodeRaw);
  const rawRef = sanitizeLaunchCodeStr(referredByCodeRaw);
  const existing = state.launchWaitlist.find(
    (x) => x.contact.toLowerCase() === contact.toLowerCase()
  );
  if (existing) {
    if (friendCode && !existing.friendCode) {
      existing.friendCode = friendCode;
      const linked = existing.code ? getLaunchAccessCode(existing.code) : null;
      if (linked && !linked.friendCode) {
        linked.friendCode = friendCode;
        const u = findUserByShortCode(friendCode);
        if (u) linked.userId = u.userId;
      }
      persistStore();
    }
    if (!existing.code) {
      const code2 = generateUniqueLaunchCode();
      existing.code = code2;
      const created = createLaunchAccessCode({
        code: code2,
        label: existing.note || contact.split("@")[0],
        email: contact,
        note: "\u0643\u0648\u062F \u062A\u0644\u0642\u0627\u0626\u064A \u0645\u0646 \u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631",
        enabled: false,
        maxUses: 1,
        waitlistId: existing.id,
        friendCode: existing.friendCode
      });
      persistStore();
      return {
        ok: true,
        entry: existing,
        linkedCode: created.item,
        message: "\u0623\u0646\u062A \u0645\u0633\u062C\u0651\u0644 \u0628\u0627\u0644\u0641\u0639\u0644 \u2014 \u0647\u0630\u0627 \u0647\u0648 \u0643\u0648\u062F\u0643 \u0627\u0644\u062E\u0627\u0635!"
      };
    }
    return {
      ok: true,
      entry: existing,
      linkedCode: getLaunchAccessCode(existing.code) || void 0,
      message: "\u0623\u0646\u062A \u0645\u0633\u062C\u0651\u0644 \u0628\u0627\u0644\u0641\u0639\u0644 \u2014 \u0647\u0630\u0627 \u0647\u0648 \u0643\u0648\u062F\u0643 \u0627\u0644\u062E\u0627\u0635!"
    };
  }
  const position = state.launchWaitlist.length + 1;
  const code = generateUniqueLaunchCode();
  const referredByCode = rawRef && rawRef !== code && rawRef !== friendCode ? rawRef : "";
  const entry = {
    id: `wl-${Date.now()}-${crypto2.randomBytes(3).toString("hex")}`,
    contact,
    note,
    code,
    ...friendCode ? { friendCode } : {},
    ...referredByCode ? { referredByCode } : {},
    position,
    createdAt: Date.now()
  };
  state.launchWaitlist.unshift(entry);
  const existingCodeByFriend = friendCode ? state.launchAccessCodes.find(
    (c) => c.friendCode && normalizeFriendCodeStr(c.friendCode) === friendCode
  ) : void 0;
  let linkedCode = existingCodeByFriend;
  if (!linkedCode) {
    const createdCode = createLaunchAccessCode({
      code,
      label: note || contact.split("@")[0],
      email: contact,
      note: "\u0643\u0648\u062F \u062A\u0644\u0642\u0627\u0626\u064A \u0645\u0646 \u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631",
      enabled: false,
      maxUses: 1,
      waitlistId: entry.id,
      friendCode
    });
    linkedCode = createdCode.item;
  } else {
    entry.code = linkedCode.code;
    if (!linkedCode.email) linkedCode.email = contact.toLowerCase();
  }
  persistStore();
  return { ok: true, entry, linkedCode };
}
function deleteLaunchWaitlistEntry(id) {
  if (!Array.isArray(state.launchWaitlist)) return false;
  const before = state.launchWaitlist.length;
  state.launchWaitlist = state.launchWaitlist.filter((e) => e.id !== id);
  if (state.launchWaitlist.length !== before) {
    persistStore();
    return true;
  }
  return false;
}
function clearLaunchWaitlist() {
  const count = (state.launchWaitlist || []).length;
  state.launchWaitlist = [];
  persistStore();
  return count;
}
function listUpdates(includeUnpublished = false) {
  if (!Array.isArray(state.updates)) state.updates = createDefaultUpdates();
  return [...state.updates].filter((u) => includeUnpublished || u.published).sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.createdAt - a.createdAt;
  });
}
function createUpdateItem(payload) {
  if (!Array.isArray(state.updates)) state.updates = createDefaultUpdates();
  if (state.updates.length >= 60) {
    return { ok: false, message: "\u0627\u0644\u062D\u062F \u0627\u0644\u0623\u0642\u0635\u0649 \u0644\u0633\u062C\u0644 \u0627\u0644\u062A\u062D\u062F\u064A\u062B\u0627\u062A \u0647\u0648 60 \u062A\u062D\u062F\u064A\u062B\u0627\u064B." };
  }
  const item = normalizeUpdateItem(payload);
  if (!item.title) {
    return { ok: false, message: "\u0627\u0643\u062A\u0628 \u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u062A\u062D\u062F\u064A\u062B." };
  }
  state.updates.unshift(item);
  logSecurityEvent({
    type: "UPDATES_CHANGED",
    severity: "info",
    summary: `\u0625\u0636\u0627\u0641\u0629 \u062A\u062D\u062F\u064A\u062B \u062C\u062F\u064A\u062F ${item.version}: ${item.title.slice(0, 40)}`
  });
  persistStore();
  return { ok: true, update: item };
}
function editUpdateItem(id, payload) {
  if (!Array.isArray(state.updates)) state.updates = createDefaultUpdates();
  const idx = state.updates.findIndex((u) => u.id === id);
  if (idx === -1) return { ok: false, message: "\u0627\u0644\u062A\u062D\u062F\u064A\u062B \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." };
  const next = normalizeUpdateItem(payload, state.updates[idx]);
  if (!next.title) {
    return { ok: false, message: "\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u062A\u062D\u062F\u064A\u062B \u0645\u0637\u0644\u0648\u0628." };
  }
  state.updates[idx] = next;
  logSecurityEvent({
    type: "UPDATES_CHANGED",
    severity: "info",
    summary: `\u062A\u0639\u062F\u064A\u0644 \u062A\u062D\u062F\u064A\u062B ${next.version}: ${next.title.slice(0, 40)}`
  });
  persistStore();
  return { ok: true, update: next };
}
function deleteUpdateItem(id) {
  if (!Array.isArray(state.updates)) return false;
  const before = state.updates.length;
  state.updates = state.updates.filter((u) => u.id !== id);
  if (state.updates.length !== before) {
    logSecurityEvent({
      type: "UPDATES_CHANGED",
      severity: "info",
      summary: `\u062D\u0630\u0641 \u062A\u062D\u062F\u064A\u062B (${id})`
    });
    persistStore();
    return true;
  }
  return false;
}

// server.ts
dotenv.config();
var ALLOWED_REACTIONS = /* @__PURE__ */ new Set(["\u2764\uFE0F", "\u{1F44D}", "\u{1FAC2}", "\u{1F602}", "\u{1F91D}"]);
var ALLOWED_ROLES = /* @__PURE__ */ new Set(["venter", "listener", "chat"]);
var DAILY_QUESTIONS = [
  "\u0634\u0646\u0648 \u0623\u0643\u062B\u0631 \u0645\u0648\u0642\u0641 \u0635\u063A\u064A\u0631 \u0635\u0627\u0631\u0644\u0643 \u0647\u0627\u0644\u0623\u0633\u0628\u0648\u0639 \u0648\u063A\u064A\u0651\u0631 \u0645\u0632\u0627\u062C\u0643 \u0644\u0644\u0623\u062D\u0633\u0646\u061F",
  "\u0644\u0648 \u0643\u062F\u0631\u062A \u062A\u0645\u062D\u064A \u0630\u0643\u0631\u0649 \u0648\u062D\u062F\u0629 \u0623\u0648 \u062A\u062D\u0641\u0638\u0647\u0627 \u0644\u0644\u0623\u0628\u062F\u060C \u0634\u0646\u0648 \u062A\u062E\u062A\u0627\u0631\u061F",
  "\u0634\u0646\u0648 \u0627\u0644\u0634\u063A\u0644\u0629 \u0627\u0644\u0644\u064A \u0645\u0627 \u062A\u06AF\u0648\u0644\u0647\u0627 \u0644\u0644\u0646\u0627\u0633 \u0628\u0633 \u062A\u062A\u0645\u0646\u0649 \u0623\u062D\u062F \u064A\u0633\u0645\u0639\u0647\u0627 \u0645\u0646\u0643\u061F",
  "\u0622\u062E\u0631 \u0645\u0631\u0629 \u0636\u062D\u0643\u062A \u0628\u064A\u0647\u0627 \u0645\u0646 \u0643\u0644 \u06AF\u0644\u0628\u0643\u060C \u0634\u062C\u0627\u0646 \u0627\u0644\u0633\u0628\u0628\u061F",
  "\u0634\u0646\u0648 \u0627\u0644\u0646\u0635\u064A\u062D\u0629 \u0627\u0644\u0644\u064A \u0686\u0646\u062A \u062A\u062A\u0645\u0646\u0649 \u062A\u0633\u0645\u0639\u0647\u0627 \u0642\u0628\u0644 \u0633\u0646\u062A\u064A\u0646\u061F",
  "\u0634\u0644\u0648\u0646 \u062A\u0641\u0631\u0651\u063A \u0636\u063A\u0637\u0643 \u0644\u0645\u0627 \u064A\u0636\u064A\u0642 \u062E\u0644\u0643\u0643 \u0628\u0646\u0647\u0627\u064A\u0629 \u0627\u0644\u064A\u0648\u0645\u061F",
  "\u0625\u0630\u0627 \u0644\u0643\u064A\u062A \u0634\u062E\u0635 \u064A\u0641\u0647\u0645\u0643 \u0628\u062F\u0648\u0646 \u0645\u0627 \u062A\u062D\u062C\u064A\u060C \u0634\u0646\u0648 \u0623\u0648\u0644 \u0633\u0627\u0644\u0641\u0629 \u062A\u062D\u062C\u064A\u0644\u0647\u061F"
];
function getDailyQuestion() {
  try {
    const dayStr = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Baghdad" }).format(/* @__PURE__ */ new Date());
    let hash = 0;
    for (let i = 0; i < dayStr.length; i++) hash = hash * 31 + dayStr.charCodeAt(i) >>> 0;
    return DAILY_QUESTIONS[hash % DAILY_QUESTIONS.length];
  } catch {
    return DAILY_QUESTIONS[0];
  }
}
var WARM_WORDS_RE = /شكر|يعطيك|الله|تستاهل|لطيف|مرتاح|فاهمني|حلو|رائع|صادق|حبيبي|خوش|ونسه|ضحك|ابتسم|تطمن|يسعد|عاش|معك|وياك|اسمعك|حقك|طبيعي|ان\s*شاء\s*الله|❤️|🫂|😊|😂|👍|🤝/;
function computeLiveHarmony(room, a, b) {
  const count = room.transcript.length;
  const userAId = a?.userId || "";
  const userBId = b?.userId || "";
  let aCount = 0;
  let bCount = 0;
  let aChars = 0;
  let bChars = 0;
  let warmHits = 0;
  let questionHits = 0;
  for (const m of room.transcript) {
    if (m.senderUserId === userAId) {
      aCount++;
      aChars += m.text.length;
    } else if (m.senderUserId === userBId) {
      bCount++;
      bChars += m.text.length;
    }
    if (WARM_WORDS_RE.test(m.text)) warmHits++;
    if (m.text.includes("\u061F") || m.text.includes("?")) questionHits++;
  }
  const sharedInterests = a && b ? a.interests.filter((i) => b.interests.includes(i)).length : 0;
  const complementary = a && b ? a.role === "venter" && b.role === "listener" || a.role === "listener" && b.role === "venter" : false;
  const baseIntel = 54 + (complementary ? 14 : 0) + Math.min(18, sharedInterests * 9);
  const intellectual = Math.max(
    30,
    Math.min(99, Math.round(baseIntel + Math.min(14, questionHits * 4 + count * 0.6)))
  );
  const reactionsBonus = Math.min(16, (room.reactionsCount || 0) * 4);
  const gratitudeBonus = Math.min(14, room.gratitudeGivenBy.length * 7);
  const warmth = Math.max(
    32,
    Math.min(99, Math.round(52 + Math.min(20, warmHits * 5) + reactionsBonus + gratitudeBonus))
  );
  let balance = 60;
  if (count >= 2) {
    const ratio = Math.min(aCount, bCount) / Math.max(1, Math.max(aCount, bCount));
    balance = Math.round(45 + ratio * 52);
  }
  balance = Math.max(30, Math.min(99, balance));
  let listening = 56;
  if (count >= 2) {
    const avgA = aCount > 0 ? aChars / aCount : 0;
    const avgB = bCount > 0 ? bChars / bCount : 0;
    const avg = (avgA + avgB) / 2;
    listening = Math.round(50 + Math.min(30, avg * 0.6) + (complementary ? 12 : 0) + Math.min(7, count * 0.5));
  }
  listening = Math.max(35, Math.min(99, listening));
  const score = Math.max(
    28,
    Math.min(98, Math.round(intellectual * 0.25 + warmth * 0.3 + balance * 0.22 + listening * 0.23))
  );
  let label = "\u0628\u062F\u0627\u064A\u0629 \u062A\u0639\u0627\u0631\u0641";
  if (score >= 88) label = "\u062A\u0646\u0627\u063A\u0645 \u0627\u0633\u062A\u062B\u0646\u0627\u0626\u064A";
  else if (score >= 76) label = "\u0643\u064A\u0645\u064A\u0627\u0621 \u0639\u0627\u0644\u064A\u0629";
  else if (score >= 62) label = "\u0627\u0646\u0633\u062C\u0627\u0645 \u062C\u0645\u064A\u0644";
  return {
    score,
    label,
    messageCount: count,
    breakdown: { intellectual, warmth, balance, listening }
  };
}
var PORT = Number(process.env.PORT || 3e3);
var FRIEND_ELIGIBILITY_MS = 5 * 60 * 1e3;
var RECONNECT_GRACE_MS = 20 * 1e3;
var PRESENCE_TTL_MS = 35 * 1e3;
var MAX_WS_CONNECTIONS_PER_IP = 8;
var sessions = /* @__PURE__ */ new Map();
var userToClients = /* @__PURE__ */ new Map();
var rooms = /* @__PURE__ */ new Map();
var waitingQueue = [];
var httpOnlinePresence = /* @__PURE__ */ new Map();
var apiGeneralLimiter = new SlidingWindowLimiter(90, 6e4, 3e4);
var adminLoginLimiter = new SlidingWindowLimiter(5, 5 * 6e4, 10 * 6e4);
var expatRedeemLimiter = new SlidingWindowLimiter(6, 5 * 6e4, 10 * 6e4);
var ventPostLimiter = new SlidingWindowLimiter(3, 10 * 6e4, 6e4);
var friendCodeLimiter = new SlidingWindowLimiter(8, 10 * 6e4, 12e4);
var aiLimiter = new SlidingWindowLimiter(12, 5 * 6e4, 6e4);
var wsUpgradeLimiter = new SlidingWindowLimiter(25, 6e4, 6e4);
var reportLimiter = new SlidingWindowLimiter(5, 10 * 6e4, 12e4);
var dmSendLimiter = new SlidingWindowLimiter(25, 6e4, 3e4);
var reactionLimiter = new SlidingWindowLimiter(30, 6e4, 3e4);
var adTrackLimiter = new SlidingWindowLimiter(45, 6e4, 3e4);
var waitlistLimiter = new SlidingWindowLimiter(5, 10 * 6e4, 6e4);
var floodGuard = new MessageFloodGuard(6, 4e3);
setInterval(() => {
  apiGeneralLimiter.cleanup();
  adminLoginLimiter.cleanup();
  expatRedeemLimiter.cleanup();
  ventPostLimiter.cleanup();
  friendCodeLimiter.cleanup();
  aiLimiter.cleanup();
  wsUpgradeLimiter.cleanup();
  reportLimiter.cleanup();
  dmSendLimiter.cleanup();
  reactionLimiter.cleanup();
  adTrackLimiter.cleanup();
  waitlistLimiter.cleanup();
}, 6e4);
function getIpIdentity(req) {
  const ip = extractClientIp(req);
  const ipHash = hashIpAddress(ip, getStoreSecret());
  const ipMasked = maskIp(ip);
  return { ip, ipHash, ipMasked };
}
function isUserOnline(userId) {
  const clientSet = userToClients.get(userId);
  if (clientSet) {
    for (const cid of clientSet) {
      const sess = sessions.get(cid);
      if (sess?.ws && sess.ws.readyState === WebSocket.OPEN) {
        return true;
      }
    }
  }
  const expires = httpOnlinePresence.get(userId);
  return Boolean(expires && expires > Date.now());
}
function getOnlineCount() {
  const activeUsers = /* @__PURE__ */ new Set();
  for (const sess of sessions.values()) {
    if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
      activeUsers.add(sess.userId);
    }
  }
  const now = Date.now();
  for (const [uid, exp] of httpOnlinePresence.entries()) {
    if (exp > now) activeUsers.add(uid);
    else httpOnlinePresence.delete(uid);
  }
  return activeUsers.size;
}
function countWsByIpHash(ipHash) {
  let count = 0;
  for (const sess of sessions.values()) {
    if (sess.ipHash === ipHash && sess.ws && sess.ws.readyState === WebSocket.OPEN) {
      count += 1;
    }
  }
  return count;
}
function sendJson(ws, payload) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(payload));
  } catch {
  }
}
function sendToClient(clientId, payload) {
  const sess = sessions.get(clientId);
  if (sess?.ws) sendJson(sess.ws, payload);
}
function sendToUser(userId, payload) {
  const clientSet = userToClients.get(userId);
  if (!clientSet) return;
  for (const cid of clientSet) {
    sendToClient(cid, payload);
  }
}
function broadcastOnlineCount() {
  const count = getOnlineCount();
  const activeRooms = rooms.size;
  const payload = { type: "stats:online", count, activeRooms };
  for (const sess of sessions.values()) {
    if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
      sendJson(sess.ws, payload);
    }
  }
}
function broadcastPresenceToFriends(userId, online) {
  const stored = getUser(userId);
  if (!stored) return;
  for (const fid of stored.friendIds) {
    sendToUser(fid, {
      type: "friend:presence",
      friendUserId: userId,
      online
    });
  }
}
function getPartnerClientId(room, myClientId) {
  return room.clients[0] === myClientId ? room.clients[1] : room.clients[0];
}
function personalizeGameState(room, viewerClientId) {
  const g = room.game;
  if (!g) return null;
  const partnerId = getPartnerClientId(room, viewerClientId);
  if (g.type === "xo") {
    return {
      type: "xo",
      mySymbol: g.symbols[viewerClientId],
      turn: g.turn,
      board: g.board,
      winner: g.winner,
      winningLine: g.winningLine,
      scores: {
        self: g.scores[viewerClientId] || 0,
        stranger: g.scores[partnerId] || 0
      }
    };
  }
  const myPick = g.picks[viewerClientId] ?? null;
  const partnerPick = g.picks[partnerId] ?? null;
  const bothPicked = Boolean(myPick && partnerPick);
  let winner = null;
  if (bothPicked) {
    if (g.winnerClientId === "draw") winner = "draw";
    else if (g.winnerClientId === viewerClientId) winner = "self";
    else if (g.winnerClientId === partnerId) winner = "stranger";
  }
  return {
    type: "rps",
    round: g.round,
    myPick,
    strangerPick: bothPicked ? partnerPick : null,
    strangerPicked: Boolean(partnerPick),
    winner,
    scores: {
      self: g.scores[viewerClientId] || 0,
      stranger: g.scores[partnerId] || 0
    }
  };
}
function broadcastGameState(room) {
  for (const cid of room.clients) {
    sendToClient(cid, {
      type: "game:state",
      game: personalizeGameState(room, cid)
    });
  }
}
var XO_WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6]
];
function evaluateXoBoard(board) {
  for (const line of XO_WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: "draw", line: null };
  }
  return { winner: null, line: null };
}
function evaluateRps(a, b) {
  if (a === b) return "draw";
  if (a === "rock" && b === "scissors" || a === "paper" && b === "rock" || a === "scissors" && b === "paper") {
    return "a";
  }
  return "b";
}
function removeFromQueue(clientId) {
  const idx = waitingQueue.indexOf(clientId);
  if (idx !== -1) waitingQueue.splice(idx, 1);
}
function cleanupRoom(roomId) {
  const room = rooms.get(roomId);
  if (!room) return;
  if (room.friendEligibilityTimer) {
    clearTimeout(room.friendEligibilityTimer);
    room.friendEligibilityTimer = null;
  }
  rooms.delete(roomId);
}
function endChatForClient(clientId, reason, reportPayload) {
  const sess = sessions.get(clientId);
  if (!sess) return;
  removeFromQueue(clientId);
  if (!sess.roomId) {
    if (reason === "skip") sess.phase = "idle";
    return;
  }
  const room = rooms.get(sess.roomId);
  if (!room) {
    sess.roomId = null;
    sess.phase = "ended";
    return;
  }
  const partnerId = getPartnerClientId(room, clientId);
  const partner = sessions.get(partnerId);
  const roomTranscript = [...room.transcript];
  cleanupRoom(room.id);
  sess.roomId = null;
  sess.phase = "ended";
  if (partner) {
    partner.roomId = null;
    partner.phase = "ended";
    sendToClient(partnerId, { type: "chat:partner_left" });
  }
  if (reason === "report") {
    sendToClient(clientId, { type: "chat:ended", reason: "reported" });
    if (partner) {
      createReportRecord({
        reporterUserId: sess.userId,
        reporterShortCode: sess.shortCode,
        reportedUserId: partner.userId,
        reportedShortCode: partner.shortCode,
        reportedGender: partner.gender,
        reason: sanitizePlainText(reportPayload?.reason, 120) || "\u0633\u0644\u0648\u0643 \u063A\u064A\u0631 \u0644\u0627\u0626\u0642",
        details: sanitizePlainText(reportPayload?.details, 400),
        transcript: roomTranscript
      });
      const banRes = recordUserReport(partner.userId);
      if (banRes.banned) {
        partner.phase = "ended";
        sendToClient(partnerId, {
          type: "session:banned",
          message: "\u062A\u0645 \u062D\u0638\u0631 \u062D\u0633\u0627\u0628\u0643 \u0628\u0633\u0628\u0628 \u062A\u0639\u062F\u062F \u0627\u0644\u0628\u0644\u0627\u063A\u0627\u062A \u0645\u0646 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645\u064A\u0646.",
          banReason: banRes.banReason,
          shortCode: partner.shortCode
        });
      }
    }
  } else if (reason === "skip") {
    sendToClient(clientId, { type: "chat:ended" });
  }
  broadcastOnlineCount();
}
function enforceActiveBanOnUser(userId, banReason) {
  const clientSet = userToClients.get(userId);
  if (!clientSet) return;
  const user = getUser(userId);
  for (const cid of [...clientSet]) {
    const sess = sessions.get(cid);
    if (!sess) continue;
    endChatForClient(cid, "bye");
    sess.phase = "ended";
    sendToClient(cid, {
      type: "session:banned",
      message: "\u062A\u0645 \u062D\u0638\u0631 \u062D\u0633\u0627\u0628\u0643 \u0645\u0646 \u0642\u0628\u0644 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0628\u0639\u062F \u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0628\u0644\u0627\u063A\u0627\u062A.",
      banReason: banReason || "\u0645\u062E\u0627\u0644\u0641\u0629 \u0642\u0648\u0627\u0639\u062F \u0627\u0644\u0645\u062C\u062A\u0645\u0639",
      shortCode: user?.shortCode || sess.shortCode
    });
  }
}
function enforceBlockedIpHash(ipHash) {
  for (const sess of [...sessions.values()]) {
    if (sess.ipHash === ipHash) {
      endChatForClient(sess.clientId, "bye");
      sendToClient(sess.clientId, {
        type: "session:banned",
        message: "\u062A\u0645 \u062D\u0638\u0631 \u0647\u0630\u0647 \u0627\u0644\u0634\u0628\u0643\u0629 \u0628\u0648\u0627\u0633\u0637\u0629 \u062F\u0631\u0639 \u0627\u0644\u062D\u0645\u0627\u064A\u0629.",
        banReason: "\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0634\u0628\u0643\u0629 \u0645\u062D\u0638\u0648\u0631 \u0625\u062F\u0627\u0631\u064A\u0627\u064B",
        shortCode: sess.shortCode
      });
      try {
        sess.ws?.close(1008, "IP blocked");
      } catch {
      }
    }
  }
}
function pairClients(a, b, sharedInterestId, roleBanner) {
  removeFromQueue(a.clientId);
  removeFromQueue(b.clientId);
  const roomId = `r_${crypto3.randomBytes(8).toString("hex")}`;
  const room = {
    id: roomId,
    clients: [a.clientId, b.clientId],
    matchedAt: Date.now(),
    topicCooldownUntil: 0,
    pendingInvite: null,
    game: null,
    friendEligibilityTimer: null,
    friendEligible: false,
    friendRequestFrom: null,
    transcript: [],
    gratitudeGivenBy: []
  };
  room.friendEligibilityTimer = setTimeout(() => {
    const activeRoom = rooms.get(roomId);
    if (!activeRoom) return;
    activeRoom.friendEligible = true;
    sendToClient(activeRoom.clients[0], { type: "friend:eligible" });
    sendToClient(activeRoom.clients[1], { type: "friend:eligible" });
  }, FRIEND_ELIGIBILITY_MS);
  rooms.set(roomId, room);
  a.roomId = roomId;
  b.roomId = roomId;
  a.phase = "chatting";
  b.phase = "chatting";
  a.lastPartnerUserId = b.userId;
  b.lastPartnerUserId = a.userId;
  const secCfg = getSecurityConfig();
  const minSkipSec = Math.max(0, secCfg.minChatSecondsBeforeSkip || 0);
  const skipUnlockAt = room.matchedAt + minSkipSec * 1e3;
  const userA = getUser(a.userId);
  const userB = getUser(b.userId);
  const interestBanner = sharedInterestId ? INTEREST_MAP.get(sharedInterestId)?.matchBanner || null : null;
  const matchReason = roleBanner && interestBanner ? `${roleBanner} \xB7 ${interestBanner}` : roleBanner || interestBanner;
  const ownerTagline = getOwnerTagline();
  const aIsSecret = Boolean(userA?.secretMode);
  const bIsSecret = Boolean(userB?.secretMode);
  sendToClient(a.clientId, {
    type: "match:found",
    partnerGender: b.gender,
    partnerRole: b.role,
    partnerShortCode: b.shortCode,
    partnerBadge: userB?.badge || null,
    partnerStaffRole: userB?.staffRole || null,
    partnerBio: userB?.bio || "",
    partnerDisplayName: bIsSecret ? "" : userB?.displayName || "",
    partnerSecretMode: bIsSecret,
    partnerOwnerTagline: userB?.staffRole === "owner" ? ownerTagline : "",
    partnerTrustScore: userB?.reputation ?? 100,
    partnerGratitudeCount: userB?.gratitudeCount || 0,
    skipUnlockAt,
    minChatSecondsBeforeSkip: minSkipSec,
    matchReason,
    liveHarmony: computeLiveHarmony(room, a, b)
  });
  sendToClient(b.clientId, {
    type: "match:found",
    partnerGender: a.gender,
    partnerRole: a.role,
    partnerShortCode: a.shortCode,
    partnerBadge: userA?.badge || null,
    partnerStaffRole: userA?.staffRole || null,
    partnerBio: userA?.bio || "",
    partnerDisplayName: aIsSecret ? "" : userA?.displayName || "",
    partnerSecretMode: aIsSecret,
    partnerOwnerTagline: userA?.staffRole === "owner" ? ownerTagline : "",
    partnerTrustScore: userA?.reputation ?? 100,
    partnerGratitudeCount: userA?.gratitudeCount || 0,
    skipUnlockAt,
    minChatSecondsBeforeSkip: minSkipSec,
    matchReason,
    liveHarmony: computeLiveHarmony(room, a, b)
  });
  broadcastOnlineCount();
}
function tryMatchmaking() {
  if (waitingQueue.length < 2) return;
  for (let i = waitingQueue.length - 1; i >= 0; i--) {
    const sess = sessions.get(waitingQueue[i]);
    if (!sess || sess.phase !== "searching" || !sess.ws || sess.ws.readyState !== WebSocket.OPEN) {
      waitingQueue.splice(i, 1);
    }
  }
  if (waitingQueue.length < 2) return;
  const isFreshPair = (a, b, allowRepeat) => {
    if (a.userId === b.userId) return false;
    if (isBlockedBetween(a.userId, b.userId)) return false;
    if (!allowRepeat && a.lastPartnerUserId === b.userId && b.lastPartnerUserId === a.userId) {
      return false;
    }
    return true;
  };
  for (let i = 0; i < waitingQueue.length; i++) {
    const a = sessions.get(waitingQueue[i]);
    if (!a) continue;
    for (let j = i + 1; j < waitingQueue.length; j++) {
      const b = sessions.get(waitingQueue[j]);
      if (!b || !isFreshPair(a, b, false)) continue;
      const complementary = a.role === "venter" && b.role === "listener" || a.role === "listener" && b.role === "venter";
      if (complementary) {
        const shared = a.interests.find((int) => b.interests.includes(int)) || null;
        pairClients(a, b, shared, "\u0645\u0637\u0627\u0628\u0642\u0629 \u0641\u0636\u0641\u0636\u0629: \u0645\u062A\u062D\u062F\u062B \u0648\u0645\u0633\u062A\u0645\u0639");
        tryMatchmaking();
        return;
      }
    }
  }
  for (let i = 0; i < waitingQueue.length; i++) {
    const a = sessions.get(waitingQueue[i]);
    if (!a) continue;
    for (let j = i + 1; j < waitingQueue.length; j++) {
      const b = sessions.get(waitingQueue[j]);
      if (!b || !isFreshPair(a, b, false)) continue;
      const shared = a.interests.find((int) => b.interests.includes(int));
      if (shared) {
        pairClients(a, b, shared, null);
        tryMatchmaking();
        return;
      }
    }
  }
  const now = Date.now();
  for (let i = 0; i < waitingQueue.length; i++) {
    const a = sessions.get(waitingQueue[i]);
    if (!a) continue;
    for (let j = i + 1; j < waitingQueue.length; j++) {
      const b = sessions.get(waitingQueue[j]);
      if (!b) continue;
      const waitedMs = now - Math.min(a.queuedAt, b.queuedAt);
      if (!isFreshPair(a, b, waitedMs >= 6e3)) continue;
      const eitherEmpty = a.interests.length === 0 || b.interests.length === 0;
      if (eitherEmpty || waitedMs >= 2500) {
        pairClients(a, b, null, null);
        tryMatchmaking();
        return;
      }
    }
  }
}
setInterval(() => {
  if (waitingQueue.length >= 2) {
    tryMatchmaking();
  }
}, 1e3);
function extractExpatHeader(req) {
  const h = req.headers["x-expat-pass"];
  if (typeof h === "string" && h.trim()) return h.trim();
  const auth = req.headers.authorization;
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    return auth.slice(7).trim();
  }
  return null;
}
function extractLaunchPassHeader(req) {
  const h = req.headers["x-launch-pass"];
  if (typeof h === "string" && h.trim()) return h.trim();
  return null;
}
async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", true);
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: "64kb" }));
  app.get("/healthz", (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.use("/api", apiSecurityHeadersMiddleware, strictOriginMiddleware, (req, res, next) => {
    const { ipHash } = getIpIdentity(req);
    const check = apiGeneralLimiter.check(ipHash);
    if (!check.allowed) {
      res.status(429).json({
        ok: false,
        message: "\u0639\u062F\u062F \u0627\u0644\u0637\u0644\u0628\u0627\u062A \u0645\u0631\u062A\u0641\u0639 \u062C\u062F\u0627\u064B. \u064A\u0631\u062C\u0649 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631 \u0642\u0644\u064A\u0644\u0627\u064B \u0648\u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0629 \u0645\u062C\u062F\u062F\u0627\u064B."
      });
      return;
    }
    next();
  });
  app.get("/api/access-check", async (req, res) => {
    const { ipHash, ipMasked } = getIpIdentity(req);
    const secCfg = getSecurityConfig();
    if (isIpHashBlocked(ipHash)) {
      res.json({
        allowed: false,
        countryCode: "BLOCKED",
        countryName: "\u0634\u0628\u0643\u0629 \u0645\u062D\u0638\u0648\u0631\u0629",
        city: "",
        ipMasked,
        isProxy: false,
        isHosting: false,
        reason: "IP_BLOCKED",
        onlineCount: getOnlineCount(),
        activeRooms: rooms.size,
        maintenanceMode: secCfg.maintenanceMode,
        ventWallEnabled: secCfg.ventWallEnabled
      });
      return;
    }
    const expatHeader = extractExpatHeader(req);
    const hasExpat = verifyExpatToken(expatHeader);
    const geo = await checkRequestGeo(req, hasExpat, {
      iraqOnlyEnabled: secCfg.iraqOnlyEnabled,
      blockVpn: secCfg.blockVpn
    });
    if (geo.reason === "VPN_BLOCKED") {
      logSecurityEvent({
        type: "VPN_BLOCKED",
        severity: "warn",
        summary: `\u062D\u062C\u0628 \u0627\u062A\u0635\u0627\u0644 VPN/Proxy \u0645\u0646 ${geo.countryCode}`,
        ipMasked
      });
    }
    const launchPassToken = extractLaunchPassHeader(req);
    const launchAccess = verifyLaunchPassToken(launchPassToken);
    res.json({
      ...geo,
      onlineCount: getOnlineCount(),
      activeRooms: rooms.size,
      maintenanceMode: secCfg.maintenanceMode,
      maintenanceMessage: secCfg.maintenanceMessage,
      maintenanceEta: secCfg.maintenanceEta,
      ventWallEnabled: secCfg.ventWallEnabled,
      minChatSecondsBeforeSkip: secCfg.minChatSecondsBeforeSkip,
      secretNameBanMinutes: secCfg.secretNameBanMinutes ?? 15,
      announcement: getAnnouncement(),
      dailyQuestion: getDailyQuestion(),
      ads: getPublicAds(),
      launch: getPublicLaunchConfig(),
      launchUnlocked: Boolean(launchAccess),
      launchAccess,
      updatesCount: listUpdates(false).length
    });
  });
  app.get("/api/launch", (_req, res) => {
    res.json({ ok: true, launch: getPublicLaunchConfig() });
  });
  app.post("/api/launch/waitlist", async (req, res) => {
    const ipKey = hashIpAddress(extractClientIp(req), getStoreSecret());
    if (!waitlistLimiter.check(`wl:${ipKey}`).allowed) {
      res.status(429).json({ ok: false, message: "\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0643\u062B\u064A\u0631\u0629 \u0645\u0624\u0642\u062A\u0627\u064B. \u062C\u0631\u0651\u0628 \u0628\u0639\u062F \u0642\u0644\u064A\u0644." });
      return;
    }
    const cfg = getLaunchConfig();
    if (!cfg.waitlistEnabled) {
      res.status(403).json({ ok: false, message: "\u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631 \u0645\u063A\u0644\u0642\u0629 \u062D\u0627\u0644\u064A\u0627\u064B." });
      return;
    }
    const contact = sanitizePlainText(req.body?.contact, 120).toLowerCase();
    const note = sanitizePlainText(req.body?.note, 160);
    const friendCode = normalizeFriendCodeStr(req.body?.friendCode || "");
    const referredByCode = sanitizePlainText(req.body?.referredByCode, 32).replace(/^#+/, "").toUpperCase();
    const rawOrigin = typeof req.body?.origin === "string" ? req.body.origin.trim() : "";
    const baseUrl = rawOrigin && sanitizeAdUrl(rawOrigin) || (process.env.APP_URL || "").trim();
    if (!isValidEmail(contact)) {
      res.status(400).json({
        ok: false,
        message: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0628\u0631\u064A\u062F \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0635\u062D\u064A\u062D (\u0645\u062B\u0644: name@gmail.com) \u0644\u0646\u062A\u0645\u0643\u0646 \u0645\u0646 \u0645\u0631\u0627\u0633\u0644\u062A\u0643 \u0644\u062D\u0638\u0629 \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D."
      });
      return;
    }
    const result = addLaunchWaitlistEntry(contact, note, friendCode, referredByCode);
    if (!result.ok || !result.entry) {
      res.status(400).json(result);
      return;
    }
    const personalCode = result.entry.code || result.linkedCode?.code || "";
    const savedFriendCode = result.entry.friendCode || result.linkedCode?.friendCode || "";
    const position = result.entry.position || listLaunchWaitlist().length;
    const isAlreadyExisting = Boolean(result.message);
    let emailSent = false;
    let emailError = "";
    if (!isAlreadyExisting && cfg.welcomeEmailEnabled !== false && getEmailStatus().configured) {
      const targetStr = (() => {
        try {
          return new Intl.DateTimeFormat("ar-IQ", {
            weekday: "long",
            day: "numeric",
            month: "long",
            hour: "2-digit",
            minute: "2-digit"
          }).format(new Date(cfg.targetAt));
        } catch {
          return "";
        }
      })();
      const refShareCode = savedFriendCode || personalCode;
      const shareUrl = baseUrl && refShareCode && cfg.codesSystemEnabled !== false ? `${baseUrl.replace(/\/+$/, "")}/?ref=${encodeURIComponent(refShareCode)}` : void 0;
      const bodyTemplate = (cfg.welcomeEmailBody || "").trim() || "\u062A\u0645 \u062A\u0633\u062C\u064A\u0644\u0643 \u0628\u0646\u062C\u0627\u062D \u0641\u064A \u0642\u0627\u0626\u0645\u0629 \u0627\u0646\u062A\u0638\u0627\u0631 \u0641\u0636\u0641\u0636. \u0639\u0646\u062F \u0627\u0641\u062A\u062A\u0627\u062D \u0641\u0636\u0641\u0636 \u0633\u064A\u062A\u0645 \u0625\u0631\u0633\u0627\u0644 \u0631\u0633\u0627\u0644\u0629 \u0644\u0643 \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u0628\u0631\u064A\u062F \u0641\u0648\u0631\u0627\u064B.";
      const sent = await sendEmail({
        to: contact,
        subject: (cfg.welcomeEmailSubject || "").trim() || `\u062A\u0645 \u062A\u0633\u062C\u064A\u0644\u0643 \u0641\u064A \u0641\u0636\u0641\u0636!${personalCode && cfg.codesSystemEnabled !== false ? ` \u2014 \u0643\u0648\u062F\u0643: ${personalCode}` : ""}`,
        title: note ? `\u0623\u0647\u0644\u0627\u064B ${note}\u060C \u062A\u0645 \u062A\u0633\u062C\u064A\u0644\u0643 \u0641\u064A \u0641\u0636\u0641\u0636!` : "\u062A\u0645 \u062A\u0633\u062C\u064A\u0644\u0643 \u0628\u0646\u062C\u0627\u062D \u0641\u064A \u0641\u0636\u0641\u0636!",
        bodyLines: [
          ...bodyTemplate.split("\n").map((l) => l.trim()).filter(Boolean),
          `\u0631\u0642\u0645\u0643 \u0641\u064A \u0627\u0644\u062F\u0648\u0631: #${position}`,
          cfg.codesSystemEnabled !== false && personalCode ? `\u0643\u0648\u062F \u0627\u0644\u062A\u0630\u0643\u0631\u0629 \u0648\u0627\u0644\u062F\u062E\u0648\u0644 \u0627\u0644\u062E\u0627\u0635 \u0628\u0643: ${personalCode}` : "",
          cfg.codesSystemEnabled !== false && savedFriendCode ? `\u0643\u0648\u062F\u0643 \u0627\u0644\u0634\u062E\u0635\u064A \u0644\u0644\u0635\u062F\u0627\u0642\u0629 \u0641\u064A \u0641\u0636\u0641\u0636: #${savedFriendCode}` : "",
          targetStr ? `\u0627\u0644\u0645\u0648\u0639\u062F \u0627\u0644\u0645\u062D\u062F\u062F \u0644\u0644\u0627\u0641\u062A\u062A\u0627\u062D: ${targetStr}.` : ""
        ].filter(Boolean),
        ctaText: shareUrl ? "\u0634\u0627\u0631\u0643 \u0631\u0627\u0628\u0637\u0643 \u0645\u0639 \u0623\u0635\u062F\u0642\u0627\u0626\u0643" : cfg.ctaText || void 0,
        ctaUrl: shareUrl || cfg.ctaUrl || void 0
      });
      emailSent = sent.ok;
      if (!sent.ok && sent.error) emailError = sent.error;
      updateWaitlistWelcomeEmailStatus(result.entry.id, emailSent, emailError || void 0);
    } else if (!isAlreadyExisting && cfg.welcomeEmailEnabled !== false && !getEmailStatus().configured) {
      updateWaitlistWelcomeEmailStatus(result.entry.id, false, "\u062E\u062F\u0645\u0629 Resend \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644\u0629 \u0628\u0639\u062F");
    }
    res.json({
      ok: true,
      waitlistCount: listLaunchWaitlist().length,
      emailSent,
      alreadyRegistered: isAlreadyExisting,
      ...result.message ? { message: result.message } : {},
      code: personalCode,
      ...savedFriendCode ? { friendCode: savedFriendCode } : {},
      position,
      unlocked: Boolean(result.linkedCode?.enabled),
      ...emailError ? { emailError } : {}
    });
  });
  app.post("/api/launch/lookup-code", (req, res) => {
    const ipKey = hashIpAddress(extractClientIp(req), getStoreSecret());
    if (!waitlistLimiter.check(`wlk:${ipKey}`).allowed) {
      res.status(429).json({ ok: false, message: "\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0643\u062B\u064A\u0631\u0629 \u0645\u0624\u0642\u062A\u0627\u064B. \u0627\u0646\u062A\u0638\u0631 \u0642\u0644\u064A\u0644\u0627\u064B." });
      return;
    }
    const email = sanitizePlainText(req.body?.email, 120).toLowerCase();
    if (!isValidEmail(email)) {
      res.status(400).json({ ok: false, message: "\u0623\u062F\u062E\u0644 \u0628\u0631\u064A\u062F\u0627\u064B \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u064B \u0635\u0627\u0644\u062D\u0627\u064B \u0644\u0644\u0628\u062D\u062B \u0639\u0646 \u0643\u0648\u062F\u0643." });
      return;
    }
    const found = lookupWaitlistCodeByEmail(email);
    if (!found.found) {
      res.status(404).json({ ok: false, message: "\u0644\u0645 \u0646\u062C\u062F \u0643\u0648\u062F\u0627\u064B \u0645\u0633\u062C\u0644\u0627\u064B \u0644\u0647\u0630\u0627 \u0627\u0644\u0628\u0631\u064A\u062F. \u0633\u062C\u0651\u0644 \u0641\u064A \u0627\u0644\u0642\u0627\u0626\u0645\u0629 \u0623\u0648\u0644\u0627\u064B." });
      return;
    }
    res.json({ ok: true, ...found });
  });
  app.post("/api/launch/redeem-code", (req, res) => {
    const ipKey = hashIpAddress(extractClientIp(req), getStoreSecret());
    if (!waitlistLimiter.check(`wlr:${ipKey}`).allowed) {
      res.status(429).json({ ok: false, message: "\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0643\u062B\u064A\u0631\u0629 \u0645\u0624\u0642\u062A\u0627\u064B. \u062D\u0627\u0648\u0644 \u0628\u0639\u062F \u0642\u0644\u064A\u0644." });
      return;
    }
    const cfg = getLaunchConfig();
    if (!cfg.codesSystemEnabled || !cfg.earlyAccessEnabled) {
      res.status(403).json({ ok: false, message: "\u0646\u0638\u0627\u0645 \u0627\u0644\u0623\u0643\u0648\u0627\u062F \u0648\u0627\u0644\u062F\u062E\u0648\u0644 \u0627\u0644\u0645\u0628\u0643\u0631 \u0645\u062A\u0648\u0642\u0641 \u062D\u0627\u0644\u064A\u0627\u064B." });
      return;
    }
    const rawCode = sanitizePlainText(req.body?.code, 32);
    const existingPass = extractLaunchPassHeader(req);
    const result = redeemLaunchAccessCode(rawCode, existingPass);
    if (!result.ok) {
      res.status(403).json(result);
      return;
    }
    res.json(result);
  });
  app.get("/api/updates", (_req, res) => {
    res.json({ ok: true, updates: listUpdates(false) });
  });
  app.get("/api/ads", (_req, res) => {
    res.json({ ok: true, ...getPublicAds() });
  });
  app.post("/api/ads/:id/click", (req, res) => {
    const ipKey = hashIpAddress(extractClientIp(req), getStoreSecret());
    if (!adTrackLimiter.check(`c:${ipKey}`).allowed) {
      res.status(429).json({ ok: false });
      return;
    }
    const ok = recordAdClick(String(req.params.id || "").slice(0, 64));
    res.json({ ok });
  });
  app.post("/api/ads/:id/impression", (req, res) => {
    const ipKey = hashIpAddress(extractClientIp(req), getStoreSecret());
    if (!adTrackLimiter.check(`i:${ipKey}`).allowed) {
      res.status(429).json({ ok: false });
      return;
    }
    const ok = recordAdImpression(String(req.params.id || "").slice(0, 64));
    res.json({ ok });
  });
  app.post("/api/expat/redeem", async (req, res) => {
    const { ipHash, ipMasked } = getIpIdentity(req);
    const rl = expatRedeemLimiter.check(ipHash);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        message: "\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0643\u062B\u064A\u0631\u0629 \u062C\u062F\u0627\u064B \u0644\u0625\u062F\u062E\u0627\u0644 \u0627\u0644\u0643\u0648\u062F. \u064A\u0631\u062C\u0649 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631 \u0639\u062F\u0629 \u062F\u0642\u0627\u0626\u0642."
      });
      return;
    }
    const rawCode = sanitizePlainText(req.body?.code, 40);
    if (!rawCode) {
      res.status(400).json({ ok: false, message: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0643\u0648\u062F \u0627\u0644\u062F\u0639\u0648\u0629." });
      return;
    }
    const token = redeemInvite(rawCode, ipMasked);
    if (!token) {
      res.status(400).json({ ok: false, message: "\u0643\u0648\u062F \u0627\u0644\u062F\u0639\u0648\u0629 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D \u0623\u0648 \u062A\u0645 \u0627\u0633\u062A\u062E\u062F\u0627\u0645\u0647 \u0645\u0633\u0628\u0642\u0627\u064B." });
      return;
    }
    expatRedeemLimiter.reset(ipHash);
    res.json({
      ok: true,
      expatPassToken: token,
      access: {
        allowed: true,
        countryCode: "IQ",
        countryName: "\u062A\u0635\u0631\u064A\u062D \u0645\u063A\u062A\u0631\u0628",
        city: "",
        ipMasked,
        isProxy: false,
        isHosting: false,
        reason: "EXPAT_PASS",
        onlineCount: getOnlineCount(),
        activeRooms: rooms.size
      }
    });
  });
  function resolveAuthUser(body, requireSignedToken) {
    const tokenUid = verifyUserToken(body?.userToken);
    if (tokenUid) {
      return { userId: tokenUid, userToken: String(body.userToken) };
    }
    if (requireSignedToken) return null;
    const rawUuid = typeof body?.userUuid === "string" ? body.userUuid.trim() : "";
    if (isValidUserId(rawUuid)) {
      const existing = getUser(rawUuid);
      if (existing) {
        return null;
      }
      return { userId: rawUuid, userToken: signUserToken(rawUuid) };
    }
    return null;
  }
  app.get("/api/vents", (req, res) => {
    const tokenParam = typeof req.headers["x-user-token"] === "string" ? req.headers["x-user-token"] : "";
    const viewerUid = verifyUserToken(tokenParam);
    const secCfg = getSecurityConfig();
    res.json({
      ok: true,
      enabled: secCfg.ventWallEnabled,
      vents: listPublicVents(viewerUid),
      onlineCount: getOnlineCount(),
      activeRooms: rooms.size
    });
  });
  app.post("/api/vents", (req, res) => {
    const secCfg = getSecurityConfig();
    if (!secCfg.ventWallEnabled) {
      res.status(403).json({ ok: false, message: "\u062D\u0627\u0626\u0637 \u0627\u0644\u0641\u0636\u0641\u0636\u0629 \u0645\u062A\u0648\u0642\u0641 \u0645\u0624\u0642\u062A\u0627\u064B." });
      return;
    }
    const { ipHash, ipMasked } = getIpIdentity(req);
    if (isIpHashBlocked(ipHash)) {
      res.status(403).json({ ok: false, message: "\u063A\u064A\u0631 \u0645\u0633\u0645\u0648\u062D \u0628\u0627\u0644\u0646\u0634\u0631 \u0645\u0646 \u0647\u0630\u0647 \u0627\u0644\u0634\u0628\u0643\u0629." });
      return;
    }
    const auth = resolveAuthUser(req.body || {}, false);
    if (!auth) {
      res.status(401).json({ ok: false, message: "\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0635\u0641\u062D\u0629 \u0644\u062A\u0623\u0643\u064A\u062F \u062C\u0644\u0633\u062A\u0643 \u0642\u0628\u0644 \u0627\u0644\u0646\u0634\u0631." });
      return;
    }
    const stored = getOrCreateUser(auth.userId);
    if (stored.banned) {
      res.status(403).json({ ok: false, message: "\u062D\u0633\u0627\u0628\u0643 \u0645\u062D\u0638\u0648\u0631 \u0645\u0646 \u0627\u0644\u0646\u0634\u0631." });
      return;
    }
    const rl = ventPostLimiter.check(`${ipHash}:${auth.userId}`);
    if (!rl.allowed) {
      res.status(429).json({
        ok: false,
        message: "\u064A\u0645\u0643\u0646\u0643 \u0646\u0634\u0631 3 \u0641\u0636\u0641\u0636\u0627\u062A \u0643\u0644 10 \u062F\u0642\u0627\u0626\u0642 \u0641\u0642\u0637. \u062E\u0630 \u0646\u0641\u0633\u0627\u064B \u0639\u0645\u064A\u0642\u0627\u064B \u0648\u062D\u0627\u0648\u0644 \u0644\u0627\u062D\u0642\u0627\u064B."
      });
      return;
    }
    const text = sanitizePlainText(req.body?.text, 260);
    const rawMood = sanitizePlainText(req.body?.mood, 32);
    const mood = rawMood || "\u0641\u0636\u0641\u0636\u0629 \u0645\u0641\u062A\u0648\u062D\u0629";
    if (text.length < 4) {
      res.status(400).json({ ok: false, message: "\u0627\u0643\u062A\u0628 \u0641\u0636\u0641\u0636\u062A\u0643 \u0628\u0643\u0644\u0645\u0627\u062A \u0648\u0627\u0636\u062D\u0629 (4 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644)." });
      return;
    }
    const mod = checkMessageModeration(text, getModerationPolicy());
    if (!mod.allowed) {
      if (!mod.supportNotice) {
        logSecurityEvent({
          type: "MODERATION_BLOCK",
          severity: mod.severity === "high" ? "high" : "warn",
          summary: `\u062D\u062C\u0628 \u0645\u0646\u0634\u0648\u0631 \u0641\u0636\u0641\u0636\u0629 (${mod.category}) \u0645\u0646 #${stored.shortCode}`,
          actorShortCode: stored.shortCode,
          ipMasked
        });
      }
      res.status(400).json({
        ok: false,
        message: mod.reason || "\u062A\u0645 \u062D\u062C\u0628 \u0627\u0644\u0645\u0646\u0634\u0648\u0631 \u0644\u0645\u062E\u0627\u0644\u0641\u062A\u0647 \u0642\u0648\u0627\u0639\u062F \u0627\u0644\u062D\u0645\u0627\u064A\u0629.",
        supportNotice: Boolean(mod.supportNotice)
      });
      return;
    }
    const post = createVentPost({
      authorUserId: stored.userId,
      authorShortCode: stored.shortCode,
      mood,
      text
    });
    res.json({
      ok: true,
      userToken: auth.userToken,
      vent: {
        id: post.id,
        authorShortCode: post.authorShortCode,
        mood: post.mood,
        text: post.text,
        hearts: post.hearts,
        heartedByMe: false,
        createdAt: post.createdAt
      }
    });
  });
  app.post("/api/vents/:id/heart", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, false);
    if (!auth) {
      res.status(401).json({ ok: false, message: "\u062C\u0644\u0633\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
      return;
    }
    if (!reactionLimiter.check(auth.userId).allowed) {
      res.status(429).json({ ok: false, message: "\u0639\u062F\u062F \u0627\u0644\u062A\u0641\u0627\u0639\u0644\u0627\u062A \u0645\u0631\u062A\u0641\u0639. \u0627\u0646\u062A\u0638\u0631 \u0644\u062D\u0638\u0627\u062A." });
      return;
    }
    const ventId = sanitizePlainText(req.params.id, 60);
    const updated = toggleHeartVent(ventId, auth.userId);
    if (!updated) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0645\u0646\u0634\u0648\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    res.json({ ok: true, vent: updated, userToken: auth.userToken });
  });
  app.get("/api/profile/me", (req, res) => {
    const tokenParam = typeof req.headers["x-user-token"] === "string" ? req.headers["x-user-token"] : "";
    const uid = verifyUserToken(tokenParam);
    if (!uid) {
      res.status(401).json({ ok: false, message: "\u062C\u0644\u0633\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
      return;
    }
    const u = getOrCreateUser(uid);
    res.json({
      ok: true,
      profile: {
        userId: u.userId,
        shortCode: u.shortCode,
        staffRole: u.staffRole || null,
        badge: u.badge || null,
        bio: u.bio || "",
        displayName: u.displayName || "",
        secretMode: Boolean(u.secretMode),
        trustScore: u.reputation,
        gratitudeCount: u.gratitudeCount || 0,
        invitesCount: u.invitesCount || 0
      }
    });
  });
  app.post("/api/profile/bio", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    if (!auth) {
      res.status(401).json({ ok: false, message: "\u062C\u0644\u0633\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
      return;
    }
    const rawBio = sanitizePlainText(req.body?.bio, 90);
    if (rawBio) {
      const mod = checkMessageModeration(rawBio, getModerationPolicy());
      if (!mod.allowed) {
        res.status(400).json({ ok: false, message: mod.reason || "\u0627\u0644\u062D\u0627\u0644\u0629 \u0627\u0644\u064A\u0648\u0645\u064A\u0629 \u062A\u062D\u062A\u0648\u064A \u0643\u0644\u0645\u0627\u062A \u0645\u062E\u0627\u0644\u0641\u0629." });
        return;
      }
    }
    const saved = setUserBio(auth.userId, rawBio);
    res.json({ ok: true, bio: saved });
  });
  app.post("/api/profile/settings", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    if (!auth) {
      res.status(401).json({ ok: false, message: "\u062C\u0644\u0633\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
      return;
    }
    const patch = {};
    if (typeof req.body?.displayName === "string") {
      const cleanName = sanitizePlainText(req.body.displayName, 22);
      if (cleanName) {
        const mod = checkMessageModeration(cleanName, getModerationPolicy());
        if (!mod.allowed) {
          res.status(400).json({ ok: false, message: "\u0627\u0644\u0627\u0633\u0645 \u0627\u0644\u0645\u062E\u062A\u0627\u0631 \u064A\u062D\u062A\u0648\u064A \u0643\u0644\u0645\u0627\u062A \u063A\u064A\u0631 \u0645\u0633\u0645\u0648\u062D \u0628\u0647\u0627." });
          return;
        }
      }
      patch.displayName = cleanName;
    }
    if (typeof req.body?.secretMode === "boolean") {
      patch.secretMode = req.body.secretMode;
    }
    const updated = setUserProfileSettings(auth.userId, patch);
    sendToUser(auth.userId, {
      type: "profile:updated",
      displayName: updated.displayName,
      secretMode: updated.secretMode
    });
    res.json({ ok: true, ...updated });
  });
  app.post("/api/referral", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, false);
    if (!auth) {
      res.status(401).json({ ok: false });
      return;
    }
    const refCode = sanitizePlainText(req.body?.ref, 12).replace(/^#/, "");
    const credited = recordReferral(refCode, auth.userId);
    res.json({ ok: true, credited });
  });
  app.post("/api/friends/request-by-code", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    if (!auth) {
      res.status(401).json({ ok: false, message: "\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0635\u0641\u062D\u0629 \u0644\u062A\u0623\u0643\u064A\u062F \u062C\u0644\u0633\u062A\u0643." });
      return;
    }
    const rl = friendCodeLimiter.check(auth.userId);
    if (!rl.allowed) {
      res.status(429).json({ ok: false, message: "\u0623\u0631\u0633\u0644\u062A \u0637\u0644\u0628\u0627\u062A \u0635\u062F\u0627\u0642\u0629 \u0643\u062B\u064A\u0631\u0629 \u0645\u0624\u062E\u0631\u0627\u064B. \u062D\u0627\u0648\u0644 \u0628\u0639\u062F \u062F\u0642\u0627\u0626\u0642." });
      return;
    }
    const sender = getOrCreateUser(auth.userId);
    if (sender.banned) {
      res.status(403).json({ ok: false, message: "\u062D\u0633\u0627\u0628\u0643 \u0645\u062D\u0638\u0648\u0631 \u0645\u0646 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0637\u0644\u0628\u0627\u062A." });
      return;
    }
    if (getActiveTempBan(sender.userId).active) {
      res.status(403).json({ ok: false, message: "\u062D\u0633\u0627\u0628\u0643 \u062A\u062D\u062A \u062D\u0638\u0631 \u0645\u0624\u0642\u062A \u062D\u0627\u0644\u064A\u0627\u064B." });
      return;
    }
    const rawCode = sanitizePlainText(req.body?.shortCode, 12);
    const target = findUserByShortCode(rawCode);
    if (!target) {
      res.status(404).json({ ok: false, message: "\u0644\u0645 \u0646\u0639\u062B\u0631 \u0639\u0644\u0649 \u0645\u0633\u062A\u062E\u062F\u0645 \u0628\u0647\u0630\u0627 \u0627\u0644\u0645\u0639\u0631\u0641 (#XXXX)." });
      return;
    }
    if (target.userId === sender.userId) {
      res.status(400).json({ ok: false, message: "\u0644\u0627 \u064A\u0645\u0643\u0646\u0643 \u0625\u0636\u0627\u0641\u0629 \u0646\u0641\u0633\u0643!" });
      return;
    }
    if (target.banned) {
      res.status(400).json({ ok: false, message: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u0625\u0631\u0633\u0627\u0644 \u0637\u0644\u0628 \u0644\u0647\u0630\u0627 \u0627\u0644\u062D\u0633\u0627\u0628." });
      return;
    }
    if (areFriends(sender.userId, target.userId)) {
      res.json({ ok: true, alreadyFriends: true, message: "\u0623\u0646\u062A\u0645\u0627 \u0623\u0635\u062F\u0642\u0627\u0621 \u0628\u0627\u0644\u0641\u0639\u0644!" });
      return;
    }
    addPendingFriendRequest(target.userId, sender.userId, sender.gender);
    sendToUser(target.userId, {
      type: "friend:request_received",
      fromUserId: sender.userId,
      fromShortCode: sender.shortCode,
      fromGender: sender.gender,
      fromBadge: sender.badge || null,
      fromStaffRole: sender.staffRole || null,
      fromBio: sender.bio || ""
    });
    sendToUser(target.userId, {
      type: "friend:list",
      ...getFriendsSnapshot(target.userId, isUserOnline)
    });
    res.json({
      ok: true,
      message: `\u062A\u0645 \u0625\u0631\u0633\u0627\u0644 \u0637\u0644\u0628 \u0635\u062F\u0627\u0642\u0629 \u0625\u0644\u0649 #${target.shortCode}.`,
      targetShortCode: target.shortCode
    });
  });
  app.post("/api/ai/harmony", async (req, res) => {
    const auth = resolveAuthUser(req.body || {}, false);
    if (!auth) {
      res.status(401).json({ ok: false, message: "\u064A\u0631\u062C\u0649 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0635\u0641\u062D\u0629 \u0644\u062A\u0623\u0643\u064A\u062F \u062C\u0644\u0633\u062A\u0643." });
      return;
    }
    const rl = aiLimiter.check(auth.userId);
    if (!rl.allowed) {
      res.status(429).json({ ok: false, message: "\u062A\u0645 \u0628\u0644\u0648\u063A \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0624\u0642\u062A \u0644\u062A\u062D\u0644\u064A\u0644\u0627\u062A \u0627\u0644\u062A\u0646\u0627\u063A\u0645. \u0627\u0646\u062A\u0638\u0631 \u062F\u0642\u064A\u0642\u0629." });
      return;
    }
    const selfUser = getOrCreateUser(auth.userId);
    const friendUserId = typeof req.body?.friendUserId === "string" ? req.body.friendUserId.trim() : "";
    const clientInterests = Array.isArray(req.body?.interests) ? req.body.interests.map((x) => sanitizePlainText(x, 30)).filter(Boolean).slice(0, 6) : [];
    let partnerUser = friendUserId && isValidUserId(friendUserId) && areFriends(auth.userId, friendUserId) ? getUser(friendUserId) : void 0;
    let activeRoom;
    let partnerSess;
    if (!partnerUser) {
      const cset = userToClients.get(auth.userId);
      if (cset) {
        for (const cid of cset) {
          const s = sessions.get(cid);
          if (s?.roomId) {
            const rm = rooms.get(s.roomId);
            if (rm) {
              activeRoom = rm;
              const pid = getPartnerClientId(rm, cid);
              partnerSess = sessions.get(pid);
              if (partnerSess) partnerUser = getUser(partnerSess.userId);
              break;
            }
          }
        }
      }
    }
    if (!partnerUser) {
      res.status(404).json({ ok: false, message: "\u0644\u0627 \u064A\u0648\u062C\u062F \u0634\u0631\u064A\u0643 \u0645\u062D\u0627\u062F\u062B\u0629 \u0623\u0648 \u0635\u062F\u064A\u0642 \u0645\u062D\u062F\u062F \u0644\u0644\u062A\u062D\u0644\u064A\u0644." });
      return;
    }
    const recentSnippet = activeRoom ? activeRoom.transcript.slice(-10).map((t) => `${t.senderUserId === auth.userId ? "\u0623" : "\u0628"}: ${t.text}`) : getDmHistory(auth.userId, partnerUser.userId).slice(-10).map((m) => `${m.senderId === auth.userId ? "\u0623" : "\u0628"}: ${m.text}`);
    try {
      const result = await analyzeHarmony({
        personA: {
          role: ROLE_LABELS[selfUser.role || "chat"] || "\u0633\u0648\u0627\u0644\u0641 \u0639\u0627\u0645\u0629",
          moods: clientInterests,
          bio: selfUser.bio,
          trustScore: selfUser.reputation
        },
        personB: {
          role: ROLE_LABELS[partnerSess?.role || partnerUser.role || "chat"] || "\u0633\u0648\u0627\u0644\u0641 \u0639\u0627\u0645\u0629",
          moods: partnerSess?.interests || [],
          bio: partnerUser.bio,
          trustScore: partnerUser.reputation
        },
        recentSnippet,
        contextLabel: activeRoom ? "\u062C\u0644\u0633\u0629 \u0641\u0636\u0641\u0636\u0629 \u0645\u0628\u0627\u0634\u0631\u0629 \u0627\u0644\u0622\u0646" : "\u0635\u062F\u0627\u0642\u0629 \u0645\u0633\u062A\u0645\u0631\u0629 \u0641\u064A \u0641\u0636\u0641\u0636"
      });
      if (activeRoom && req.body?.share === true) {
        sendToClient(activeRoom.clients[0], { type: "ai:harmony_result", result, sharedBy: selfUser.shortCode });
        sendToClient(activeRoom.clients[1], { type: "ai:harmony_result", result, sharedBy: selfUser.shortCode });
      }
      res.json({ ok: true, harmony: result, userToken: auth.userToken });
    } catch (err) {
      const e = err;
      res.status(e.status || 502).json({ ok: false, message: e.message || "\u062A\u0639\u0630\u0631 \u062A\u062D\u0644\u064A\u0644 \u0627\u0644\u062A\u0646\u0627\u063A\u0645." });
    }
  });
  app.post("/api/ai/spark", async (req, res) => {
    const auth = resolveAuthUser(req.body || {}, false);
    if (!auth) {
      res.status(401).json({ ok: false, message: "\u062C\u0644\u0633\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
      return;
    }
    const rl = aiLimiter.check(auth.userId);
    if (!rl.allowed) {
      res.status(429).json({ ok: false, message: "\u062D\u0627\u0648\u0644 \u0645\u0631\u0629 \u0623\u062E\u0631\u0649 \u0628\u0639\u062F \u062F\u0642\u064A\u0642\u0629." });
      return;
    }
    const category = sanitizePlainText(req.body?.category, 32) || "\u0639\u0645\u064A\u0642 \u0648\u0647\u0627\u062F\u0626";
    const moods = Array.isArray(req.body?.moods) ? req.body.moods.map((m) => sanitizePlainText(m, 30)).filter(Boolean).slice(0, 5) : [];
    let recentSnippet = [];
    const cset = userToClients.get(auth.userId);
    if (cset) {
      for (const cid of cset) {
        const s = sessions.get(cid);
        if (s?.roomId) {
          const rm = rooms.get(s.roomId);
          if (rm) {
            recentSnippet = rm.transcript.slice(-6).map((t) => t.text);
            break;
          }
        }
      }
    }
    try {
      const spark = await generateSmartSpark({ category, moods, recentSnippet });
      res.json({ ok: true, spark, userToken: auth.userToken });
    } catch (err) {
      const e = err;
      res.status(e.status || 502).json({ ok: false, message: e.message || "\u062A\u0639\u0630\u0631 \u062A\u0648\u0644\u064A\u062F \u0627\u0644\u0633\u0624\u0627\u0644." });
    }
  });
  app.post("/api/ai/reflect", async (req, res) => {
    const auth = resolveAuthUser(req.body || {}, false);
    if (!auth) {
      res.status(401).json({ ok: false, message: "\u062C\u0644\u0633\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
      return;
    }
    const rl = aiLimiter.check(auth.userId);
    if (!rl.allowed) {
      res.status(429).json({ ok: false, message: "\u0627\u0646\u062A\u0638\u0631 \u062F\u0642\u064A\u0642\u0629 \u0642\u0628\u0644 \u0637\u0644\u0628 \u0627\u0646\u0639\u0643\u0627\u0633 \u062C\u062F\u064A\u062F." });
      return;
    }
    const text = sanitizePlainText(req.body?.text, 500);
    if (text.length < 8) {
      res.status(400).json({ ok: false, message: "\u0627\u0643\u062A\u0628 \u0628\u0636\u0639 \u0643\u0644\u0645\u0627\u062A \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0644\u062A\u0644\u0642\u064A \u0627\u0644\u0627\u0646\u0639\u0643\u0627\u0633 \u0627\u0644\u0647\u0627\u062F\u0626." });
      return;
    }
    try {
      const result = await generateVentReflection(text);
      res.json({ ok: true, result, userToken: auth.userToken });
    } catch (err) {
      const e = err;
      res.status(e.status || 502).json({ ok: false, message: e.message || "\u062A\u0639\u0630\u0631 \u062A\u0648\u0644\u064A\u062F \u0627\u0644\u0631\u062F." });
    }
  });
  app.get("/api/admin/status", (_req, res) => {
    res.json(getAdminStatus());
  });
  app.post("/api/admin/setup", (req, res) => {
    const { ipHash, ipMasked } = getIpIdentity(req);
    const lock = adminLoginLimiter.isBlocked(ipHash);
    if (lock.blocked) {
      res.status(429).json({ ok: false, message: "\u062A\u0645 \u062A\u0639\u0644\u064A\u0642 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0645\u0624\u0642\u062A\u0627\u064B \u0644\u0623\u0633\u0628\u0627\u0628 \u0623\u0645\u0646\u064A\u0629." });
      return;
    }
    const password = typeof req.body?.password === "string" ? req.body.password.trim() : "";
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ ok: false, message: "\u064A\u062C\u0628 \u0623\u0646 \u062A\u062A\u0643\u0648\u0646 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0645\u0646 8 \u0623\u062D\u0631\u0641 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644." });
      return;
    }
    if (getAdminStatus().configured) {
      res.status(409).json({ ok: false, message: "\u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0627\u0644\u0645\u062F\u064A\u0631 \u0645\u0639\u0631\u0651\u0641\u0629 \u0645\u0633\u0628\u0642\u0627\u064B." });
      return;
    }
    setupAdminPassword(password);
    logSecurityEvent({
      type: "CONFIG_UPDATED",
      severity: "info",
      summary: "\u062A\u0645 \u0625\u0639\u062F\u0627\u062F \u0643\u0644\u0645\u0629 \u0645\u0631\u0648\u0631 \u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639 \u0627\u0644\u0623\u0648\u0644\u064A\u0629",
      ipMasked
    });
    res.json({
      ok: true,
      token: signAdminToken({ staffRole: "owner", label: "\u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639" }),
      staff: { staffRole: "owner", userId: null, shortCode: null, label: "\u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639" }
    });
  });
  app.post("/api/admin/login", (req, res) => {
    const { ipHash, ipMasked } = getIpIdentity(req);
    const lock = adminLoginLimiter.isBlocked(ipHash);
    if (lock.blocked) {
      res.status(429).json({
        ok: false,
        message: `\u062A\u0645 \u0642\u0641\u0644 \u062A\u0633\u062C\u064A\u0644 \u0627\u0644\u062F\u062E\u0648\u0644 \u0645\u0624\u0642\u062A\u0627\u064B \u0628\u0633\u0628\u0628 \u0645\u062D\u0627\u0648\u0644\u0627\u062A \u062E\u0627\u0637\u0626\u0629. \u062D\u0627\u0648\u0644 \u0628\u0639\u062F ${lock.retryAfterSec} \u062B\u0627\u0646\u064A\u0629.`
      });
      return;
    }
    const password = typeof req.body?.password === "string" ? req.body.password.trim() : "";
    const staff = password ? verifyStaffLogin(password) : null;
    if (!staff) {
      const rl = adminLoginLimiter.check(ipHash);
      logSecurityEvent({
        type: rl.allowed ? "ADMIN_LOGIN_FAILED" : "ADMIN_LOCKOUT",
        severity: rl.allowed ? "warn" : "high",
        summary: rl.allowed ? "\u0645\u062D\u0627\u0648\u0644\u0629 \u062F\u062E\u0648\u0644 \u0641\u0627\u0634\u0644\u0629 \u0644\u0644\u0648\u062D\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629" : "\u0642\u0641\u0644 \u0623\u0645\u0646\u064A \u0645\u0624\u0642\u062A \u0628\u0633\u0628\u0628 \u0645\u062D\u0627\u0648\u0644\u0627\u062A \u062F\u062E\u0648\u0644 \u0641\u0627\u0634\u0644\u0629 \u0645\u062A\u0643\u0631\u0631\u0629",
        ipMasked
      });
      res.status(rl.allowed ? 401 : 429).json({
        ok: false,
        message: rl.allowed ? "\u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u063A\u064A\u0631 \u0635\u062D\u064A\u062D\u0629." : "\u062A\u0645 \u0642\u0641\u0644 \u0627\u0644\u0645\u062D\u0627\u0648\u0644\u0627\u062A \u0645\u0624\u0642\u062A\u0627\u064B \u0644\u062D\u0645\u0627\u064A\u0629 \u0644\u0648\u062D\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629."
      });
      return;
    }
    adminLoginLimiter.reset(ipHash);
    res.json({
      ok: true,
      token: signAdminToken(staff),
      staff
    });
  });
  const requireAdmin = (req, res, next) => {
    const parsed = parseAdminToken(req.headers.authorization);
    if (!parsed) {
      res.status(401).json({ ok: false, message: "\u0627\u0646\u062A\u0647\u062A \u062C\u0644\u0633\u0629 \u0627\u0644\u062F\u062E\u0648\u0644. \u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0645\u062C\u062F\u062F\u0627\u064B." });
      return;
    }
    req.staffSession = parsed;
    next();
  };
  const requireOwner = (req, res, next) => {
    const parsed = parseAdminToken(req.headers.authorization);
    if (!parsed) {
      res.status(401).json({ ok: false, message: "\u0627\u0646\u062A\u0647\u062A \u062C\u0644\u0633\u0629 \u0627\u0644\u062F\u062E\u0648\u0644." });
      return;
    }
    if (parsed.staffRole !== "owner") {
      res.status(403).json({ ok: false, message: "\u0647\u0630\u0647 \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629 \u0645\u062E\u0635\u0635\u0629 \u0644\u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639 \u0641\u0642\u0637." });
      return;
    }
    req.staffSession = parsed;
    next();
  };
  const requirePerm = (perm) => {
    return (req, res, next) => {
      const parsed = parseAdminToken(req.headers.authorization);
      if (!parsed) {
        res.status(401).json({ ok: false, message: "\u0627\u0646\u062A\u0647\u062A \u062C\u0644\u0633\u0629 \u0627\u0644\u062F\u062E\u0648\u0644. \u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0643\u0644\u0645\u0629 \u0627\u0644\u0645\u0631\u0648\u0631 \u0645\u062C\u062F\u062F\u0627\u064B." });
        return;
      }
      if (parsed.staffRole !== "owner" && !parsed.permissions?.[perm]) {
        res.status(403).json({ ok: false, message: "\u0644\u064A\u0633 \u0644\u062F\u064A\u0643 \u0635\u0644\u0627\u062D\u064A\u0629 \u062A\u0646\u0641\u064A\u0630 \u0647\u0630\u0627 \u0627\u0644\u0625\u062C\u0631\u0627\u0621." });
        return;
      }
      req.staffSession = parsed;
      next();
    };
  };
  app.get("/api/admin/me", requireAdmin, (req, res) => {
    const s = req.staffSession;
    res.json({
      ok: true,
      staff: {
        staffRole: s.staffRole,
        userId: s.userId,
        shortCode: s.shortCode,
        label: s.label,
        permissions: s.staffRole === "owner" ? { ...OWNER_PERMISSIONS } : s.permissions
      },
      ownerUserId: getOwnerUserId()
    });
  });
  app.post("/api/admin/owner/claim", requireOwner, (req, res) => {
    const rawUserId = typeof req.body?.userId === "string" ? req.body.userId.trim() : "";
    const userToken = typeof req.body?.userToken === "string" ? req.body.userToken : "";
    const verifiedUid = verifyUserToken(userToken);
    if (userToken && !verifiedUid) {
      res.status(401).json({ ok: false, message: "\u0631\u0645\u0632 \u062C\u0644\u0633\u0629 \u0627\u0644\u062D\u0633\u0627\u0628 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
      return;
    }
    const targetId = verifiedUid || (isValidUserId(rawUserId) ? rawUserId : "");
    if (!targetId) {
      res.status(400).json({ ok: false, message: "\u0645\u0639\u0631\u0651\u0641 \u0627\u0644\u062D\u0633\u0627\u0628 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
      return;
    }
    const result = claimOwnerAccount(targetId);
    if (!result.ok || !result.owner) {
      res.status(result.locked ? 403 : 400).json({
        ok: false,
        locked: Boolean(result.locked),
        message: result.message || "\u062A\u0639\u0630\u0631 \u0631\u0628\u0637 \u0627\u0644\u062D\u0633\u0627\u0628."
      });
      return;
    }
    const owner = result.owner;
    sendToUser(owner.userId, {
      type: "profile:updated",
      badge: owner.badge,
      staffRole: "owner"
    });
    broadcastOnlineCount();
    res.json({
      ok: true,
      ownerUserId: owner.userId,
      shortCode: owner.shortCode,
      badge: owner.badge,
      token: signAdminToken({
        staffRole: "owner",
        userId: owner.userId,
        shortCode: owner.shortCode,
        label: "\u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639",
        permissions: { ...OWNER_PERMISSIONS }
      })
    });
  });
  app.post("/api/admin/owner/transfer", requireOwner, (req, res) => {
    const targetRaw = sanitizePlainText(req.body?.targetUserId ?? req.body?.target, 80);
    if (!targetRaw) {
      res.status(400).json({ ok: false, message: "\u0623\u062F\u062E\u0644 \u0645\u0639\u0631\u0651\u0641 \u0623\u0648 \u0643\u0648\u062F \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0627\u0644\u062C\u062F\u064A\u062F." });
      return;
    }
    const result = transferOwnerAccount(targetRaw);
    if (!result.ok || !result.newOwner) {
      res.status(400).json({ ok: false, message: result.message || "\u062A\u0639\u0630\u0631 \u0646\u0642\u0644 \u0627\u0644\u0645\u0644\u0643\u064A\u0629." });
      return;
    }
    if (result.oldOwnerId) {
      sendToUser(result.oldOwnerId, {
        type: "profile:updated",
        badge: getUser(result.oldOwnerId)?.badge || null,
        staffRole: null
      });
    }
    sendToUser(result.newOwner.userId, {
      type: "profile:updated",
      badge: result.newOwner.badge,
      staffRole: "owner"
    });
    res.json({
      ok: true,
      ownerUserId: result.newOwner.userId,
      shortCode: result.newOwner.shortCode
    });
  });
  app.get("/api/admin/staff", requireOwner, (_req, res) => {
    res.json({ ok: true, staff: listDelegatedAdmins(), ownerUserId: getOwnerUserId() });
  });
  app.post("/api/admin/staff", requireOwner, (req, res) => {
    const userId = sanitizePlainText(req.body?.userId, 80);
    const password = typeof req.body?.password === "string" ? req.body.password.trim() : "";
    const label = sanitizePlainText(req.body?.label, 32);
    const permissions = req.body?.permissions && typeof req.body.permissions === "object" ? req.body.permissions : void 0;
    if (!userId) {
      res.status(400).json({ ok: false, message: "\u0627\u062E\u062A\u0631 \u0645\u0633\u062A\u062E\u062F\u0645\u0627\u064B \u0623\u0648 \u0623\u062F\u062E\u0644 \u0643\u0648\u062F\u0647 (#XXXX)." });
      return;
    }
    const result = grantAdminToUser({ userId, password, label, permissions });
    if (!result.ok || !result.admin) {
      res.status(400).json(result);
      return;
    }
    const promoted = getUser(result.admin.userId);
    sendToUser(result.admin.userId, {
      type: "profile:updated",
      badge: promoted?.badge || null,
      staffRole: "admin"
    });
    res.json({ ok: true, admin: result.admin, staff: listDelegatedAdmins() });
  });
  app.put("/api/admin/staff/:userId", requireOwner, (req, res) => {
    const targetId = String(req.params.userId ?? "").trim();
    const password = typeof req.body?.password === "string" ? req.body.password.trim() : void 0;
    const label = typeof req.body?.label === "string" ? sanitizePlainText(req.body.label, 32) : void 0;
    const permissions = req.body?.permissions && typeof req.body.permissions === "object" ? req.body.permissions : void 0;
    const result = updateDelegatedAdmin({ userId: targetId, password, label, permissions });
    if (!result.ok || !result.admin) {
      res.status(400).json(result);
      return;
    }
    const u = getUser(targetId);
    sendToUser(targetId, {
      type: "profile:updated",
      badge: u?.badge || null,
      staffRole: "admin"
    });
    res.json({ ok: true, admin: result.admin, staff: listDelegatedAdmins() });
  });
  app.delete("/api/admin/staff/:userId", requireOwner, (req, res) => {
    const targetId = String(req.params.userId ?? "").trim();
    const ok = revokeAdminFromUser(targetId);
    if (!ok) {
      res.status(400).json({ ok: false, message: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u0633\u062D\u0628 \u0627\u0644\u0635\u0644\u0627\u062D\u064A\u0629 \u0645\u0646 \u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639." });
      return;
    }
    sendToUser(targetId, {
      type: "profile:updated",
      badge: getUser(targetId)?.badge || null,
      staffRole: null
    });
    res.json({ ok: true, staff: listDelegatedAdmins() });
  });
  app.patch("/api/admin/users/:userId/badge", requirePerm("badges"), (req, res) => {
    const s = req.staffSession;
    const targetId = String(req.params.userId ?? "").trim();
    const target = getUser(targetId);
    if (!target) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    if (s.staffRole !== "owner" && target.staffRole === "owner") {
      res.status(403).json({ ok: false, message: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0639\u062F\u064A\u0644 \u0648\u062F\u062C\u062A \u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639." });
      return;
    }
    const rawBadge = req.body?.badge;
    if (rawBadge === null) {
      setUserBadge(targetId, null);
      res.json({ ok: true, badge: null });
      return;
    }
    const normalized = normalizeUserBadge(rawBadge, s.staffRole === "owner");
    if (!normalized) {
      res.status(400).json({ ok: false, message: "\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0648\u062F\u062C\u062A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 \u0623\u0648 \u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0628\u0647\u0627." });
      return;
    }
    setUserBadge(targetId, normalized);
    sendToUser(targetId, {
      type: "profile:updated",
      badge: normalized,
      staffRole: target.staffRole || null
    });
    res.json({ ok: true, badge: normalized });
  });
  app.post("/api/admin/users/:userId/temp-ban", requirePerm("bans"), (req, res) => {
    const s = req.staffSession;
    const targetId = String(req.params.userId ?? "").trim();
    const target = getUser(targetId);
    if (!target) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    if (s.staffRole !== "owner" && target.staffRole === "owner") {
      res.status(403).json({ ok: false, message: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062D\u0638\u0631 \u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639." });
      return;
    }
    const minutes = Number(req.body?.minutes ?? 15);
    const reason = sanitizePlainText(req.body?.reason, 140) || "\u062D\u0638\u0631 \u0645\u0624\u0642\u062A \u0645\u0646 \u0627\u0644\u0625\u062F\u0627\u0631\u0629";
    const result = setUserTempBan(targetId, minutes, reason);
    if (!result) {
      res.status(404).json({ ok: false });
      return;
    }
    if (minutes > 0) {
      const clientSet = userToClients.get(targetId);
      if (clientSet) {
        for (const cid of [...clientSet]) {
          endChatForClient(cid, "bye");
          sendToClient(cid, {
            type: "session:temp_banned",
            until: result.until,
            remainingSec: result.remainingSec,
            reason: result.reason
          });
        }
      }
    }
    res.json({ ok: true, ...result });
  });
  app.post("/api/admin/announcement", requirePerm("announcements"), (req, res) => {
    const s = req.staffSession;
    const text = sanitizePlainText(req.body?.text, 160);
    const announcement = setAnnouncement(text, s.shortCode);
    const payload = JSON.stringify({ type: "site:announcement", announcement });
    for (const sess of sessions.values()) {
      if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
        try {
          sess.ws.send(payload);
        } catch {
        }
      }
    }
    res.json({ ok: true, announcement });
  });
  const broadcastAdsUpdate = () => {
    const payload = JSON.stringify({ type: "site:ads", ads: getPublicAds() });
    for (const sess of sessions.values()) {
      if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
        try {
          sess.ws.send(payload);
        } catch {
        }
      }
    }
  };
  app.get("/api/admin/ads", requirePerm("ads"), (_req, res) => {
    res.json({ ok: true, ...getAdsConfig() });
  });
  app.patch("/api/admin/ads/settings", requirePerm("ads"), (req, res) => {
    const updated = updateAdsSettings({
      masterEnabled: typeof req.body?.masterEnabled === "boolean" ? req.body.masterEnabled : void 0,
      rotateSeconds: typeof req.body?.rotateSeconds === "number" ? req.body.rotateSeconds : void 0
    });
    broadcastAdsUpdate();
    res.json({ ok: true, ...updated });
  });
  app.post("/api/admin/ads", requirePerm("ads"), (req, res) => {
    const rawCtaUrl = typeof req.body?.ctaUrl === "string" ? req.body.ctaUrl.trim() : "";
    if (rawCtaUrl && !sanitizeAdUrl(rawCtaUrl)) {
      res.status(400).json({ ok: false, message: "\u0631\u0627\u0628\u0637 \u0627\u0644\u0632\u0631 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0628\u062F\u0623 \u0628\u0640 https:// \u0623\u0648 http://" });
      return;
    }
    const rawImgUrl = typeof req.body?.imageUrl === "string" ? req.body.imageUrl.trim() : "";
    if (rawImgUrl && !sanitizeAdUrl(rawImgUrl)) {
      res.status(400).json({ ok: false, message: "\u0631\u0627\u0628\u0637 \u0627\u0644\u0635\u0648\u0631\u0629 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0628\u062F\u0623 \u0628\u0640 https:// \u0623\u0648 http://" });
      return;
    }
    const result = createAd(req.body || {});
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    broadcastAdsUpdate();
    res.json({ ok: true, ad: result.ad, ...getAdsConfig() });
  });
  app.put("/api/admin/ads/:id", requirePerm("ads"), (req, res) => {
    const rawCtaUrl = typeof req.body?.ctaUrl === "string" ? req.body.ctaUrl.trim() : "";
    if (rawCtaUrl && !sanitizeAdUrl(rawCtaUrl)) {
      res.status(400).json({ ok: false, message: "\u0631\u0627\u0628\u0637 \u0627\u0644\u0632\u0631 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0628\u062F\u0623 \u0628\u0640 https:// \u0623\u0648 http://" });
      return;
    }
    const rawImgUrl = typeof req.body?.imageUrl === "string" ? req.body.imageUrl.trim() : "";
    if (rawImgUrl && !sanitizeAdUrl(rawImgUrl)) {
      res.status(400).json({ ok: false, message: "\u0631\u0627\u0628\u0637 \u0627\u0644\u0635\u0648\u0631\u0629 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0628\u062F\u0623 \u0628\u0640 https:// \u0623\u0648 http://" });
      return;
    }
    const result = updateAd(String(req.params.id || "").slice(0, 64), req.body || {});
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    broadcastAdsUpdate();
    res.json({ ok: true, ad: result.ad, ...getAdsConfig() });
  });
  app.post("/api/admin/ads/:id/duplicate", requirePerm("ads"), (req, res) => {
    const result = duplicateAd(String(req.params.id || "").slice(0, 64));
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    broadcastAdsUpdate();
    res.json({ ok: true, ad: result.ad, ...getAdsConfig() });
  });
  app.post("/api/admin/ads/:id/reset-stats", requirePerm("ads"), (req, res) => {
    const ad = resetAdStats(String(req.params.id || "").slice(0, 64));
    if (!ad) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    res.json({ ok: true, ad, ...getAdsConfig() });
  });
  app.delete("/api/admin/ads/:id", requirePerm("ads"), (req, res) => {
    const removed = deleteAd(String(req.params.id || "").slice(0, 64));
    if (!removed) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0625\u0639\u0644\u0627\u0646 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    broadcastAdsUpdate();
    res.json({ ok: true, ...getAdsConfig() });
  });
  const broadcastLaunchUpdate = () => {
    const payload = JSON.stringify({ type: "site:launch", launch: getPublicLaunchConfig() });
    for (const sess of sessions.values()) {
      if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
        try {
          sess.ws.send(payload);
        } catch {
        }
      }
    }
  };
  const broadcastUpdatesCount = () => {
    const payload = JSON.stringify({ type: "site:updates", count: listUpdates(false).length });
    for (const sess of sessions.values()) {
      if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
        try {
          sess.ws.send(payload);
        } catch {
        }
      }
    }
  };
  app.get("/api/admin/ai-status", requireAdmin, (_req, res) => {
    res.json({ ok: true, status: getAiProviderStatus() });
  });
  app.get("/api/admin/launch", requirePerm("launch"), (_req, res) => {
    res.json({
      ok: true,
      config: getLaunchConfig(),
      waitlist: listLaunchWaitlist(),
      codes: listLaunchAccessCodes(),
      knownUsers: listKnownFriendCodeUsers(),
      emailStatus: getEmailStatus()
    });
  });
  app.patch("/api/admin/launch", requirePerm("launch"), (req, res) => {
    const rawCtaUrl = typeof req.body?.ctaUrl === "string" ? req.body.ctaUrl.trim() : "";
    if (rawCtaUrl && !sanitizeAdUrl(rawCtaUrl)) {
      res.status(400).json({ ok: false, message: "\u0631\u0627\u0628\u0637 \u0627\u0644\u0632\u0631 \u064A\u062C\u0628 \u0623\u0646 \u064A\u0628\u062F\u0623 \u0628\u0640 https:// \u0623\u0648 http://" });
      return;
    }
    const patch = req.body && typeof req.body === "object" ? req.body : {};
    const config = updateLaunchConfig({
      enabled: typeof patch.enabled === "boolean" ? patch.enabled : void 0,
      badgeText: typeof patch.badgeText === "string" ? sanitizePlainText(patch.badgeText, 50) : void 0,
      title: typeof patch.title === "string" ? sanitizePlainText(patch.title, 120) : void 0,
      subtitle: typeof patch.subtitle === "string" ? sanitizePlainText(patch.subtitle, 320) : void 0,
      targetAt: typeof patch.targetAt === "number" ? patch.targetAt : void 0,
      autoOpenOnZero: typeof patch.autoOpenOnZero === "boolean" ? patch.autoOpenOnZero : void 0,
      waitlistEnabled: typeof patch.waitlistEnabled === "boolean" ? patch.waitlistEnabled : void 0,
      highlights: Array.isArray(patch.highlights) ? patch.highlights.map((h) => sanitizePlainText(h, 120)).filter(Boolean) : void 0,
      ctaText: typeof patch.ctaText === "string" ? sanitizePlainText(patch.ctaText, 50) : void 0,
      ctaUrl: typeof patch.ctaUrl === "string" ? rawCtaUrl : void 0,
      readinessMode: patch.readinessMode === "time" || patch.readinessMode === "manual" || patch.readinessMode === "milestones" ? patch.readinessMode : void 0,
      readinessPercent: typeof patch.readinessPercent === "number" ? patch.readinessPercent : void 0,
      readinessLabel: typeof patch.readinessLabel === "string" ? sanitizePlainText(patch.readinessLabel, 40) : void 0,
      showReadinessBar: typeof patch.showReadinessBar === "boolean" ? patch.showReadinessBar : void 0,
      showMilestones: typeof patch.showMilestones === "boolean" ? patch.showMilestones : void 0,
      readinessItems: Array.isArray(patch.readinessItems) ? patch.readinessItems : void 0,
      accentTheme: patch.accentTheme === "indigo" || patch.accentTheme === "emerald" || patch.accentTheme === "amber" || patch.accentTheme === "sky" || patch.accentTheme === "rose" ? patch.accentTheme : void 0,
      tickerText: typeof patch.tickerText === "string" ? sanitizePlainText(patch.tickerText, 140) : void 0,
      showWaitlistCount: typeof patch.showWaitlistCount === "boolean" ? patch.showWaitlistCount : void 0,
      codesSystemEnabled: typeof patch.codesSystemEnabled === "boolean" ? patch.codesSystemEnabled : void 0,
      earlyAccessEnabled: typeof patch.earlyAccessEnabled === "boolean" ? patch.earlyAccessEnabled : void 0,
      allowPersonalCodeUnlock: typeof patch.allowPersonalCodeUnlock === "boolean" ? patch.allowPersonalCodeUnlock : void 0,
      earlyAccessTitle: typeof patch.earlyAccessTitle === "string" ? sanitizePlainText(patch.earlyAccessTitle, 80) : void 0,
      earlyAccessHint: typeof patch.earlyAccessHint === "string" ? sanitizePlainText(patch.earlyAccessHint, 140) : void 0,
      vipWelcomeMessage: typeof patch.vipWelcomeMessage === "string" ? sanitizePlainText(patch.vipWelcomeMessage, 180) : void 0,
      accessDeniedMessage: typeof patch.accessDeniedMessage === "string" ? sanitizePlainText(patch.accessDeniedMessage, 180) : void 0,
      welcomeEmailEnabled: typeof patch.welcomeEmailEnabled === "boolean" ? patch.welcomeEmailEnabled : void 0,
      welcomeEmailSubject: typeof patch.welcomeEmailSubject === "string" ? sanitizePlainText(patch.welcomeEmailSubject, 120) : void 0,
      welcomeEmailBody: typeof patch.welcomeEmailBody === "string" ? String(patch.welcomeEmailBody).slice(0, 500) : void 0,
      socials: patch.socials && typeof patch.socials === "object" ? patch.socials : void 0
    });
    broadcastLaunchUpdate();
    res.json({
      ok: true,
      config,
      waitlist: listLaunchWaitlist(),
      codes: listLaunchAccessCodes(),
      knownUsers: listKnownFriendCodeUsers(),
      emailStatus: getEmailStatus()
    });
  });
  app.post("/api/admin/launch/codes", requirePerm("launch"), (req, res) => {
    const b = req.body && typeof req.body === "object" ? req.body : {};
    const result = createLaunchAccessCode({
      code: typeof b.code === "string" ? b.code : void 0,
      label: typeof b.label === "string" ? sanitizePlainText(b.label, 80) : "",
      email: typeof b.email === "string" ? sanitizePlainText(b.email, 120).toLowerCase() : "",
      note: typeof b.note === "string" ? sanitizePlainText(b.note, 160) : "",
      enabled: typeof b.enabled === "boolean" ? b.enabled : true,
      maxUses: typeof b.maxUses === "number" ? b.maxUses : 1,
      expiresAt: typeof b.expiresAt === "number" && b.expiresAt > 0 ? b.expiresAt : null,
      waitlistId: typeof b.waitlistId === "string" ? b.waitlistId.slice(0, 100) : void 0,
      friendCode: typeof b.friendCode === "string" ? b.friendCode : void 0
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    res.json({
      ok: true,
      item: result.item,
      codes: listLaunchAccessCodes(),
      waitlist: listLaunchWaitlist(),
      knownUsers: listKnownFriendCodeUsers()
    });
  });
  app.patch("/api/admin/launch/codes/:code", requirePerm("launch"), (req, res) => {
    const code = String(req.params.code || "").slice(0, 32);
    const b = req.body && typeof req.body === "object" ? req.body : {};
    const result = updateLaunchAccessCode(code, {
      label: typeof b.label === "string" ? sanitizePlainText(b.label, 80) : void 0,
      email: typeof b.email === "string" ? sanitizePlainText(b.email, 120).toLowerCase() : void 0,
      note: typeof b.note === "string" ? sanitizePlainText(b.note, 160) : void 0,
      enabled: typeof b.enabled === "boolean" ? b.enabled : void 0,
      maxUses: typeof b.maxUses === "number" ? b.maxUses : void 0,
      expiresAt: b.expiresAt === null || typeof b.expiresAt === "number" ? b.expiresAt : void 0,
      friendCode: typeof b.friendCode === "string" ? b.friendCode : void 0,
      resetUses: Boolean(b.resetUses),
      bumpTokenVersion: Boolean(b.bumpTokenVersion)
    });
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    res.json({
      ok: true,
      item: result.item,
      codes: listLaunchAccessCodes(),
      waitlist: listLaunchWaitlist(),
      knownUsers: listKnownFriendCodeUsers()
    });
  });
  app.delete("/api/admin/launch/codes/:code", requirePerm("launch"), (req, res) => {
    const code = String(req.params.code || "").slice(0, 32);
    const removed = deleteLaunchAccessCode(code);
    res.json({
      ok: removed,
      codes: listLaunchAccessCodes(),
      waitlist: listLaunchWaitlist(),
      knownUsers: listKnownFriendCodeUsers()
    });
  });
  app.post("/api/admin/launch/codes/sync", requirePerm("launch"), (req, res) => {
    const b = req.body && typeof req.body === "object" ? req.body : {};
    const codes = Array.isArray(b.codes) ? b.codes : [];
    const waitlist = Array.isArray(b.waitlist) ? b.waitlist : [];
    const config = b.config && typeof b.config === "object" ? b.config : null;
    const result = upsertLaunchCodesFromCloud(codes, waitlist, config);
    broadcastLaunchUpdate();
    res.json({
      ok: true,
      ...result,
      config: getLaunchConfig(),
      codes: listLaunchAccessCodes(),
      waitlist: listLaunchWaitlist(),
      knownUsers: listKnownFriendCodeUsers()
    });
  });
  app.post("/api/admin/launch/resend-welcome", requirePerm("launch"), async (req, res) => {
    const emailStatus = getEmailStatus();
    if (!emailStatus.configured) {
      res.status(503).json({
        ok: false,
        message: "\u062E\u062F\u0645\u0629 \u0627\u0644\u0628\u0631\u064A\u062F \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644\u0629 \u0628\u0639\u062F. \u0623\u0636\u0641 RESEND_API_KEY \u0648 EMAIL_FROM \u0641\u064A Hostless Secrets."
      });
      return;
    }
    const id = typeof req.body?.id === "string" ? req.body.id.slice(0, 100) : "";
    const entry = listLaunchWaitlist().find((w) => id && w.id === id);
    const to = sanitizePlainText(entry?.contact || req.body?.to, 160).toLowerCase();
    if (!isValidEmail(to)) {
      res.status(400).json({ ok: false, message: "\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
      return;
    }
    const cfg = getLaunchConfig();
    const code = entry?.code || sanitizePlainText(req.body?.code, 32).toUpperCase();
    const friendCode = entry?.friendCode || normalizeFriendCodeStr(req.body?.friendCode || "");
    const position = entry?.position || 1;
    const name = entry?.note || sanitizePlainText(req.body?.label, 80);
    const rawOrigin = typeof req.body?.origin === "string" ? req.body.origin.trim() : "";
    const baseUrl = rawOrigin && sanitizeAdUrl(rawOrigin) || (process.env.APP_URL || "").trim();
    const refShare = friendCode || code;
    const shareUrl = baseUrl && refShare ? `${baseUrl.replace(/\/+$/, "")}/?ref=${encodeURIComponent(refShare)}` : void 0;
    const bodyTemplate = (cfg.welcomeEmailBody || "").trim() || "\u062A\u0645 \u062A\u0633\u062C\u064A\u0644\u0643 \u0628\u0646\u062C\u0627\u062D \u0641\u064A \u0642\u0627\u0626\u0645\u0629 \u0627\u0646\u062A\u0638\u0627\u0631 \u0641\u0636\u0641\u0636. \u0639\u0646\u062F \u0627\u0641\u062A\u062A\u0627\u062D \u0641\u0636\u0641\u0636 \u0633\u064A\u062A\u0645 \u0625\u0631\u0633\u0627\u0644 \u0631\u0633\u0627\u0644\u0629 \u0644\u0643 \u0639\u0644\u0649 \u0647\u0630\u0627 \u0627\u0644\u0628\u0631\u064A\u062F \u0641\u0648\u0631\u0627\u064B.";
    const sent = await sendEmail({
      to,
      subject: (cfg.welcomeEmailSubject || "").trim() || `\u062A\u0645 \u062A\u0633\u062C\u064A\u0644\u0643 \u0641\u064A \u0641\u0636\u0641\u0636!${code ? ` \u2014 \u0643\u0648\u062F\u0643: ${code}` : ""}`,
      title: name ? `\u0623\u0647\u0644\u0627\u064B ${name}\u060C \u062A\u0645 \u062A\u0633\u062C\u064A\u0644\u0643 \u0641\u064A \u0641\u0636\u0641\u0636!` : "\u062A\u0645 \u062A\u0633\u062C\u064A\u0644\u0643 \u0628\u0646\u062C\u0627\u062D \u0641\u064A \u0641\u0636\u0641\u0636!",
      bodyLines: [
        ...bodyTemplate.split("\n").map((l) => l.trim()).filter(Boolean),
        `\u0631\u0642\u0645\u0643 \u0641\u064A \u0627\u0644\u062F\u0648\u0631: #${position}`,
        code ? `\u0643\u0648\u062F \u0627\u0644\u062A\u0630\u0643\u0631\u0629 \u0627\u0644\u062E\u0627\u0635 \u0628\u0643: ${code}` : "",
        friendCode ? `\u0643\u0648\u062F\u0643 \u0627\u0644\u0634\u062E\u0635\u064A \u0644\u0644\u0635\u062F\u0627\u0642\u0629 \u0641\u064A \u0641\u0636\u0641\u0636: #${friendCode}` : ""
      ].filter(Boolean),
      ctaText: shareUrl ? "\u0634\u0627\u0631\u0643 \u0631\u0627\u0628\u0637\u0643 \u0645\u0639 \u0623\u0635\u062F\u0642\u0627\u0626\u0643" : void 0,
      ctaUrl: shareUrl
    });
    if (entry) updateWaitlistWelcomeEmailStatus(entry.id, sent.ok, sent.ok ? void 0 : sent.error);
    if (!sent.ok) {
      res.status(502).json({
        ok: false,
        message: sent.error || "\u0641\u0634\u0644 \u0625\u0631\u0633\u0627\u0644 \u0631\u0633\u0627\u0644\u0629 \u0627\u0644\u062A\u0623\u0643\u064A\u062F.",
        waitlist: listLaunchWaitlist()
      });
      return;
    }
    res.json({ ok: true, id: sent.id, to, waitlist: listLaunchWaitlist() });
  });
  app.post("/api/admin/launch/invite-email", requirePerm("launch"), async (req, res) => {
    const emailStatus = getEmailStatus();
    if (!emailStatus.configured) {
      res.status(503).json({
        ok: false,
        message: "\u062E\u062F\u0645\u0629 \u0627\u0644\u0628\u0631\u064A\u062F \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644\u0629 \u0628\u0639\u062F. \u0623\u0636\u0641 RESEND_API_KEY \u0648 EMAIL_FROM \u0641\u064A \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u062E\u0627\u062F\u0645 (Hostless)."
      });
      return;
    }
    const to = sanitizePlainText(req.body?.to, 160).toLowerCase();
    const code = sanitizePlainText(req.body?.code, 32).toUpperCase();
    const name = sanitizePlainText(req.body?.label, 80);
    const rawOrigin = typeof req.body?.origin === "string" ? req.body.origin.trim() : "";
    const baseUrl = rawOrigin && sanitizeAdUrl(rawOrigin) || (process.env.APP_URL || "").trim();
    if (!isValidEmail(to)) {
      res.status(400).json({ ok: false, message: "\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
      return;
    }
    if (!code) {
      res.status(400).json({ ok: false, message: "\u0644\u0627 \u064A\u0648\u062C\u062F \u0643\u0648\u062F \u0645\u0631\u062A\u0628\u0637 \u0628\u0647\u0630\u0627 \u0627\u0644\u0634\u062E\u0635." });
      return;
    }
    const magicUrl = baseUrl ? `${baseUrl.replace(/\/+$/, "")}/?access=${encodeURIComponent(code)}` : void 0;
    const result = await sendEmail({
      to,
      subject: `\u062F\u0639\u0648\u062A\u0643 \u0627\u0644\u062E\u0627\u0635\u0629 \u0644\u0641\u062A\u062D \u0641\u0636\u0641\u0636 \u2014 \u0643\u0648\u062F\u0643: ${code}`,
      title: name ? `\u0623\u0647\u0644\u0627\u064B ${name}\u060C \u0627\u0644\u0645\u0648\u0642\u0639 \u062C\u0627\u0647\u0632 \u0644\u0643!` : "\u062F\u0639\u0648\u062A\u0643 \u0627\u0644\u062E\u0627\u0635\u0629 \u0644\u0641\u0636\u0641\u0636 \u062C\u0627\u0647\u0632\u0629!",
      bodyLines: [
        "\u062A\u0645 \u062A\u0641\u0639\u064A\u0644 \u062F\u062E\u0648\u0644\u0643 \u0627\u0644\u0645\u0628\u0643\u0631 \u0625\u0644\u0649 \u0645\u0648\u0642\u0639 \u0641\u0636\u0641\u0636 \u0642\u0628\u0644 \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D \u0627\u0644\u0631\u0633\u0645\u064A.",
        `\u0643\u0648\u062F \u0627\u0644\u062F\u062E\u0648\u0644 \u0627\u0644\u062E\u0627\u0635 \u0628\u0643: ${code}`,
        "\u0627\u0636\u063A\u0637 \u0639\u0644\u0649 \u0627\u0644\u0632\u0631 \u0628\u0627\u0644\u0623\u0633\u0641\u0644 \u0644\u064A\u064F\u0641\u062A\u062D \u0644\u0643 \u0627\u0644\u0645\u0648\u0642\u0639 \u0645\u0628\u0627\u0634\u0631\u0629\u060C \u0623\u0648 \u0623\u062F\u062E\u0644 \u0627\u0644\u0643\u0648\u062F \u0641\u064A \u0635\u0641\u062D\u0629 \u0627\u0644\u0627\u0641\u062A\u062A\u0627\u062D."
      ],
      ctaText: magicUrl ? "\u0627\u0641\u062A\u062D \u0641\u0636\u0641\u0636 \u0627\u0644\u0622\u0646 \u0628\u0643\u0648\u062F\u0643" : void 0,
      ctaUrl: magicUrl
    });
    if (!result.ok) {
      res.status(502).json({ ok: false, message: result.error || "\u0641\u0634\u0644 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u062F\u0639\u0648\u0629 \u0627\u0644\u0628\u0631\u064A\u062F\u064A\u0629." });
      return;
    }
    res.json({ ok: true, id: result.id, to, code });
  });
  app.post("/api/admin/launch/test-email", requirePerm("launch"), async (req, res) => {
    const emailStatus = getEmailStatus();
    if (!emailStatus.configured) {
      res.status(503).json({
        ok: false,
        message: "\u062E\u062F\u0645\u0629 \u0627\u0644\u0628\u0631\u064A\u062F \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644\u0629 \u0628\u0639\u062F. \u0623\u0636\u0641 RESEND_API_KEY \u0648 EMAIL_FROM \u0641\u064A \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u062E\u0627\u062F\u0645 (Hostless)."
      });
      return;
    }
    const to = sanitizePlainText(req.body?.to, 160).toLowerCase();
    if (!isValidEmail(to)) {
      res.status(400).json({ ok: false, message: "\u0623\u062F\u062E\u0644 \u0628\u0631\u064A\u062F\u0627\u064B \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A\u0627\u064B \u0635\u0627\u0644\u062D\u0627\u064B \u0644\u0627\u062E\u062A\u0628\u0627\u0631 \u0627\u0644\u0625\u0631\u0633\u0627\u0644." });
      return;
    }
    const result = await sendEmail({
      to,
      subject: "\u0631\u0633\u0627\u0644\u0629 \u0627\u062E\u062A\u0628\u0627\u0631 \u0645\u0646 \u0644\u0648\u062D\u0629 \u062A\u062D\u0643\u0645 \u0641\u0636\u0641\u0636",
      title: "\u0646\u062C\u062D \u0627\u0644\u0631\u0628\u0637 \u0645\u0639 Resend!",
      bodyLines: [
        "\u0647\u0630\u0647 \u0631\u0633\u0627\u0644\u0629 \u062A\u062C\u0631\u064A\u0628\u064A\u0629 \u062A\u0624\u0643\u062F \u0623\u0646 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0628\u0631\u064A\u062F \u0627\u0644\u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0627\u0644\u062D\u0642\u064A\u0642\u064A \u064A\u0639\u0645\u0644 \u0628\u0634\u0643\u0644 \u0633\u0644\u064A\u0645.",
        `\u0627\u0644\u0645\u0631\u0633\u0644 \u0627\u0644\u062D\u0627\u0644\u064A: ${emailStatus.from}`
      ]
    });
    if (!result.ok) {
      res.status(502).json({ ok: false, message: result.error || "\u0641\u0634\u0644 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0627\u0644\u062A\u062C\u0631\u064A\u0628\u064A\u0629." });
      return;
    }
    res.json({ ok: true, id: result.id, to, from: emailStatus.from });
  });
  app.post("/api/admin/launch/notify-email", requirePerm("launch"), async (req, res) => {
    const emailStatus = getEmailStatus();
    if (!emailStatus.configured) {
      res.status(503).json({
        ok: false,
        message: "\u062E\u062F\u0645\u0629 \u0627\u0644\u0628\u0631\u064A\u062F \u063A\u064A\u0631 \u0645\u0641\u0639\u0651\u0644\u0629 \u0628\u0639\u062F. \u0623\u0636\u0641 RESEND_API_KEY \u0648 EMAIL_FROM \u0641\u064A \u0625\u0639\u062F\u0627\u062F\u0627\u062A \u0627\u0644\u062E\u0627\u062F\u0645 (Hostless)."
      });
      return;
    }
    const uniqueRecipients = /* @__PURE__ */ new Set();
    for (const w of listLaunchWaitlist()) {
      const e = w.contact.trim().toLowerCase();
      if (isValidEmail(e)) uniqueRecipients.add(e);
    }
    if (Array.isArray(req.body?.emails)) {
      for (const raw of req.body.emails) {
        if (typeof raw === "string") {
          const e = raw.trim().toLowerCase();
          if (isValidEmail(e)) uniqueRecipients.add(e);
        }
      }
    }
    const recipients = Array.from(uniqueRecipients);
    if (recipients.length === 0) {
      res.status(400).json({
        ok: false,
        message: "\u0644\u0627 \u062A\u0648\u062C\u062F \u0639\u0646\u0627\u0648\u064A\u0646 \u0628\u0631\u064A\u062F \u0625\u0644\u0643\u062A\u0631\u0648\u0646\u064A \u0635\u062D\u064A\u062D\u0629 (\u0645\u062B\u0644 name@gmail.com) \u0641\u064A \u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631. \u0627\u0644\u0623\u0633\u0645\u0627\u0621 \u0641\u0642\u0637 \u0644\u0627 \u064A\u0645\u0643\u0646 \u0645\u0631\u0627\u0633\u0644\u062A\u0647\u0627 \u0639\u0628\u0631 Resend."
      });
      return;
    }
    const subject = sanitizePlainText(req.body?.subject, 120) || "\u062A\u0645 \u0627\u0641\u062A\u062A\u0627\u062D \u0641\u0636\u0641\u0636 \u0631\u0633\u0645\u064A\u0627\u064B! \u0623\u0647\u0644\u0627\u064B \u0628\u0643";
    const message = sanitizePlainText(req.body?.message, 600) || "\u0644\u062D\u0638\u0629 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631 \u0627\u0646\u062A\u0647\u062A \u2014 \u0645\u0648\u0642\u0639 \u0641\u0636\u0641\u0636 \u0645\u0641\u062A\u0648\u062D \u0627\u0644\u0622\u0646 \u0644\u0644\u062C\u0645\u064A\u0639. \u0627\u062F\u062E\u0644 \u0648\u0627\u0633\u062A\u0645\u062A\u0639 \u0628\u0627\u0644\u0645\u0633\u0627\u062D\u0629 \u0627\u0644\u062C\u062F\u064A\u062F\u0629.";
    const rawLink = typeof req.body?.url === "string" ? req.body.url.trim() : "";
    const appUrl = rawLink && sanitizeAdUrl(rawLink) || (process.env.APP_URL || "").trim();
    let sent = 0;
    let failed = 0;
    let lastError = "";
    for (const email of recipients.slice(0, 100)) {
      const result = await sendEmail({
        to: email,
        subject,
        title: subject,
        bodyLines: message.split("\n").filter(Boolean),
        ctaText: appUrl ? "\u062F\u062E\u0648\u0644 \u0641\u0636\u0641\u0636 \u0627\u0644\u0622\u0646" : void 0,
        ctaUrl: appUrl || void 0
      });
      if (result.ok) sent += 1;
      else {
        failed += 1;
        if (result.error) lastError = result.error;
      }
    }
    res.json({
      ok: true,
      sent,
      failed,
      total: Math.min(recipients.length, 100),
      ...lastError ? { lastError } : {}
    });
  });
  app.delete("/api/admin/launch/waitlist/:id", requirePerm("launch"), (req, res) => {
    deleteLaunchWaitlistEntry(String(req.params.id || "").slice(0, 64));
    res.json({ ok: true, waitlist: listLaunchWaitlist() });
  });
  app.post("/api/admin/launch/waitlist/clear", requirePerm("launch"), (_req, res) => {
    const removed = clearLaunchWaitlist();
    res.json({ ok: true, removed, waitlist: [] });
  });
  app.get("/api/admin/updates", requirePerm("updates"), (_req, res) => {
    res.json({ ok: true, updates: listUpdates(true) });
  });
  app.post("/api/admin/updates", requirePerm("updates"), (req, res) => {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const result = createUpdateItem({
      version: sanitizePlainText(body.version, 24),
      title: sanitizePlainText(body.title, 120),
      summary: sanitizePlainText(body.summary, 320),
      details: Array.isArray(body.details) ? body.details.map((d) => sanitizePlainText(d, 220)).filter(Boolean) : [],
      category: body.category,
      pinned: Boolean(body.pinned),
      published: body.published !== false,
      dateLabel: sanitizePlainText(body.dateLabel, 48)
    });
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    broadcastUpdatesCount();
    res.json({ ok: true, update: result.update, updates: listUpdates(true) });
  });
  app.put("/api/admin/updates/:id", requirePerm("updates"), (req, res) => {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const result = editUpdateItem(String(req.params.id || "").slice(0, 64), {
      version: typeof body.version === "string" ? sanitizePlainText(body.version, 24) : void 0,
      title: typeof body.title === "string" ? sanitizePlainText(body.title, 120) : void 0,
      summary: typeof body.summary === "string" ? sanitizePlainText(body.summary, 320) : void 0,
      details: Array.isArray(body.details) ? body.details.map((d) => sanitizePlainText(d, 220)).filter(Boolean) : void 0,
      category: body.category,
      pinned: typeof body.pinned === "boolean" ? body.pinned : void 0,
      published: typeof body.published === "boolean" ? body.published : void 0,
      dateLabel: typeof body.dateLabel === "string" ? sanitizePlainText(body.dateLabel, 48) : void 0
    });
    if (!result.ok) {
      res.status(404).json(result);
      return;
    }
    broadcastUpdatesCount();
    res.json({ ok: true, update: result.update, updates: listUpdates(true) });
  });
  app.delete("/api/admin/updates/:id", requirePerm("updates"), (req, res) => {
    const ok = deleteUpdateItem(String(req.params.id || "").slice(0, 64));
    if (!ok) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u062A\u062D\u062F\u064A\u062B \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    broadcastUpdatesCount();
    res.json({ ok: true, updates: listUpdates(true) });
  });
  app.post("/api/admin/broadcast", requirePerm("announcements"), (req, res) => {
    const text = sanitizePlainText(req.body?.text, 180);
    if (!text) {
      res.status(400).json({ ok: false, message: "\u0627\u0643\u062A\u0628 \u0646\u0635 \u0627\u0644\u062A\u0646\u0628\u064A\u0647 \u0642\u0628\u0644 \u0627\u0644\u0625\u0631\u0633\u0627\u0644." });
      return;
    }
    const payload = JSON.stringify({ type: "site:broadcast", message: text });
    let delivered = 0;
    for (const sess of sessions.values()) {
      if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
        try {
          sess.ws.send(payload);
          delivered += 1;
        } catch {
        }
      }
    }
    logSecurityEvent({
      type: "ANNOUNCEMENT_UPDATED",
      severity: "info",
      summary: `\u0625\u0631\u0633\u0627\u0644 \u062A\u0646\u0628\u064A\u0647 \u0641\u0648\u0631\u064A \u0625\u0644\u0649 ${delivered} \u0645\u062A\u0635\u0644: ${text.slice(0, 60)}`
    });
    res.json({ ok: true, delivered });
  });
  app.post("/api/admin/users/:userId/kick", requirePerm("bans"), (req, res) => {
    const s = req.staffSession;
    const targetId = String(req.params.userId ?? "").trim();
    const target = getUser(targetId);
    if (!target) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    if (s.staffRole !== "owner" && target.staffRole === "owner") {
      res.status(403).json({ ok: false, message: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u0637\u0631\u062F \u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639." });
      return;
    }
    const reason = sanitizePlainText(req.body?.reason, 140) || "\u062A\u0645 \u0625\u0646\u0647\u0627\u0621 \u062C\u0644\u0633\u062A\u0643 \u0645\u0646 \u0642\u0628\u0644 \u0627\u0644\u0625\u062F\u0627\u0631\u0629.";
    let kicked = 0;
    const clientSet = userToClients.get(targetId);
    if (clientSet) {
      for (const cid of [...clientSet]) {
        endChatForClient(cid, "bye");
        sendToClient(cid, {
          type: "chat:message_blocked",
          message: reason
        });
        kicked += 1;
      }
    }
    logSecurityEvent({
      type: "TEMP_BAN",
      severity: "warn",
      summary: `\u0637\u0631\u062F \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 #${target.shortCode} \u0645\u0646 \u0627\u0644\u062C\u0644\u0633\u0629 \u0627\u0644\u0646\u0634\u0637\u0629`,
      actorShortCode: target.shortCode
    });
    res.json({ ok: true, kicked });
  });
  app.post("/api/admin/users/purge", requireOwner, (req, res) => {
    const mode = req.body?.mode === "all" ? "all" : "inactive";
    const onlineIds = /* @__PURE__ */ new Set();
    for (const [uid, cset] of userToClients.entries()) {
      for (const cid of cset) {
        const s = sessions.get(cid);
        if (s?.ws && s.ws.readyState === WebSocket.OPEN) {
          onlineIds.add(uid);
          break;
        }
      }
    }
    const now = Date.now();
    for (const [uid, exp] of httpOnlinePresence.entries()) {
      if (exp > now) onlineIds.add(uid);
    }
    const removed = purgeNonOwnerUsers(mode, onlineIds);
    if (mode === "all") {
      for (const sess of sessions.values()) {
        const u = getUser(sess.userId);
        if (!u) {
          endChatForClient(sess.clientId, "bye");
          try {
            sess.ws?.close(1e3, "Account cleared");
          } catch {
          }
        }
      }
    }
    broadcastOnlineCount();
    res.json({ ok: true, removed });
  });
  app.post("/api/admin/users/:userId/short-code", requireOwner, (req, res) => {
    const targetId = String(req.params.userId ?? "").trim();
    const rawCode = sanitizePlainText(req.body?.shortCode, 16);
    const result = setUserShortCode(targetId, rawCode);
    if (!result.ok || !result.shortCode) {
      res.status(400).json({ ok: false, message: result.message || "\u062A\u0639\u0630\u0631 \u062A\u063A\u064A\u064A\u0631 \u0627\u0644\u0643\u0648\u062F." });
      return;
    }
    const newCode = result.shortCode;
    for (const sess of sessions.values()) {
      if (sess.userId === targetId) {
        sess.shortCode = newCode;
        if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
          sendJson(sess.ws, {
            type: "profile:updated",
            shortCode: newCode
          });
        }
      }
    }
    res.json({ ok: true, shortCode: newCode });
  });
  app.post("/api/admin/password", requireOwner, (req, res) => {
    const s = req.staffSession;
    const currentPassword = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
    const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
    const result = changeAdminPassword(currentPassword, newPassword);
    if (!result.ok) {
      res.status(400).json({ ok: false, message: result.message || "\u062A\u0639\u0630\u0631 \u062A\u063A\u064A\u064A\u0631 \u0631\u0645\u0632 \u0627\u0644\u0625\u062F\u0627\u0631\u0629." });
      return;
    }
    res.json({
      ok: true,
      token: signAdminToken({
        staffRole: "owner",
        userId: s.userId,
        shortCode: s.shortCode,
        label: s.label,
        permissions: { ...OWNER_PERMISSIONS }
      })
    });
  });
  app.get("/api/admin/owner/tagline", requireOwner, (_req, res) => {
    res.json({ ok: true, tagline: getOwnerTagline() });
  });
  app.post("/api/admin/owner/tagline", requireOwner, (req, res) => {
    const tagline = setOwnerTagline(sanitizePlainText(req.body?.tagline, 80));
    res.json({ ok: true, tagline });
  });
  app.put("/api/admin/users/:userId/profile", requirePerm("editProfiles"), (req, res) => {
    const s = req.staffSession;
    const targetId = String(req.params.userId ?? "").trim();
    const existing = getUser(targetId);
    if (!existing) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    if (s.staffRole !== "owner" && existing.staffRole === "owner") {
      res.status(403).json({ ok: false, message: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0639\u062F\u064A\u0644 \u062D\u0633\u0627\u0628 \u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639." });
      return;
    }
    const patch = {};
    if ("gender" in (req.body || {})) {
      patch.gender = req.body.gender === "boy" || req.body.gender === "girl" ? req.body.gender : null;
    }
    if (typeof req.body?.displayName === "string") {
      patch.displayName = sanitizePlainText(req.body.displayName, 22);
    }
    if (typeof req.body?.bio === "string") {
      patch.bio = sanitizePlainText(req.body.bio, 90);
    }
    if (typeof req.body?.secretMode === "boolean") {
      patch.secretMode = req.body.secretMode;
    }
    if (req.body?.role === "venter" || req.body?.role === "listener" || req.body?.role === "chat") {
      patch.role = req.body.role;
    }
    if (typeof req.body?.reputation === "number") {
      patch.reputation = req.body.reputation;
    }
    const updated = updateUserByAdmin(targetId, patch);
    if (!updated) {
      res.status(404).json({ ok: false, message: "\u062A\u0639\u0630\u0631 \u062A\u062D\u062F\u064A\u062B \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A." });
      return;
    }
    for (const sess of sessions.values()) {
      if (sess.userId === targetId) {
        if ("gender" in patch) sess.gender = updated.gender;
        if (patch.role) sess.role = updated.role || "chat";
      }
    }
    sendToUser(targetId, {
      type: "profile:updated",
      gender: updated.gender,
      displayName: updated.displayName || "",
      bio: updated.bio || "",
      secretMode: Boolean(updated.secretMode),
      role: updated.role || "chat"
    });
    res.json({ ok: true, user: updated });
  });
  app.post("/api/admin/users/:userId/reset", requirePerm("editProfiles"), (req, res) => {
    const s = req.staffSession;
    const targetId = String(req.params.userId ?? "").trim();
    const existing = getUser(targetId);
    if (!existing) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    if (s.staffRole !== "owner" && existing.staffRole === "owner") {
      res.status(403).json({ ok: false, message: "\u0644\u0627 \u064A\u0645\u0643\u0646 \u062A\u0635\u0641\u064A\u0631 \u062D\u0633\u0627\u0628 \u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639." });
      return;
    }
    const clearFriends = Boolean(req.body?.clearFriends);
    const updated = resetUserByAdmin(targetId, clearFriends);
    if (!updated) {
      res.status(404).json({ ok: false, message: "\u062A\u0639\u0630\u0631 \u062A\u0635\u0641\u064A\u0631 \u0627\u0644\u062D\u0633\u0627\u0628." });
      return;
    }
    for (const sess of sessions.values()) {
      if (sess.userId === targetId) {
        sess.gender = null;
        sess.role = "chat";
      }
    }
    sendToUser(targetId, {
      type: "profile:updated",
      gender: null,
      displayName: "",
      bio: "",
      secretMode: false,
      role: "chat"
    });
    res.json({ ok: true, user: updated });
  });
  app.post("/api/admin/database/reset", requireOwner, (req, res) => {
    const confirmText = typeof req.body?.confirm === "string" ? req.body.confirm.trim() : "";
    if (confirmText !== "RESET") {
      res.status(400).json({ ok: false, message: "\u0627\u0643\u062A\u0628 RESET \u0644\u0644\u062A\u0623\u0643\u064A\u062F \u0642\u0628\u0644 \u062A\u0635\u0641\u064A\u0631 \u0642\u0627\u0639\u062F\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A." });
      return;
    }
    const preservePassword = req.body?.preserveAdminPassword !== false;
    resetDatabase(preservePassword);
    for (const sess of sessions.values()) {
      if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
        try {
          sess.ws.send(JSON.stringify({ type: "site:announcement", announcement: null }));
        } catch {
        }
      }
    }
    res.json({
      ok: true,
      token: preservePassword ? signAdminToken({ staffRole: "owner", label: "\u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639", permissions: { ...OWNER_PERMISSIONS } }) : void 0
    });
  });
  app.get("/api/admin/security", requireAdmin, (req, res) => {
    const s = req.staffSession;
    const overview = getSecurityOverview({ onlineCount: getOnlineCount(), activeRooms: rooms.size });
    const canViewSecurityLogs = s.staffRole === "owner" || Boolean(s.permissions?.security);
    const canViewIpBlocks = s.staffRole === "owner" || Boolean(s.permissions?.ipBlocks);
    res.json({
      ok: true,
      ...overview,
      events: canViewSecurityLogs ? overview.events : [],
      blockedIps: canViewIpBlocks ? overview.blockedIps : []
    });
  });
  app.patch("/api/admin/maintenance", requirePerm("maintenance"), (req, res) => {
    const patch = {};
    if (typeof req.body?.maintenanceMode === "boolean") {
      patch.maintenanceMode = req.body.maintenanceMode;
    }
    if (typeof req.body?.maintenanceMessage === "string") {
      patch.maintenanceMessage = sanitizePlainText(req.body.maintenanceMessage, 240);
    }
    if (typeof req.body?.maintenanceEta === "string") {
      patch.maintenanceEta = sanitizePlainText(req.body.maintenanceEta, 60);
    }
    const updated = updateSecurityConfig(patch);
    const maintPayload = JSON.stringify({
      type: "site:maintenance",
      maintenanceMode: updated.maintenanceMode,
      maintenanceMessage: updated.maintenanceMessage,
      maintenanceEta: updated.maintenanceEta
    });
    for (const sess of sessions.values()) {
      if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
        try {
          sess.ws.send(maintPayload);
        } catch {
        }
      }
    }
    broadcastOnlineCount();
    res.json({ ok: true, config: updated });
  });
  app.patch("/api/admin/security/config", requirePerm("security"), (req, res) => {
    const s = req.staffSession;
    const body = { ...req.body || {} };
    if (s.staffRole !== "owner" && !s.permissions?.maintenance) {
      delete body.maintenanceMode;
      delete body.maintenanceMessage;
      delete body.maintenanceEta;
    }
    const updated = updateSecurityConfig(body);
    if ("maintenanceMode" in body || "maintenanceMessage" in body || "maintenanceEta" in body) {
      const maintPayload = JSON.stringify({
        type: "site:maintenance",
        maintenanceMode: updated.maintenanceMode,
        maintenanceMessage: updated.maintenanceMessage,
        maintenanceEta: updated.maintenanceEta
      });
      for (const sess of sessions.values()) {
        if (sess.ws && sess.ws.readyState === WebSocket.OPEN) {
          try {
            sess.ws.send(maintPayload);
          } catch {
          }
        }
      }
      broadcastOnlineCount();
    }
    res.json({ ok: true, config: updated });
  });
  app.post("/api/admin/security/words", requirePerm("security"), (req, res) => {
    const word = sanitizePlainText(req.body?.word, 60);
    if (word.length < 2) {
      res.status(400).json({ ok: false, message: "\u0623\u062F\u062E\u0644 \u0643\u0644\u0645\u0629 \u0623\u0648 \u0639\u0628\u0627\u0631\u0629 \u0645\u0646 \u062D\u0631\u0641\u064A\u0646 \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644." });
      return;
    }
    const words = addCustomBannedWord(word);
    res.json({ ok: true, customBannedWords: words });
  });
  app.delete("/api/admin/security/words/:word", requirePerm("security"), (req, res) => {
    const word = String(req.params.word ?? "").trim();
    const words = removeCustomBannedWord(word);
    res.json({ ok: true, customBannedWords: words });
  });
  app.post("/api/admin/security/block-ip", requirePerm("ipBlocks"), (req, res) => {
    const ip = sanitizePlainText(req.body?.ip, 64);
    const reason = sanitizePlainText(req.body?.reason, 140);
    if (!ip) {
      res.status(400).json({ ok: false, message: "\u064A\u0631\u062C\u0649 \u0625\u062F\u062E\u0627\u0644 \u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0634\u0628\u0643\u0629." });
      return;
    }
    const ipHash = hashIpAddress(ip, getStoreSecret());
    const entry = addBlockedIpHash(ipHash, maskIp(ip), reason);
    enforceBlockedIpHash(ipHash);
    res.json({ ok: true, entry });
  });
  app.delete("/api/admin/security/block-ip/:ipHash", requirePerm("ipBlocks"), (req, res) => {
    const ipHash = sanitizePlainText(req.params.ipHash, 64);
    const ok = removeBlockedIpHash(ipHash);
    if (!ok) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0639\u0646\u0648\u0627\u0646 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    res.json({ ok: true });
  });
  app.post("/api/admin/users/:userId/block-ip", requirePerm("ipBlocks"), (req, res) => {
    const targetId = String(req.params.userId ?? "").trim();
    const reason = sanitizePlainText(req.body?.reason, 140) || "\u062D\u0638\u0631 \u0625\u062F\u0627\u0631\u064A \u0644\u0644\u0634\u0628\u0643\u0629 \u0648\u0627\u0644\u062D\u0633\u0627\u0628";
    const user = banUserByAdmin(targetId, reason);
    if (!user) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    let ipBlocked = false;
    const clientSet = userToClients.get(targetId);
    if (clientSet) {
      for (const cid of [...clientSet]) {
        const sess = sessions.get(cid);
        if (sess?.ipHash) {
          addBlockedIpHash(sess.ipHash, sess.ipMasked, `${reason} (#${user.shortCode})`);
          enforceBlockedIpHash(sess.ipHash);
          ipBlocked = true;
        }
      }
    }
    enforceActiveBanOnUser(targetId, user.banReason);
    res.json({ ok: true, ipBlocked });
  });
  app.delete("/api/admin/vents/:id", requirePerm("vents"), (req, res) => {
    const ventId = sanitizePlainText(req.params.id, 60);
    const ok = deleteVentPost(ventId);
    if (!ok) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0645\u0646\u0634\u0648\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    res.json({ ok: true });
  });
  app.get("/api/admin/invites", requirePerm("invites"), (_req, res) => {
    res.json({ ok: true, ...listInvites() });
  });
  app.post("/api/admin/invites", requirePerm("invites"), (req, res) => {
    const note = sanitizePlainText(req.body?.note, 60);
    const customCode = sanitizePlainText(req.body?.customCode, 28);
    if (customCode) {
      const result = createCustomInvite(customCode, note);
      if (!result.ok || !result.invite) {
        res.status(400).json({ ok: false, message: result.message || "\u062A\u0639\u0630\u0631 \u0625\u0646\u0634\u0627\u0621 \u0627\u0644\u0643\u0648\u062F." });
        return;
      }
      res.json({ ok: true, invite: result.invite });
      return;
    }
    const invite = generateInvite(note);
    res.json({ ok: true, invite });
  });
  app.post("/api/admin/invites/batch", requirePerm("invites"), (req, res) => {
    const count = Number(req.body?.count ?? 3);
    const note = sanitizePlainText(req.body?.note, 60);
    const prefix = sanitizePlainText(req.body?.prefix, 8);
    if (!Number.isFinite(count) || count < 1 || count > 20) {
      res.status(400).json({ ok: false, message: "\u064A\u0645\u0643\u0646 \u062A\u0648\u0644\u064A\u062F \u0628\u064A\u0646 1 \u0648 20 \u0643\u0648\u062F \u0641\u064A \u0627\u0644\u062F\u0641\u0639\u0629 \u0627\u0644\u0648\u0627\u062D\u062F\u0629." });
      return;
    }
    const invites = generateBatchInvites(count, note, prefix);
    res.json({ ok: true, invites });
  });
  app.put("/api/admin/invites/:code", requirePerm("invites"), (req, res) => {
    const oldCode = String(req.params.code ?? "").trim();
    const newCode = sanitizePlainText(req.body?.newCode, 28);
    const newNote = typeof req.body?.note === "string" ? sanitizePlainText(req.body.note, 60) : void 0;
    const result = updateInviteCode(oldCode, newCode, newNote);
    if (!result.ok || !result.invite) {
      res.status(400).json({ ok: false, message: result.message || "\u062A\u0639\u0630\u0631 \u062A\u0639\u062F\u064A\u0644 \u0627\u0644\u0643\u0648\u062F." });
      return;
    }
    res.json({ ok: true, invite: result.invite });
  });
  app.delete("/api/admin/invites/:code", requirePerm("invites"), (req, res) => {
    const deleted = deleteInvite(String(req.params.code));
    if (!deleted) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0643\u0648\u062F \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    res.json({ ok: true });
  });
  app.get("/api/admin/bans", requirePerm("bans"), (_req, res) => {
    res.json({ ok: true, bans: listBannedUsers(), tempBans: listTempBannedUsers() });
  });
  app.post("/api/admin/bans/:userId/ban", requirePerm("bans"), (req, res) => {
    const targetId = String(req.params.userId ?? "").trim();
    const reason = sanitizePlainText(req.body?.reason, 200) || void 0;
    const bannedUser = banUserByAdmin(targetId, reason);
    if (!bannedUser) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    enforceActiveBanOnUser(targetId, bannedUser.banReason);
    res.json({ ok: true });
  });
  app.post("/api/admin/bans/:userId/unban", requirePerm("bans"), (req, res) => {
    const targetId = String(req.params.userId ?? "").trim();
    const ok = unbanUser(targetId);
    if (!ok) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u063A\u064A\u0631 \u0645\u062D\u0638\u0648\u0631 \u0623\u0648 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    res.json({ ok: true });
  });
  app.post("/api/admin/bans/unban-all", requireOwner, (_req, res) => {
    const count = unbanAllUsers();
    res.json({ ok: true, count });
  });
  app.get("/api/admin/users", requirePerm("users"), (_req, res) => {
    res.json({ ok: true, users: listAllUsers(isUserOnline) });
  });
  app.get("/api/admin/reports", requirePerm("reports"), (_req, res) => {
    res.json({ ok: true, ...listReports() });
  });
  app.post("/api/admin/reports/:reportId/review", requirePerm("reports"), (req, res) => {
    const reportId = String(req.params.reportId ?? "").trim();
    const action = req.body?.action;
    if (action !== "ban" && action !== "warn" && action !== "dismiss") {
      res.status(400).json({ ok: false, message: "\u0625\u062C\u0631\u0627\u0621 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D." });
      return;
    }
    const adminNote = sanitizePlainText(req.body?.adminNote, 300);
    const result = reviewReport(reportId, action, adminNote);
    if (!result) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0628\u0644\u0627\u063A \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    if (result.userBanned) {
      enforceActiveBanOnUser(result.targetUserId, result.banReason);
    }
    res.json({ ok: true, report: result.report, userBanned: result.userBanned });
  });
  app.post("/api/friends/sync", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, false);
    if (!auth) {
      const freshId = `u_${crypto3.randomUUID()}`;
      const freshToken = signUserToken(freshId);
      const user2 = getOrCreateUser(freshId);
      const snap2 = getFriendsSnapshot(freshId, isUserOnline);
      res.json({
        ok: true,
        reissuedUserId: freshId,
        userToken: freshToken,
        shortCode: user2.shortCode,
        friends: snap2.friends,
        pending: snap2.pending
      });
      return;
    }
    const gender = req.body?.gender === "boy" || req.body?.gender === "girl" ? req.body.gender : null;
    const user = getOrCreateUser(auth.userId, gender);
    if (req.body?.touchPresence !== false) {
      const wasOnline = isUserOnline(auth.userId);
      httpOnlinePresence.set(auth.userId, Date.now() + PRESENCE_TTL_MS);
      touchUser(auth.userId);
      if (!wasOnline) {
        broadcastPresenceToFriends(auth.userId, true);
      }
    }
    const snap = getFriendsSnapshot(auth.userId, isUserOnline);
    res.json({
      ok: true,
      userToken: auth.userToken,
      shortCode: user.shortCode,
      friends: snap.friends,
      pending: snap.pending
    });
  });
  app.post("/api/friends/offline", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    if (auth) {
      httpOnlinePresence.delete(auth.userId);
      if (!isUserOnline(auth.userId)) {
        broadcastPresenceToFriends(auth.userId, false);
      }
    }
    res.json({ ok: true });
  });
  app.post("/api/friends/respond", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const fromUserId = typeof req.body?.fromUserId === "string" ? req.body.fromUserId.trim() : "";
    const accept = Boolean(req.body?.accept);
    if (!auth || !isValidUserId(fromUserId)) {
      res.status(401).json({ ok: false });
      return;
    }
    const result = respondFriendRequest(auth.userId, fromUserId, accept);
    if (result.accepted) {
      sendToUser(fromUserId, {
        type: "friend:connected",
        friendUserId: auth.userId,
        friendGender: result.userGender,
        addedAt: result.addedAt
      });
      const fromSnap = getFriendsSnapshot(fromUserId, isUserOnline);
      sendToUser(fromUserId, { type: "friend:list", ...fromSnap });
    }
    const snap = getFriendsSnapshot(auth.userId, isUserOnline);
    res.json({ ok: true, ...snap });
  });
  app.post("/api/friends/dm/history", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const friendUserId = typeof req.body?.friendUserId === "string" ? req.body.friendUserId.trim() : "";
    if (!auth || !isValidUserId(friendUserId)) {
      res.status(401).json({ ok: false, messages: [] });
      return;
    }
    if (!areFriends(auth.userId, friendUserId)) {
      res.status(403).json({ ok: false, messages: [], message: "\u063A\u064A\u0631 \u0645\u0635\u0631\u062D \u0628\u0639\u0631\u0636 \u0647\u0630\u0647 \u0627\u0644\u0645\u062D\u0627\u062F\u062B\u0629." });
      return;
    }
    res.json({ ok: true, messages: getDmHistory(auth.userId, friendUserId) });
  });
  app.post("/api/friends/dm/send", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const friendUserId = typeof req.body?.friendUserId === "string" ? req.body.friendUserId.trim() : "";
    const text = sanitizePlainText(req.body?.text, 1e3);
    if (!auth || !isValidUserId(friendUserId) || !text) {
      res.status(401).json({ ok: false, message: "\u0628\u064A\u0627\u0646\u0627\u062A \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629 \u0623\u0648 \u062C\u0644\u0633\u0629 \u0645\u0646\u062A\u0647\u064A\u0629." });
      return;
    }
    if (!dmSendLimiter.check(auth.userId).allowed) {
      res.status(429).json({ ok: false, message: "\u0623\u0631\u0633\u0644\u062A \u0631\u0633\u0627\u0626\u0644 \u0643\u062B\u064A\u0631\u0629 \u0628\u0633\u0631\u0639\u0629. \u062A\u0645\u0647\u0651\u0644 \u0642\u0644\u064A\u0644\u0627\u064B." });
      return;
    }
    if (!areFriends(auth.userId, friendUserId)) {
      res.status(403).json({ ok: false, message: "\u0644\u0633\u062A\u0645 \u0623\u0635\u062F\u0642\u0627\u0621 \u0628\u0639\u062F." });
      return;
    }
    const mod = checkMessageModeration(text, getModerationPolicy());
    if (!mod.allowed) {
      res.status(400).json({ ok: false, message: mod.reason, supportNotice: Boolean(mod.supportNotice) });
      return;
    }
    const tb = getActiveTempBan(auth.userId);
    if (tb.active) {
      res.status(403).json({
        ok: false,
        message: `\u062D\u0633\u0627\u0628\u0643 \u0645\u062D\u0638\u0648\u0631 \u0645\u0624\u0642\u062A\u0627\u064B \u0644\u0645\u062F\u0629 ${Math.ceil(tb.remainingSec / 60)} \u062F\u0642\u064A\u0642\u0629: ${tb.reason}`
      });
      return;
    }
    const recipient = getUser(friendUserId);
    const sender = getUser(auth.userId);
    if (recipient?.secretMode && sender?.staffRole !== "owner" && checkNameQuestionViolation(text)) {
      const banMin = Math.max(1, getSecurityConfig().secretNameBanMinutes || 15);
      const bannedInfo = setUserTempBan(
        auth.userId,
        banMin,
        "\u0645\u062D\u0627\u0648\u0644\u0629 \u0627\u0644\u0633\u0624\u0627\u0644 \u0639\u0646 \u0627\u0633\u0645 \u0645\u0633\u062A\u062E\u062F\u0645 \u0645\u0641\u0639\u0651\u0644 \u0644\u0644\u0648\u0636\u0639 \u0627\u0644\u0633\u0631\u064A",
        "SECRET_NAME_VIOLATION"
      );
      res.status(403).json({
        ok: false,
        tempBanned: true,
        until: bannedInfo?.until,
        remainingSec: bannedInfo?.remainingSec,
        message: `\u0627\u0644\u0648\u0636\u0639 \u0627\u0644\u0633\u0631\u064A \u0645\u0641\u0639\u0651\u0644 \u0644\u0647\u0630\u0627 \u0627\u0644\u0634\u062E\u0635! \u062A\u0645 \u062D\u0638\u0631\u0643 \u0645\u0624\u0642\u062A\u0627\u064B \u0644\u0645\u062F\u0629 ${banMin} \u062F\u0642\u064A\u0642\u0629.`
      });
      return;
    }
    const msg = appendDmMessage(auth.userId, friendUserId, text);
    if (!msg) {
      res.status(400).json({ ok: false, message: "\u062A\u0639\u0630\u0631 \u062D\u0641\u0638 \u0627\u0644\u0631\u0633\u0627\u0644\u0629." });
      return;
    }
    sendToUser(friendUserId, {
      type: "friend:dm_received",
      friendUserId: auth.userId,
      message: msg
    });
    res.json({ ok: true, message: msg });
  });
  app.post("/api/friends/remove", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const friendUserId = typeof req.body?.friendUserId === "string" ? req.body.friendUserId.trim() : "";
    if (!auth || !isValidUserId(friendUserId)) {
      res.status(400).json({ ok: false });
      return;
    }
    removeFriend(auth.userId, friendUserId);
    const snap = getFriendsSnapshot(auth.userId, isUserOnline);
    sendToUser(friendUserId, { type: "friend:list", ...getFriendsSnapshot(friendUserId, isUserOnline) });
    res.json({ ok: true, ...snap });
  });
  app.post("/api/friends/block", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const targetUserId = typeof req.body?.targetUserId === "string" ? req.body.targetUserId.trim() : "";
    if (!auth || !isValidUserId(targetUserId)) {
      res.status(400).json({ ok: false });
      return;
    }
    blockUserForUser(auth.userId, targetUserId);
    const snap = getFriendsSnapshot(auth.userId, isUserOnline);
    sendToUser(targetUserId, { type: "friend:list", ...getFriendsSnapshot(targetUserId, isUserOnline) });
    res.json({ ok: true, ...snap });
  });
  app.post("/api/friends/unblock", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const targetUserId = typeof req.body?.targetUserId === "string" ? req.body.targetUserId.trim() : "";
    if (!auth || !isValidUserId(targetUserId)) {
      res.status(400).json({ ok: false });
      return;
    }
    unblockUserForUser(auth.userId, targetUserId);
    res.json({ ok: true, ...getFriendsSnapshot(auth.userId, isUserOnline) });
  });
  app.post("/api/friends/pin", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const friendUserId = typeof req.body?.friendUserId === "string" ? req.body.friendUserId.trim() : "";
    if (!auth || !isValidUserId(friendUserId)) {
      res.status(400).json({ ok: false });
      return;
    }
    const pinned = togglePinFriend(auth.userId, friendUserId);
    res.json({ ok: true, pinned, ...getFriendsSnapshot(auth.userId, isUserOnline) });
  });
  app.post("/api/friends/report", (req, res) => {
    const auth = resolveAuthUser(req.body || {}, true);
    const friendUserId = typeof req.body?.friendUserId === "string" ? req.body.friendUserId.trim() : "";
    if (!auth || !isValidUserId(friendUserId)) {
      res.status(401).json({ ok: false, message: "\u062C\u0644\u0633\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629 \u0623\u0648 \u0628\u064A\u0627\u0646\u0627\u062A \u063A\u064A\u0631 \u0645\u0643\u062A\u0645\u0644\u0629." });
      return;
    }
    if (friendUserId === auth.userId) {
      res.status(400).json({ ok: false, message: "\u0644\u0627 \u064A\u0645\u0643\u0646\u0643 \u0627\u0644\u0625\u0628\u0644\u0627\u063A \u0639\u0646 \u0646\u0641\u0633\u0643." });
      return;
    }
    if (!reportLimiter.check(auth.userId).allowed) {
      res.status(429).json({ ok: false, message: "\u062A\u0645 \u0628\u0644\u0648\u063A \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0624\u0642\u062A \u0644\u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0628\u0644\u0627\u063A\u0627\u062A. \u062D\u0627\u0648\u0644 \u0644\u0627\u062D\u0642\u0627\u064B." });
      return;
    }
    if (!areFriends(auth.userId, friendUserId)) {
      res.status(403).json({ ok: false, message: "\u064A\u0645\u0643\u0646\u0643 \u0627\u0644\u0625\u0628\u0644\u0627\u063A \u0639\u0646 \u0627\u0644\u0623\u0635\u062F\u0642\u0627\u0621 \u0623\u0648 \u062F\u0627\u062E\u0644 \u0627\u0644\u0645\u062D\u0627\u062F\u062B\u0629 \u0627\u0644\u0645\u0628\u0627\u0634\u0631\u0629 \u0641\u0642\u0637." });
      return;
    }
    const reporter = getOrCreateUser(auth.userId);
    const reported = getUser(friendUserId);
    if (!reported) {
      res.status(404).json({ ok: false, message: "\u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    const history = getDmHistory(auth.userId, friendUserId).slice(-20).map((m) => ({
      senderUserId: m.senderId,
      senderShortCode: m.senderId === reporter.userId ? reporter.shortCode : reported.shortCode,
      text: m.text,
      timestamp: m.timestamp
    }));
    createReportRecord({
      reporterUserId: reporter.userId,
      reporterShortCode: reporter.shortCode,
      reportedUserId: reported.userId,
      reportedShortCode: reported.shortCode,
      reportedGender: reported.gender,
      reason: sanitizePlainText(req.body?.reason, 120) || "\u0625\u0633\u0627\u0621\u0629 \u0641\u064A \u0631\u0633\u0627\u0626\u0644 \u0627\u0644\u0623\u0635\u062F\u0642\u0627\u0621",
      details: sanitizePlainText(req.body?.details, 400),
      transcript: history
    });
    recordUserReport(reported.userId);
    res.json({ ok: true, message: "\u062A\u0645 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0628\u0644\u0627\u063A \u0644\u0645\u0631\u0627\u062C\u0639\u0629 \u0627\u0644\u0625\u062F\u0627\u0631\u0629 \u0628\u0633\u0631\u064A\u0629 \u062A\u0627\u0645\u0629." });
  });
  app.use((req, res, next) => {
    const p = req.path.toLowerCase();
    if (p === "/.env" || p.startsWith("/.env") || p.startsWith("/.git") || p.startsWith("/data/") || p === "/data" || p.startsWith("/server/") || p === "/server.ts" || p === "/server.js" || p === "/package.json" || p === "/bun.lock" || p === "/tsconfig.json" || p === "/metadata.json" || p === "/render.yaml") {
      res.status(404).json({ ok: false, message: "\u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
      return;
    }
    next();
  });
  app.use("/api", (_req, res) => {
    res.status(404).json({ ok: false, message: "\u0627\u0644\u0645\u0633\u0627\u0631 \u063A\u064A\u0631 \u0645\u0648\u062C\u0648\u062F." });
  });
  app.use(
    (err, _req, res, _next) => {
      if (err?.type === "entity.parse.failed") {
        res.status(400).json({ ok: false, message: "\u0635\u064A\u063A\u0629 \u0627\u0644\u0628\u064A\u0627\u0646\u0627\u062A \u0627\u0644\u0645\u0631\u0633\u0644\u0629 \u063A\u064A\u0631 \u0635\u0627\u0644\u062D\u0629." });
        return;
      }
      if (err?.type === "entity.too.large") {
        res.status(413).json({ ok: false, message: "\u062D\u062C\u0645 \u0627\u0644\u0637\u0644\u0628 \u0623\u0643\u0628\u0631 \u0645\u0646 \u0627\u0644\u062D\u062F \u0627\u0644\u0645\u0633\u0645\u0648\u062D." });
        return;
      }
      res.status(err?.status && err.status >= 400 && err.status < 600 ? err.status : 500).json({
        ok: false,
        message: "\u062D\u062F\u062B \u062E\u0637\u0623 \u063A\u064A\u0631 \u0645\u062A\u0648\u0642\u0639 \u0641\u064A \u0627\u0644\u062E\u0627\u062F\u0645."
      });
    }
  );
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path2.resolve(process.cwd(), "dist");
    app.use(express.static(distDir, { dotfiles: "deny" }));
    app.get("*", (_req, res) => {
      res.sendFile(path2.join(distDir, "index.html"));
    });
  }
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  server.on("upgrade", async (req, socket, head) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      if (url.pathname !== "/ws") {
        socket.destroy();
        return;
      }
      if (!isAllowedOrigin(req)) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
      }
      const { ipHash, ipMasked } = getIpIdentity(req);
      if (isIpHashBlocked(ipHash)) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
      }
      if (!wsUpgradeLimiter.check(ipHash).allowed || countWsByIpHash(ipHash) >= MAX_WS_CONNECTIONS_PER_IP) {
        logSecurityEvent({
          type: "FLOOD_BLOCK",
          severity: "warn",
          summary: "\u0631\u0641\u0636 \u0627\u062A\u0635\u0627\u0644 WebSocket \u0644\u062A\u062C\u0627\u0648\u0632 \u062D\u062F \u0627\u0644\u0627\u062A\u0635\u0627\u0644\u0627\u062A \u0627\u0644\u0645\u062A\u0632\u0627\u0645\u0646\u0629",
          ipMasked
        });
        socket.write("HTTP/1.1 429 Too Many Requests\r\n\r\n");
        socket.destroy();
        return;
      }
      const secCfg = getSecurityConfig();
      const expatPass = url.searchParams.get("expatPass") || extractExpatHeader(req);
      const hasExpat = verifyExpatToken(expatPass);
      const geo = await checkRequestGeo(req, hasExpat, {
        iraqOnlyEnabled: secCfg.iraqOnlyEnabled,
        blockVpn: secCfg.blockVpn
      });
      if (!geo.allowed) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req, url);
      });
    } catch {
      socket.destroy();
    }
  });
  wss.on("connection", (ws, req, url) => {
    const { ipHash, ipMasked } = getIpIdentity(req);
    const resumeId = url.searchParams.get("resumeId");
    const reconnectToken = url.searchParams.get("token");
    const userTokenParam = url.searchParams.get("userToken");
    const userUuidParam = url.searchParams.get("userUuid");
    let userId = verifyUserToken(userTokenParam);
    if (!userId && isValidUserId(userUuidParam)) {
      const candidate = userUuidParam.trim();
      if (!getUser(candidate)) {
        userId = candidate;
      }
    }
    if (!userId) {
      userId = `u_${crypto3.randomUUID()}`;
    }
    const storedUser = getOrCreateUser(userId);
    const issuedUserToken = signUserToken(userId);
    let session = null;
    let resumed = false;
    if (resumeId && reconnectToken) {
      const existing = sessions.get(resumeId);
      if (existing && existing.reconnectToken === reconnectToken && existing.userId === userId) {
        if (existing.disconnectTimer) {
          clearTimeout(existing.disconnectTimer);
          existing.disconnectTimer = null;
        }
        if (existing.ws && existing.ws !== ws) {
          try {
            existing.ws.close();
          } catch {
          }
        }
        existing.ws = ws;
        existing.ipHash = ipHash;
        existing.ipMasked = ipMasked;
        session = existing;
        resumed = true;
      }
    }
    if (!session) {
      const clientId = `c_${crypto3.randomBytes(8).toString("hex")}`;
      const newReconnectToken = crypto3.randomBytes(16).toString("hex");
      session = {
        clientId,
        reconnectToken: newReconnectToken,
        userId,
        userToken: issuedUserToken,
        shortCode: storedUser.shortCode,
        gender: storedUser.gender,
        role: storedUser.role || "chat",
        interests: [],
        ipHash,
        ipMasked,
        ws,
        phase: "idle",
        roomId: null,
        lastPartnerUserId: null,
        skipTimestamps: [],
        cooldownUntil: 0,
        queuedAt: 0,
        disconnectTimer: null
      };
      sessions.set(clientId, session);
    }
    const activeSess = session;
    let set = userToClients.get(userId);
    const wasOnline = isUserOnline(userId);
    if (!set) {
      set = /* @__PURE__ */ new Set();
      userToClients.set(userId, set);
    }
    set.add(activeSess.clientId);
    if (!wasOnline) {
      broadcastPresenceToFriends(userId, true);
    }
    broadcastOnlineCount();
    if (storedUser.banned) {
      sendJson(ws, {
        type: "session:banned",
        message: "\u062A\u0645 \u062D\u0638\u0631 \u0648\u0635\u0648\u0644\u0643 \u0645\u0624\u0642\u062A\u0627\u064B \u0628\u0633\u0628\u0628 \u0645\u062E\u0627\u0644\u0641\u0629 \u0642\u0648\u0627\u0639\u062F \u0627\u0644\u0645\u062C\u062A\u0645\u0639.",
        banReason: storedUser.banReason || "\u0645\u062E\u0627\u0644\u0641\u0629 \u0642\u0648\u0627\u0639\u062F \u0627\u0644\u0645\u062C\u062A\u0645\u0639",
        shortCode: storedUser.shortCode
      });
    } else if (resumed) {
      const room = activeSess.roomId ? rooms.get(activeSess.roomId) : null;
      let partnerShortCode = null;
      let partnerGender = null;
      let partnerRole = "chat";
      let partnerBadge = null;
      let partnerStaffRole = null;
      let partnerBio = "";
      let partnerTrustScore = 100;
      let partnerGratitudeCount = 0;
      const secCfg = getSecurityConfig();
      let skipUnlockAt = 0;
      let partnerDisplayName = "";
      let partnerSecretMode = false;
      let partnerOwnerTagline = "";
      if (room) {
        const partnerId = getPartnerClientId(room, activeSess.clientId);
        const partnerSess = sessions.get(partnerId);
        const partnerUser = partnerSess ? getUser(partnerSess.userId) : void 0;
        partnerShortCode = partnerSess?.shortCode ?? null;
        partnerGender = partnerSess?.gender ?? null;
        partnerRole = partnerSess?.role ?? "chat";
        partnerBadge = partnerUser?.badge || null;
        partnerStaffRole = partnerUser?.staffRole || null;
        partnerBio = partnerUser?.bio || "";
        partnerSecretMode = Boolean(partnerUser?.secretMode);
        partnerDisplayName = partnerSecretMode ? "" : partnerUser?.displayName || "";
        partnerOwnerTagline = partnerUser?.staffRole === "owner" ? getOwnerTagline() : "";
        partnerTrustScore = partnerUser?.reputation ?? 100;
        partnerGratitudeCount = partnerUser?.gratitudeCount || 0;
        skipUnlockAt = room.matchedAt + Math.max(0, secCfg.minChatSecondsBeforeSkip || 0) * 1e3;
        sendToClient(partnerId, { type: "chat:partner_reconnected" });
      }
      sendJson(ws, {
        type: "session:resumed",
        clientId: activeSess.clientId,
        reconnectToken: activeSess.reconnectToken,
        userId: activeSess.userId,
        userToken: issuedUserToken,
        shortCode: storedUser.shortCode,
        selfBadge: storedUser.badge || null,
        selfStaffRole: storedUser.staffRole || null,
        selfBio: storedUser.bio || "",
        selfDisplayName: storedUser.displayName || "",
        selfSecretMode: Boolean(storedUser.secretMode),
        announcement: getAnnouncement(),
        ads: getPublicAds(),
        launch: getPublicLaunchConfig(),
        onlineCount: getOnlineCount(),
        activeRooms: rooms.size,
        phase: activeSess.phase,
        partnerGender,
        partnerRole,
        partnerShortCode,
        partnerBadge,
        partnerStaffRole,
        partnerBio,
        partnerDisplayName,
        partnerSecretMode,
        partnerOwnerTagline,
        partnerTrustScore,
        partnerGratitudeCount,
        skipUnlockAt,
        minChatSecondsBeforeSkip: secCfg.minChatSecondsBeforeSkip,
        liveHarmony: room ? computeLiveHarmony(
          room,
          activeSess,
          sessions.get(getPartnerClientId(room, activeSess.clientId))
        ) : null,
        game: room ? personalizeGameState(room, activeSess.clientId) : null,
        pendingInvite: room?.pendingInvite ? {
          game: room.pendingInvite.game,
          from: room.pendingInvite.fromClientId === activeSess.clientId ? "self" : "stranger"
        } : null
      });
    } else {
      sendJson(ws, {
        type: "session:ready",
        clientId: activeSess.clientId,
        reconnectToken: activeSess.reconnectToken,
        userId: activeSess.userId,
        userToken: issuedUserToken,
        shortCode: storedUser.shortCode,
        selfBadge: storedUser.badge || null,
        selfStaffRole: storedUser.staffRole || null,
        selfBio: storedUser.bio || "",
        selfDisplayName: storedUser.displayName || "",
        selfSecretMode: Boolean(storedUser.secretMode),
        announcement: getAnnouncement(),
        ads: getPublicAds(),
        launch: getPublicLaunchConfig(),
        onlineCount: getOnlineCount(),
        activeRooms: rooms.size,
        minChatSecondsBeforeSkip: getSecurityConfig().minChatSecondsBeforeSkip
      });
    }
    ws.on("message", (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      const type = typeof msg.type === "string" ? msg.type : "";
      if (type === "ping") {
        sendJson(ws, { type: "pong" });
        return;
      }
      if (isIpHashBlocked(activeSess.ipHash)) {
        sendJson(ws, {
          type: "session:banned",
          message: "\u062A\u0645 \u062D\u0638\u0631 \u0647\u0630\u0647 \u0627\u0644\u0634\u0628\u0643\u0629 \u0628\u0648\u0627\u0633\u0637\u0629 \u062F\u0631\u0639 \u0627\u0644\u062D\u0645\u0627\u064A\u0629.",
          banReason: "\u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0634\u0628\u0643\u0629 \u0645\u062D\u0638\u0648\u0631 \u0625\u062F\u0627\u0631\u064A\u0627\u064B",
          shortCode: activeSess.shortCode
        });
        return;
      }
      const latestUser = getUser(activeSess.userId);
      if (latestUser?.banned) {
        sendJson(ws, {
          type: "session:banned",
          message: "\u062A\u0645 \u062D\u0638\u0631 \u062D\u0633\u0627\u0628\u0643 \u0628\u0633\u0628\u0628 \u0645\u062E\u0627\u0644\u0641\u0629 \u0642\u0648\u0627\u0639\u062F \u0627\u0644\u0645\u062C\u062A\u0645\u0639.",
          banReason: latestUser.banReason || "\u0645\u062E\u0627\u0644\u0641\u0629 \u0642\u0648\u0627\u0639\u062F \u0627\u0644\u0645\u062C\u062A\u0645\u0639",
          shortCode: latestUser.shortCode
        });
        return;
      }
      const activeTempBan = getActiveTempBan(activeSess.userId);
      if (activeTempBan.active && type !== "session:bye") {
        sendJson(ws, {
          type: "session:temp_banned",
          until: activeTempBan.until,
          remainingSec: activeTempBan.remainingSec,
          reason: activeTempBan.reason
        });
        return;
      }
      switch (type) {
        case "gender:set": {
          const g = msg.gender === "boy" || msg.gender === "girl" ? msg.gender : null;
          if (g) {
            activeSess.gender = g;
            getOrCreateUser(activeSess.userId, g);
          }
          break;
        }
        case "role:set": {
          const r = typeof msg.role === "string" && ALLOWED_ROLES.has(msg.role) ? msg.role : null;
          if (r) {
            activeSess.role = r;
            setUserRole(activeSess.userId, r);
          }
          break;
        }
        case "queue:join": {
          const secCfg = getSecurityConfig();
          const currentUserRecord = getUser(activeSess.userId);
          const isStaffUser = currentUserRecord?.staffRole === "owner" || currentUserRecord?.staffRole === "admin";
          if (secCfg.maintenanceMode && !isStaffUser) {
            sendJson(ws, {
              type: "site:maintenance",
              maintenanceMode: true,
              maintenanceMessage: secCfg.maintenanceMessage,
              maintenanceEta: secCfg.maintenanceEta
            });
            return;
          }
          if (activeSess.cooldownUntil > Date.now()) {
            sendJson(ws, {
              type: "queue:cooldown",
              cooldownUntil: activeSess.cooldownUntil,
              message: "\u062A\u062A\u062E\u0637\u0649 \u0627\u0644\u0645\u062D\u0627\u062F\u062B\u0627\u062A \u0628\u0633\u0631\u0639\u0629 \u0634\u062F\u064A\u062F\u0629. \u064A\u0631\u062C\u0649 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631 \u0642\u0644\u064A\u0644\u0627\u064B \u0642\u0628\u0644 \u0627\u0644\u0628\u062D\u062B \u0645\u062C\u062F\u062F\u0627\u064B."
            });
            return;
          }
          if (activeSess.roomId) {
            const activeRoom = rooms.get(activeSess.roomId);
            const minSkipSec = Math.max(0, secCfg.minChatSecondsBeforeSkip || 0);
            if (activeRoom && minSkipSec > 0) {
              const unlockAt = activeRoom.matchedAt + minSkipSec * 1e3;
              if (Date.now() < unlockAt) {
                const remaining = Math.ceil((unlockAt - Date.now()) / 1e3);
                sendJson(ws, {
                  type: "chat:skip_locked",
                  unlockAt,
                  remainingSec: remaining,
                  message: `\u0627\u0645\u0646\u062D \u0627\u0644\u062C\u0644\u0633\u0629 \u0641\u0631\u0635\u0629 \u0642\u0635\u064A\u0631\u0629! \u0627\u0644\u0628\u062D\u062B \u0639\u0646 \u0634\u062E\u0635 \u062C\u062F\u064A\u062F \u0645\u062A\u0627\u062D \u0628\u0639\u062F ${remaining} \u062B\u0627\u0646\u064A\u0629.`
                });
                return;
              }
            }
            endChatForClient(activeSess.clientId, "skip");
          }
          if (typeof msg.role === "string" && ALLOWED_ROLES.has(msg.role)) {
            activeSess.role = msg.role;
            setUserRole(activeSess.userId, activeSess.role);
          }
          const ints = Array.isArray(msg.interests) ? msg.interests.filter((i) => typeof i === "string" && INTEREST_MAP.has(i)) : [];
          activeSess.interests = [...new Set(ints)];
          activeSess.phase = "searching";
          activeSess.queuedAt = Date.now();
          if (!waitingQueue.includes(activeSess.clientId)) {
            waitingQueue.push(activeSess.clientId);
          }
          sendJson(ws, {
            type: "queue:searching",
            role: activeSess.role,
            roleLabel: ROLE_LABELS[activeSess.role]
          });
          tryMatchmaking();
          break;
        }
        case "queue:leave": {
          removeFromQueue(activeSess.clientId);
          if (activeSess.phase === "searching") {
            activeSess.phase = "idle";
          }
          break;
        }
        case "chat:typing": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          sendToClient(partnerId, {
            type: "chat:typing",
            isTyping: Boolean(msg.isTyping)
          });
          break;
        }
        case "chat:react": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          const messageId = sanitizePlainText(msg.messageId, 64);
          const emoji = typeof msg.emoji === "string" ? msg.emoji : "";
          if (!messageId || !ALLOWED_REACTIONS.has(emoji)) return;
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          room.reactionsCount = (room.reactionsCount || 0) + 1;
          sendJson(ws, { type: "chat:reaction", messageId, emoji, from: "self" });
          sendToClient(partnerId, { type: "chat:reaction", messageId, emoji, from: "stranger" });
          const live = computeLiveHarmony(room, activeSess, sessions.get(partnerId));
          sendJson(ws, { type: "chat:harmony_live", liveHarmony: live });
          sendToClient(partnerId, { type: "chat:harmony_live", liveHarmony: live });
          break;
        }
        case "chat:message": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          const text = sanitizePlainText(msg.text, 1e3);
          const clientMsgId = typeof msg.clientMsgId === "string" ? msg.clientMsgId.slice(0, 64) : void 0;
          const replyTo = msg.replyTo && typeof msg.replyTo === "object" ? {
            id: sanitizePlainText(msg.replyTo.id, 64),
            text: sanitizePlainText(msg.replyTo.text, 120),
            sender: msg.replyTo.sender === "self" ? "self" : "stranger"
          } : null;
          if (!text) return;
          const secCfg = getSecurityConfig();
          if (secCfg.antiFlood) {
            const floodRes = floodGuard.inspect(activeSess.clientId, text);
            if (!floodRes.allowed) {
              logSecurityEvent({
                type: "FLOOD_BLOCK",
                severity: "warn",
                summary: `\u0645\u0646\u0639 \u0633\u0628\u0627\u0645/\u062A\u0643\u0631\u0627\u0631 (${floodRes.reason}) \u0645\u0646 #${activeSess.shortCode}`,
                actorShortCode: activeSess.shortCode,
                ipMasked: activeSess.ipMasked
              });
              sendJson(ws, {
                type: "chat:message_blocked",
                clientMsgId,
                category: floodRes.reason,
                message: floodRes.message || "\u064A\u0631\u062C\u0649 \u0627\u0644\u062A\u0645\u0647\u0651\u0644 \u0641\u064A \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0631\u0633\u0627\u0626\u0644."
              });
              return;
            }
          }
          const mod = checkMessageModeration(text, getModerationPolicy());
          if (!mod.allowed) {
            sendJson(ws, {
              type: "chat:message_blocked",
              clientMsgId,
              category: mod.category,
              supportNotice: Boolean(mod.supportNotice),
              message: mod.reason || "\u062A\u0645 \u0645\u0646\u0639 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0644\u0623\u0646\u0647\u0627 \u062A\u062E\u0627\u0644\u0641 \u0634\u0631\u0648\u0637 \u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645."
            });
            if (!mod.supportNotice) {
              logSecurityEvent({
                type: "MODERATION_BLOCK",
                severity: mod.severity === "high" ? "high" : "warn",
                summary: `\u062D\u062C\u0628 \u0631\u0633\u0627\u0644\u0629 (${mod.category}) \u0645\u0646 #${activeSess.shortCode}`,
                actorShortCode: activeSess.shortCode,
                ipMasked: activeSess.ipMasked
              });
              const banRes = recordModerationStrike(activeSess.userId);
              if (banRes.banned) {
                endChatForClient(activeSess.clientId, "bye");
                sendJson(ws, {
                  type: "session:banned",
                  message: "\u062A\u0645 \u062D\u0638\u0631 \u062D\u0633\u0627\u0628\u0643 \u0628\u0633\u0628\u0628 \u062A\u0643\u0631\u0627\u0631 \u0625\u0631\u0633\u0627\u0644 \u0645\u062D\u062A\u0648\u0649 \u0645\u062E\u0627\u0644\u0641.",
                  banReason: banRes.banReason,
                  shortCode: activeSess.shortCode
                });
              }
            }
            return;
          }
          const msgId = `m_${Date.now()}_${crypto3.randomBytes(3).toString("hex")}`;
          const timestamp = Date.now();
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          const partnerSessCheck = sessions.get(partnerId);
          const partnerUserCheck = partnerSessCheck ? getUser(partnerSessCheck.userId) : void 0;
          const senderUser = getUser(activeSess.userId);
          if (partnerUserCheck?.secretMode && senderUser?.staffRole !== "owner" && checkNameQuestionViolation(text)) {
            const banMin = Math.max(1, secCfg.secretNameBanMinutes || 15);
            const tb = setUserTempBan(
              activeSess.userId,
              banMin,
              "\u0627\u0644\u0633\u0624\u0627\u0644 \u0639\u0646 \u0627\u0633\u0645 \u0645\u0633\u062A\u062E\u062F\u0645 \u0645\u0641\u0639\u0651\u0644 \u0644\u0644\u0648\u0636\u0639 \u0627\u0644\u0633\u0631\u064A",
              "SECRET_NAME_VIOLATION"
            );
            cleanupRoom(room.id);
            activeSess.roomId = null;
            activeSess.phase = "ended";
            if (partnerSessCheck) {
              partnerSessCheck.roomId = null;
              partnerSessCheck.phase = "ended";
              sendToClient(partnerId, {
                type: "chat:partner_left",
                reason: "secret_mode_violation",
                message: "\u062F\u0631\u0639 \u0627\u0644\u0648\u0636\u0639 \u0627\u0644\u0633\u0631\u064A \u062D\u0645\u0627\u0643: \u0623\u0646\u0647\u064A\u0646\u0627 \u0627\u0644\u062C\u0644\u0633\u0629 \u0648\u062D\u0638\u0631\u0646\u0627 \u0627\u0644\u0637\u0631\u0641 \u0627\u0644\u0645\u0642\u0627\u0628\u0644 \u0645\u0624\u0642\u062A\u0627\u064B \u062A\u0644\u0642\u0627\u0626\u064A\u0627\u064B \u0644\u0623\u0646\u0647 \u0633\u0623\u0644 \u0639\u0646 \u0627\u0633\u0645\u0643."
              });
            }
            sendJson(ws, {
              type: "session:temp_banned",
              until: tb?.until || Date.now() + banMin * 6e4,
              remainingSec: tb?.remainingSec || banMin * 60,
              reason: `\u0627\u0644\u0648\u0636\u0639 \u0627\u0644\u0633\u0631\u064A \u0645\u0641\u0639\u0651\u0644 \u0639\u0646\u062F \u0627\u0644\u0637\u0631\u0641 \u0627\u0644\u0645\u0642\u0627\u0628\u0644! \u064A\u064F\u0645\u0646\u0639 \u0627\u0644\u0633\u0624\u0627\u0644 \u0639\u0646 \u0627\u0644\u0627\u0633\u0645 \u2014 \u062A\u0645 \u062D\u0638\u0631\u0643 \u0645\u0624\u0642\u062A\u0627\u064B \u0644\u0645\u062F\u0629 ${banMin} \u062F\u0642\u064A\u0642\u0629.`
            });
            broadcastOnlineCount();
            return;
          }
          room.transcript.push({
            senderUserId: activeSess.userId,
            senderShortCode: activeSess.shortCode,
            text,
            timestamp
          });
          if (room.transcript.length > 30) {
            room.transcript = room.transcript.slice(-30);
          }
          sendJson(ws, {
            type: "chat:message",
            id: msgId,
            clientMsgId,
            text,
            sender: "self",
            senderBadge: senderUser?.badge || null,
            senderStaffRole: senderUser?.staffRole || null,
            timestamp,
            replyTo: replyTo?.id && replyTo.text ? replyTo : void 0
          });
          sendToClient(partnerId, {
            type: "chat:message",
            id: msgId,
            text,
            sender: "stranger",
            senderBadge: senderUser?.badge || null,
            senderStaffRole: senderUser?.staffRole || null,
            timestamp,
            replyTo: replyTo?.id && replyTo.text ? {
              ...replyTo,
              sender: replyTo.sender === "self" ? "stranger" : "self"
            } : void 0
          });
          const liveHarmony = computeLiveHarmony(room, activeSess, partnerSessCheck);
          sendJson(ws, { type: "chat:harmony_live", liveHarmony });
          sendToClient(partnerId, { type: "chat:harmony_live", liveHarmony });
          break;
        }
        case "chat:moderation_hit": {
          const banRes = recordModerationStrike(activeSess.userId);
          if (banRes.banned) {
            endChatForClient(activeSess.clientId, "bye");
            sendJson(ws, {
              type: "session:banned",
              message: "\u062A\u0645 \u062D\u0638\u0631 \u062D\u0633\u0627\u0628\u0643 \u0628\u0633\u0628\u0628 \u062A\u0643\u0631\u0627\u0631 \u0627\u0644\u0645\u062E\u0627\u0644\u0641\u0627\u062A.",
              banReason: banRes.banReason,
              shortCode: activeSess.shortCode
            });
          }
          break;
        }
        case "chat:open_topic": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          const now = Date.now();
          if (room.topicCooldownUntil > now) {
            sendJson(ws, {
              type: "chat:topic_cooldown",
              cooldownUntil: room.topicCooldownUntil
            });
            return;
          }
          const topic = pickRandomIcebreaker(room.lastIcebreakerText);
          room.lastIcebreakerText = topic;
          room.topicCooldownUntil = now + 1e4;
          const payload = {
            type: "chat:icebreaker",
            id: `ice_${now}_${crypto3.randomBytes(2).toString("hex")}`,
            text: topic,
            timestamp: now,
            cooldownUntil: room.topicCooldownUntil
          };
          sendToClient(room.clients[0], payload);
          sendToClient(room.clients[1], payload);
          break;
        }
        case "chat:skip": {
          const now = Date.now();
          const secCfg = getSecurityConfig();
          const minSkipSec = Math.max(0, secCfg.minChatSecondsBeforeSkip || 0);
          if (activeSess.roomId && minSkipSec > 0) {
            const room = rooms.get(activeSess.roomId);
            if (room) {
              const unlockAt = room.matchedAt + minSkipSec * 1e3;
              if (now < unlockAt) {
                const remaining = Math.ceil((unlockAt - now) / 1e3);
                logSecurityEvent({
                  type: "FAST_SKIP_BLOCK",
                  severity: "info",
                  summary: `\u0645\u0646\u0639 \u062A\u062E\u0637\u064A \u0633\u0631\u064A\u0639 \u0645\u0646 #${activeSess.shortCode} (\u0645\u062A\u0628\u0642\u064A ${remaining}\u062B)`,
                  actorShortCode: activeSess.shortCode,
                  ipMasked: activeSess.ipMasked
                });
                sendJson(ws, {
                  type: "chat:skip_locked",
                  unlockAt,
                  remainingSec: remaining,
                  message: `\u0627\u0645\u0646\u062D \u0627\u0644\u062C\u0644\u0633\u0629 \u0641\u0631\u0635\u0629! \u0627\u0644\u062A\u062E\u0637\u064A \u0645\u062A\u0627\u062D \u0628\u0639\u062F ${remaining} \u062B\u0627\u0646\u064A\u0629 \u062D\u062A\u0649 \u0644\u0627 \u062A\u064F\u062D\u0631\u0645 \u0645\u0646 \u062D\u0648\u0627\u0631 \u062D\u0642\u064A\u0642\u064A.`
                });
                return;
              }
            }
          }
          const roomRef = activeSess.roomId ? rooms.get(activeSess.roomId) : null;
          const chatDurationMs = roomRef ? now - roomRef.matchedAt : 0;
          const wasQuickSkip = chatDurationMs < (minSkipSec + 15) * 1e3;
          endChatForClient(activeSess.clientId, "skip");
          if (wasQuickSkip) {
            activeSess.skipTimestamps = activeSess.skipTimestamps.filter((ts) => now - ts < 18e4);
            activeSess.skipTimestamps.push(now);
            const limit = Math.max(1, secCfg.fastSkipLimit || 3);
            if (activeSess.skipTimestamps.length >= limit) {
              const cooldownSec = Math.max(10, secCfg.fastSkipCooldownSec || 45);
              activeSess.cooldownUntil = now + cooldownSec * 1e3;
              activeSess.skipTimestamps = [];
              logSecurityEvent({
                type: "FAST_SKIP_BLOCK",
                severity: "warn",
                summary: `\u062A\u062C\u0645\u064A\u062F \u0628\u062D\u062B \u0645\u0624\u0642\u062A (${cooldownSec}\u062B) \u0644\u0644\u0645\u0633\u062A\u062E\u062F\u0645 #${activeSess.shortCode} \u0628\u0633\u0628\u0628 \u0627\u0644\u062A\u062E\u0637\u064A \u0627\u0644\u0645\u062A\u0643\u0631\u0631`,
                actorShortCode: activeSess.shortCode,
                ipMasked: activeSess.ipMasked
              });
              sendJson(ws, {
                type: "queue:cooldown",
                cooldownUntil: activeSess.cooldownUntil,
                message: `\u0644\u0627\u062D\u0638\u0646\u0627 \u062A\u062E\u0637\u064A\u0627\u064B \u0645\u062A\u0643\u0631\u0631\u0627\u064B \u0648\u0633\u0631\u064A\u0639\u0627\u064B. \u064A\u0631\u062C\u0649 \u0627\u0644\u0627\u0646\u062A\u0638\u0627\u0631 ${cooldownSec} \u062B\u0627\u0646\u064A\u0629 \u0642\u0628\u0644 \u0627\u0644\u0628\u062D\u062B \u0645\u062C\u062F\u062F\u0627\u064B.`
              });
            }
          }
          break;
        }
        case "chat:gratitude": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || room.gratitudeGivenBy.includes(activeSess.userId)) return;
          const tagRaw = String(msg.tag || "");
          const tag = tagRaw === "heard" || tagRaw === "kind" || tagRaw === "funny" || tagRaw === "wise" ? tagRaw : "heard";
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          const partnerSess = sessions.get(partnerId);
          if (!partnerSess) return;
          room.gratitudeGivenBy.push(activeSess.userId);
          const updated = recordGratitudeStamp(partnerSess.userId, tag);
          const labels = {
            heard: "\u0633\u0645\u0639\u0646\u064A \u0628\u0635\u062F\u0642",
            kind: "\u0643\u0644\u0627\u0645\u0647 \u0645\u0631\u064A\u062D \u0648\u0644\u0637\u064A\u0641",
            funny: "\u062F\u0645\u0647 \u062E\u0641\u064A\u0641 \u0648\u0648\u0646\u0651\u0633\u0646\u064A",
            wise: "\u0643\u0644\u0627\u0645\u0647 \u062D\u0643\u064A\u0645 \u0648\u0648\u0627\u0642\u0639\u064A"
          };
          sendJson(ws, { type: "chat:gratitude_sent", tag, label: labels[tag] });
          sendToClient(partnerId, {
            type: "chat:gratitude_received",
            tag,
            label: labels[tag],
            trustScore: updated?.trustScore ?? 100,
            gratitudeCount: updated?.gratitudeCount ?? 1
          });
          const live = computeLiveHarmony(room, activeSess, partnerSess);
          sendJson(ws, { type: "chat:harmony_live", liveHarmony: live });
          sendToClient(partnerId, { type: "chat:harmony_live", liveHarmony: live });
          break;
        }
        case "chat:report": {
          const reason = sanitizePlainText(msg.reason, 120) || "\u0633\u0644\u0648\u0643 \u063A\u064A\u0631 \u0644\u0627\u0626\u0642";
          const details = sanitizePlainText(msg.details, 400);
          endChatForClient(activeSess.clientId, "report", { reason, details });
          break;
        }
        case "session:bye": {
          endChatForClient(activeSess.clientId, "bye");
          break;
        }
        // --- Mini-Games ---
        case "game:invite": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || room.game) return;
          const game = msg.game === "xo" || msg.game === "rps" ? msg.game : null;
          if (!game) return;
          room.pendingInvite = { game, fromClientId: activeSess.clientId };
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          sendJson(ws, { type: "game:invite", game, from: "self" });
          sendToClient(partnerId, { type: "game:invite", game, from: "stranger" });
          break;
        }
        case "game:accept": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || !room.pendingInvite) return;
          if (room.pendingInvite.fromClientId === activeSess.clientId) return;
          const gameType = room.pendingInvite.game;
          room.pendingInvite = null;
          const [c1, c2] = room.clients;
          if (gameType === "xo") {
            const firstIsX = Math.random() < 0.5;
            room.game = {
              type: "xo",
              symbols: {
                [c1]: firstIsX ? "X" : "O",
                [c2]: firstIsX ? "O" : "X"
              },
              turn: "X",
              board: Array(9).fill(null),
              winner: null,
              winningLine: null,
              scores: { [c1]: 0, [c2]: 0 }
            };
          } else {
            room.game = {
              type: "rps",
              round: 1,
              picks: { [c1]: null, [c2]: null },
              winnerClientId: null,
              scores: { [c1]: 0, [c2]: 0 }
            };
          }
          sendToClient(c1, { type: "game:invite_cleared" });
          sendToClient(c2, { type: "game:invite_cleared" });
          broadcastGameState(room);
          break;
        }
        case "game:decline": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || !room.pendingInvite) return;
          room.pendingInvite = null;
          sendToClient(room.clients[0], { type: "game:invite_cleared", declined: true });
          sendToClient(room.clients[1], { type: "game:invite_cleared", declined: true });
          break;
        }
        case "game:close": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          room.game = null;
          room.pendingInvite = null;
          sendToClient(room.clients[0], { type: "game:state", game: null });
          sendToClient(room.clients[1], { type: "game:state", game: null });
          break;
        }
        case "game:xo_move": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || room.game?.type !== "xo") return;
          const g = room.game;
          const idx = typeof msg.index === "number" ? msg.index : -1;
          if (idx < 0 || idx > 8 || g.winner !== null) return;
          const mySymbol = g.symbols[activeSess.clientId];
          if (g.turn !== mySymbol || g.board[idx] !== null) return;
          g.board[idx] = mySymbol;
          const evalRes = evaluateXoBoard(g.board);
          if (evalRes.winner) {
            g.winner = evalRes.winner;
            g.winningLine = evalRes.line;
            if (evalRes.winner === mySymbol) {
              g.scores[activeSess.clientId] = (g.scores[activeSess.clientId] || 0) + 1;
            }
          } else {
            g.turn = g.turn === "X" ? "O" : "X";
          }
          broadcastGameState(room);
          break;
        }
        case "game:xo_rematch": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || room.game?.type !== "xo") return;
          const g = room.game;
          const [c1, c2] = room.clients;
          const oldC1 = g.symbols[c1];
          g.symbols[c1] = oldC1 === "X" ? "O" : "X";
          g.symbols[c2] = oldC1 === "X" ? "X" : "O";
          g.turn = "X";
          g.board = Array(9).fill(null);
          g.winner = null;
          g.winningLine = null;
          broadcastGameState(room);
          break;
        }
        case "game:rps_pick": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || room.game?.type !== "rps") return;
          const g = room.game;
          const choice = msg.choice === "rock" || msg.choice === "paper" || msg.choice === "scissors" ? msg.choice : null;
          if (!choice || g.picks[activeSess.clientId] !== null) return;
          g.picks[activeSess.clientId] = choice;
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          const partnerPick = g.picks[partnerId];
          if (partnerPick) {
            const outcome = evaluateRps(choice, partnerPick);
            if (outcome === "a") {
              g.winnerClientId = activeSess.clientId;
              g.scores[activeSess.clientId] = (g.scores[activeSess.clientId] || 0) + 1;
            } else if (outcome === "b") {
              g.winnerClientId = partnerId;
              g.scores[partnerId] = (g.scores[partnerId] || 0) + 1;
            } else {
              g.winnerClientId = "draw";
            }
          }
          broadcastGameState(room);
          break;
        }
        case "game:rps_rematch": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || room.game?.type !== "rps") return;
          const g = room.game;
          const [c1, c2] = room.clients;
          g.round += 1;
          g.picks = { [c1]: null, [c2]: null };
          g.winnerClientId = null;
          broadcastGameState(room);
          break;
        }
        // --- Friends ---
        case "friend:sync":
        case "friend:list": {
          const snap = getFriendsSnapshot(activeSess.userId, isUserOnline);
          sendJson(ws, { type: "friend:list", ...snap });
          break;
        }
        case "friend:request": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room || !room.friendEligible) return;
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          const partner = sessions.get(partnerId);
          if (!partner) return;
          if (areFriends(activeSess.userId, partner.userId)) {
            sendJson(ws, {
              type: "friend:connected",
              friendUserId: partner.userId,
              friendShortCode: partner.shortCode,
              friendGender: partner.gender,
              addedAt: Date.now()
            });
            return;
          }
          room.friendRequestFrom = activeSess.clientId;
          addPendingFriendRequest(partner.userId, activeSess.userId, activeSess.gender);
          sendJson(ws, { type: "friend:request_sent" });
          sendToClient(partnerId, {
            type: "friend:request_received",
            fromUserId: activeSess.userId,
            fromShortCode: activeSess.shortCode,
            fromGender: activeSess.gender
          });
          break;
        }
        case "friend:respond": {
          const fromUserId = typeof msg.fromUserId === "string" ? msg.fromUserId.trim() : "";
          const accept = Boolean(msg.accept);
          if (!isValidUserId(fromUserId)) return;
          const res = respondFriendRequest(activeSess.userId, fromUserId, accept);
          if (res.accepted) {
            const fromUser = getUser(fromUserId);
            sendJson(ws, {
              type: "friend:connected",
              friendUserId: fromUserId,
              friendShortCode: fromUser?.shortCode || "",
              friendGender: res.friendGender,
              addedAt: res.addedAt
            });
            sendToUser(fromUserId, {
              type: "friend:connected",
              friendUserId: activeSess.userId,
              friendShortCode: activeSess.shortCode,
              friendGender: res.userGender,
              addedAt: res.addedAt
            });
            sendJson(ws, { type: "friend:list", ...getFriendsSnapshot(activeSess.userId, isUserOnline) });
            sendToUser(fromUserId, { type: "friend:list", ...getFriendsSnapshot(fromUserId, isUserOnline) });
          } else {
            sendJson(ws, { type: "friend:request_declined" });
            sendJson(ws, { type: "friend:list", ...getFriendsSnapshot(activeSess.userId, isUserOnline) });
          }
          break;
        }
        case "friend:dm_history": {
          const friendUserId = typeof msg.friendUserId === "string" ? msg.friendUserId.trim() : "";
          if (!isValidUserId(friendUserId)) return;
          sendJson(ws, {
            type: "friend:dm_history",
            friendUserId,
            messages: getDmHistory(activeSess.userId, friendUserId)
          });
          break;
        }
        case "friend:dm_send": {
          const friendUserId = typeof msg.friendUserId === "string" ? msg.friendUserId.trim() : "";
          const text = sanitizePlainText(msg.text, 1e3);
          if (!isValidUserId(friendUserId) || !text) return;
          if (!areFriends(activeSess.userId, friendUserId)) {
            sendJson(ws, { type: "error", message: "\u0644\u0633\u062A\u0645 \u0623\u0635\u062F\u0642\u0627\u0621 \u0628\u0639\u062F." });
            return;
          }
          const mod = checkMessageModeration(text, getModerationPolicy());
          if (!mod.allowed) {
            sendJson(ws, {
              type: "chat:message_blocked",
              supportNotice: Boolean(mod.supportNotice),
              message: mod.reason || "\u062A\u0645 \u0645\u0646\u0639 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0631\u0633\u0627\u0644\u0629 \u0644\u0623\u0646\u0647\u0627 \u062A\u062E\u0627\u0644\u0641 \u0634\u0631\u0648\u0637 \u0627\u0644\u0627\u0633\u062A\u062E\u062F\u0627\u0645."
            });
            return;
          }
          const recipient = getUser(friendUserId);
          const sender = getUser(activeSess.userId);
          if (recipient?.secretMode && sender?.staffRole !== "owner" && checkNameQuestionViolation(text)) {
            const banMin = Math.max(1, getSecurityConfig().secretNameBanMinutes || 15);
            const tb = setUserTempBan(
              activeSess.userId,
              banMin,
              "\u0627\u0644\u0633\u0624\u0627\u0644 \u0639\u0646 \u0627\u0633\u0645 \u0635\u062F\u064A\u0642 \u0645\u0641\u0639\u0651\u0644 \u0644\u0644\u0648\u0636\u0639 \u0627\u0644\u0633\u0631\u064A",
              "SECRET_NAME_VIOLATION"
            );
            sendJson(ws, {
              type: "session:temp_banned",
              until: tb?.until || Date.now() + banMin * 6e4,
              remainingSec: tb?.remainingSec || banMin * 60,
              reason: `\u0627\u0644\u0648\u0636\u0639 \u0627\u0644\u0633\u0631\u064A \u0645\u0641\u0639\u0651\u0644 \u0639\u0646\u062F \u0627\u0644\u0637\u0631\u0641 \u0627\u0644\u0645\u0642\u0627\u0628\u0644! \u062A\u0645 \u062D\u0638\u0631\u0643 \u0645\u0624\u0642\u062A\u0627\u064B \u0644\u0645\u062F\u0629 ${banMin} \u062F\u0642\u064A\u0642\u0629.`
            });
            return;
          }
          const saved = appendDmMessage(activeSess.userId, friendUserId, text);
          if (!saved) return;
          sendJson(ws, {
            type: "friend:dm_sent",
            friendUserId,
            message: saved
          });
          sendToUser(friendUserId, {
            type: "friend:dm_received",
            friendUserId: activeSess.userId,
            message: saved
          });
          break;
        }
        case "chat:block_partner": {
          if (!activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          const partnerSess = sessions.get(partnerId);
          if (partnerSess) {
            blockUserForUser(activeSess.userId, partnerSess.userId);
          }
          endChatForClient(activeSess.clientId, "skip");
          sendJson(ws, { type: "friend:list", ...getFriendsSnapshot(activeSess.userId, isUserOnline) });
          break;
        }
        case "owner:quick_action": {
          const me = getUser(activeSess.userId);
          if (me?.staffRole !== "owner" || !activeSess.roomId) return;
          const room = rooms.get(activeSess.roomId);
          if (!room) return;
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          const partnerSess = sessions.get(partnerId);
          if (!partnerSess) return;
          const action = typeof msg.action === "string" ? msg.action : "";
          if (action === "warn") {
            sendToClient(partnerId, {
              type: "chat:message_blocked",
              message: "\u062A\u0646\u0628\u064A\u0647 \u0631\u0633\u0645\u064A \u0645\u0646 \u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639: \u064A\u0631\u062C\u0649 \u0627\u0644\u0627\u0644\u062A\u0632\u0627\u0645 \u0628\u0622\u062F\u0627\u0628 \u0627\u0644\u062D\u0648\u0627\u0631 \u0641\u064A \u0641\u0636\u0641\u0636."
            });
            sendJson(ws, { type: "owner:action_done", message: "\u062A\u0645 \u0625\u0631\u0633\u0627\u0644 \u062A\u0646\u0628\u064A\u0647 \u0641\u0648\u0631\u064A \u0644\u0644\u0645\u0642\u0627\u0628\u0644." });
          } else if (action === "temp_ban_15") {
            const tb = setUserTempBan(partnerSess.userId, 15, "\u062D\u0638\u0631 \u0633\u0631\u064A\u0639 \u0645\u0646 \u0631\u0627\u0639\u064A \u0627\u0644\u0645\u0648\u0642\u0639 \u062F\u0627\u062E\u0644 \u0627\u0644\u062C\u0644\u0633\u0629");
            endChatForClient(activeSess.clientId, "bye");
            sendToClient(partnerId, {
              type: "session:temp_banned",
              until: tb?.until,
              remainingSec: tb?.remainingSec,
              reason: tb?.reason
            });
            sendJson(ws, { type: "owner:action_done", message: "\u062A\u0645 \u062D\u0638\u0631 \u0627\u0644\u0645\u0633\u062A\u062E\u062F\u0645 \u0645\u0624\u0642\u062A\u0627\u064B \u0644\u0645\u062F\u0629 15 \u062F\u0642\u064A\u0642\u0629." });
          } else if (action === "gift_vip") {
            const vipBadge = { key: "vip", label: "\u0639\u0636\u0648 \u0645\u0645\u064A\u0632", color: "emerald", glow: true };
            setUserBadge(partnerSess.userId, vipBadge);
            sendToClient(partnerId, {
              type: "profile:updated",
              badge: vipBadge,
              staffRole: getUser(partnerSess.userId)?.staffRole || null
            });
            sendJson(ws, { type: "owner:action_done", message: "\u062A\u0645 \u0625\u0647\u062F\u0627\u0621 \u0648\u062F\u062C\u062A \u0639\u0636\u0648 \u0645\u0645\u064A\u0632 \u0644\u0644\u0637\u0631\u0641 \u0627\u0644\u0645\u0642\u0627\u0628\u0644!" });
          }
          break;
        }
      }
    });
    ws.on("close", () => {
      if (activeSess.ws !== ws) return;
      activeSess.ws = null;
      broadcastOnlineCount();
      if (activeSess.roomId && activeSess.phase === "chatting") {
        const room = rooms.get(activeSess.roomId);
        if (room) {
          const partnerId = getPartnerClientId(room, activeSess.clientId);
          sendToClient(partnerId, { type: "chat:partner_reconnecting" });
        }
      } else if (activeSess.phase === "searching") {
        removeFromQueue(activeSess.clientId);
      }
      activeSess.disconnectTimer = setTimeout(() => {
        if (activeSess.ws) return;
        endChatForClient(activeSess.clientId, "disconnect");
        floodGuard.clearClient(activeSess.clientId);
        sessions.delete(activeSess.clientId);
        const cset = userToClients.get(activeSess.userId);
        if (cset) {
          cset.delete(activeSess.clientId);
          if (cset.size === 0) userToClients.delete(activeSess.userId);
        }
        if (!isUserOnline(activeSess.userId)) {
          broadcastPresenceToFriends(activeSess.userId, false);
        }
        broadcastOnlineCount();
      }, RECONNECT_GRACE_MS);
    });
  });
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Fadfad server listening on http://0.0.0.0:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
