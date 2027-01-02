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
      className="fixed bottom-[4.75rem] right-3.5 z-30 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#0068FF] text-sm font-semibold text-white shadow-lg shadow-[#0068FF]/25 transition-[background-color,box-shadow,transform] duration-150 hover:bg-[#0055D4] hover:shadow-xl sm:h-auto sm:w-auto sm:gap-2 sm:px-3.5 sm:py-2.5 md:bottom-5 md:right-5"
    >
      <MessageCircle className="h-5 w-5 fill-white/15 shrink-0" />
      <span className="hidden sm:inline text-xs tracking-tight tabular-nums">
        {`Zalo ${formatZaloDisplay(phone)}`}
      </span>
    </a>
  );
}
