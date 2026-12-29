"use client";

import React from "react";
import { MessageCircle } from "lucide-react";
import { useApp } from "./providers";
import { DEFAULT_ZALO_PHONE, formatZaloDisplay, getZaloUrl } from "@/lib/plans";

export function ZaloFloat() {
  const { locale, publicConfig } = useApp();
  const isVi = locale === "vi";
  const phone = publicConfig?.zalo_phone || DEFAULT_ZALO_PHONE;

  return (
    <a
      href={getZaloUrl(phone)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={isVi ? `Hỗ trợ Zalo ${formatZaloDisplay(phone)}` : `Zalo Support ${formatZaloDisplay(phone)}`}
      className="group fixed bottom-20 right-4 z-40 inline-flex items-center gap-2 rounded-full bg-[#0068FF] px-3.5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-[#0068FF]/25 transition-all duration-150 hover:bg-[#0055D4] hover:shadow-xl md:bottom-5 md:right-5"
    >
      <span className="relative flex h-5 w-5 items-center justify-center">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/40" />
        <MessageCircle className="relative h-5 w-5 fill-white/15" />
      </span>
      <span className="hidden sm:inline text-xs tracking-tight">
        {isVi ? `Zalo ${formatZaloDisplay(phone)}` : `Zalo ${formatZaloDisplay(phone)}`}
      </span>
    </a>
  );
}
