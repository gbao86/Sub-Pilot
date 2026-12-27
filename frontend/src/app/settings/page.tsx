"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Globe,
  Moon,
  Plus,
  Server,
  ShieldCheck,
  Sun,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { api, getApiBaseUrl, setApiBaseUrl } from "@/lib/api";
import type {
  Channel,
  DownloaderProvider,
  PlatformType,
  PublishMode,
  TargetLanguage,
} from "@/lib/types";

type SettingsTab = "channels" | "providers" | "preferences";

export default function SettingsPage() {
  const { locale, setLocale, theme, setTheme, t, backendOnline, checkBackendHealth } = useApp();
  const [tab, setTab] = useState<SettingsTab>("channels");

  const [channels, setChannels] = useState<Channel[]>([]);
  const [providers, setProviders] = useState<DownloaderProvider[]>([]);
  const [cookieResult, setCookieResult] = useState<Record<string, string>>({});

  // Add Channel form
  const [name, setName] = useState("");
  const [platform, setPlatform] = useState<PlatformType>("tiktok");
  const [publishMode, setPublishMode] = useState<PublishMode>("tiktok_zernio");
  const [defaultLang, setDefaultLang] = useState<TargetLanguage>("vi");
  const [fbPageId, setFbPageId] = useState("");
  const [fbAccessToken, setFbAccessToken] = useState("");
  const [tiktokAccessToken, setTiktokAccessToken] = useState("");
  const [tiktokRefreshToken, setTiktokRefreshToken] = useState("");
  const [tiktokPrivacy, setTiktokPrivacy] = useState("PUBLIC_TO_EVERYONE");
  const [tiktokDirectPost, setTiktokDirectPost] = useState(true);
  const [zernioApiKey, setZernioApiKey] = useState("");
  const [zernioAccountId, setZernioAccountId] = useState("");
  const [zernioAccounts, setZernioAccounts] = useState<Array<{ id: string; username: string }>>([]);
  const [loadingZernio, setLoadingZernio] = useState(false);
  const [credentialsText, setCredentialsText] = useState('[{"name": "sessionid", "value": ""}]');
  const [proxyUrl, setProxyUrl] = useState("");
  const [formMsg, setFormMsg] = useState<string | null>(null);

  // API Endpoint setting
  const [apiUrl, setApiUrl] = useState("");
  const [healthMsg, setHealthMsg] = useState<string | null>(null);

  useEffect(() => {
    setApiUrl(getApiBaseUrl());
    const load = async () => {
      try {
        const [ch, pr] = await Promise.all([api.listChannels(), api.listProviders()]);
        setChannels(ch);
        setProviders(pr);
      } catch (err) {
        setFormMsg(err instanceof Error ? err.message : "Failed to load settings from Backend API");
      }
    };
    void load();
  }, [backendOnline]);

  const handlePlatformChange = (p: PlatformType) => {
    setPlatform(p);
    setPublishMode(p === "facebook_reels" ? "facebook_reels_api" : "tiktok_zernio");
  };

  const handleFetchZernioAccounts = async () => {
    if (!zernioApiKey.trim()) {
      setFormMsg("Vui lòng nhập Zernio API Key trước.");
      return;
    }
    setLoadingZernio(true);
    setFormMsg(null);
    try {
      const res = await api.listZernioAccounts(zernioApiKey.trim());
      setZernioAccounts(res.accounts);
      if (res.accounts.length > 0) {
        setZernioAccountId(res.accounts[0].id);
        if (!name.trim()) setName(`TikTok - ${res.accounts[0].username}`);
        setFormMsg(`Tìm thấy ${res.accounts.length} kênh TikTok trên Zernio.`);
      } else {
        setFormMsg("Không tìm thấy kênh TikTok nào trên Zernio. Hãy kết nối kênh TikTok trên dashboard Zernio trước.");
      }
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : "Không tải được danh sách kênh Zernio");
    } finally {
      setLoadingZernio(false);
    }
  };

  const handleAddChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    let parsedCreds: Record<string, unknown> | unknown[];
    if (publishMode === "facebook_reels_api") {
      if (!fbPageId.trim() || !fbAccessToken.trim()) {
        setFormMsg("Vui lòng nhập đủ Facebook Page ID và Page Access Token.");
        return;
      }
      parsedCreds = { page_id: fbPageId.trim(), page_access_token: fbAccessToken.trim() };
    } else if (publishMode === "tiktok_zernio") {
      if (!zernioApiKey.trim() || !zernioAccountId.trim()) {
        setFormMsg("Vui lòng nhập đủ Zernio API Key và TikTok Account ID.");
        return;
      }
      parsedCreds = {
        api_key: zernioApiKey.trim(),
        account_id: zernioAccountId.trim(),
        privacy_level: tiktokPrivacy,
      };
    } else if (publishMode === "tiktok_api_draft") {
      if (!tiktokAccessToken.trim()) {
        setFormMsg("Vui lòng nhập TikTok Access Token (hoặc kết nối qua OAuth).");
        return;
      }
      parsedCreds = {
        access_token: tiktokAccessToken.trim(),
        refresh_token: tiktokRefreshToken.trim(),
        privacy_level: tiktokPrivacy,
        direct_post: tiktokDirectPost,
      };
    } else {
      try {
        parsedCreds = JSON.parse(credentialsText);
      } catch {
        setFormMsg("Cookies JSON không hợp lệ — hãy dán đúng mảng JSON xuất từ Cookie-Editor.");
        return;
      }
    }

    try {
      const created = await api.createChannel({
        name: name.trim(),
        platform,
        publish_mode: publishMode,
        target_language: defaultLang,
        credentials: parsedCreds,
        proxy_url: proxyUrl.trim() || null,
      });
      setChannels((prev) => [created, ...prev]);
      setName("");
      setFbPageId("");
      setFbAccessToken("");
      setTiktokAccessToken("");
      setTiktokRefreshToken("");
      setZernioApiKey("");
      setZernioAccountId("");
      setZernioAccounts([]);
      setProxyUrl("");
      setFormMsg("Channel saved (credentials encrypted with AES-256).");
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : "Failed to save channel");
    }
  };

  const handleConnectTikTokOAuth = async () => {
    setFormMsg(null);
    try {
      const returnUrl = `${window.location.origin}/settings`;
      const res = await api.getTikTokOAuthUrl({
        channelName: name.trim() || "TikTok Channel",
        targetLanguage: defaultLang,
        returnUrl,
      });
      window.location.href = res.auth_url;
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : "Failed to start TikTok OAuth");
    }
  };

  const handleTestCookies = async (channelId: string) => {
    try {
      const res = await api.testChannelCookies(channelId);
      setCookieResult((prev) => ({
        ...prev,
        [channelId]: res.valid ? `Valid (${res.cookie_count} cookies)` : `Invalid: ${res.reason}`,
      }));
    } catch (err) {
      setCookieResult((prev) => ({
        ...prev,
        [channelId]: err instanceof Error ? err.message : "Cookie test failed",
      }));
    }
  };

  const handleDeleteChannel = async (channelId: string) => {
    try {
      await api.deleteChannel(channelId);
      setChannels((prev) => prev.filter((c) => c.id !== channelId));
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : "Failed to delete channel");
    }
  };

  const handleMoveProvider = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= providers.length) return;
    const reordered = [...providers];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const updated = reordered.map((p, idx) => ({ ...p, priority: idx + 1 }));
    setProviders(updated);

    try {
      await api.reorderProviders(updated.map((p) => ({ id: p.id, priority: p.priority })));
    } catch {
      // keep local order in preview mode
    }
  };

  const handleToggleProvider = async (prov: DownloaderProvider) => {
    const next = !prov.is_active;
    setProviders((prev) =>
      prev.map((p) => (p.id === prov.id ? { ...p, is_active: next } : p))
    );
    try {
      await api.updateProvider(prov.id, { is_active: next });
    } catch {
      // ignore offline
    }
  };

  const handleCooldownChange = async (prov: DownloaderProvider, seconds: number) => {
    setProviders((prev) =>
      prev.map((p) => (p.id === prov.id ? { ...p, cooldown_seconds: seconds } : p))
    );
    try {
      await api.updateProvider(prov.id, { cooldown_seconds: seconds });
    } catch {
      // ignore offline
    }
  };

  const handleSaveApiUrl = async () => {
    setApiBaseUrl(apiUrl);
    const ok = await checkBackendHealth();
    setHealthMsg(ok ? "Connected to Backend API (/health OK)" : "Could not reach Backend API.");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          {t.settings.title}
        </h1>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">{t.settings.subtitle}</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-zinc-200 dark:border-zinc-800">
        {(
          [
            { id: "channels", label: t.settings.tabs.channels },
            { id: "providers", label: t.settings.tabs.providers },
            { id: "preferences", label: t.settings.tabs.preferences },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition ${
              tab === item.id
                ? "border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400"
                : "border-transparent text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: CHANNELS */}
      {tab === "channels" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Add Channel Form */}
          <form onSubmit={handleAddChannel} className="surface-card p-5 space-y-4 lg:col-span-5">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {t.settings.addChannel}
            </h2>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                {t.settings.channelName}
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Review Đời Sống VN"
                className="input-field"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  {t.settings.platform}
                </label>
                <select
                  value={platform}
                  onChange={(e) => handlePlatformChange(e.target.value as PlatformType)}
                  className="input-field"
                >
                  <option value="tiktok">TikTok</option>
                  <option value="facebook_reels">Facebook Reels</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  {t.settings.defaultLang}
                </label>
                <select
                  value={defaultLang}
                  onChange={(e) => setDefaultLang(e.target.value as TargetLanguage)}
                  className="input-field"
                >
                  <option value="vi">Tiếng Việt (VI)</option>
                  <option value="en">English (EN)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                {t.settings.publishMode}
              </label>
              <select
                value={publishMode}
                onChange={(e) => setPublishMode(e.target.value as PublishMode)}
                className="input-field"
              >
                {platform === "tiktok" ? (
                  <>
                    <option value="tiktok_zernio">TikTok 3rd-Party API (Zernio - Auto Public, Free 2 kênh)</option>
                    <option value="tiktok_api_draft">TikTok Official API (Mode 1 - Direct Post + Caption / Fallback Nháp)</option>
                    <option value="tiktok_playwright">Playwright Auto 100% (Mode 2 - Cookies)</option>
                  </>
                ) : (
                  <option value="facebook_reels_api">Meta Graph API (Facebook Reels)</option>
                )}
              </select>
            </div>

            {publishMode === "facebook_reels_api" ? (
              <div className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Facebook Page ID
                  </label>
                  <input
                    required
                    value={fbPageId}
                    onChange={(e) => setFbPageId(e.target.value)}
                    placeholder="e.g. 102938475610293"
                    className="input-field font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Page Access Token (Meta Graph API)
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={fbAccessToken}
                    onChange={(e) => setFbAccessToken(e.target.value)}
                    placeholder="EAAG..."
                    className="input-field font-mono text-xs"
                  />
                </div>
              </div>
            ) : publishMode === "tiktok_zernio" ? (
              <div className="space-y-3">
                <p className="rounded-lg border border-indigo-200/70 bg-indigo-50/50 px-3 py-2 text-[11px] text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950/40 dark:text-indigo-200">
                  Tạo tài khoản miễn phí tại <b>zernio.com</b> (Free 2 kênh), kết nối TikTok rồi dán API Key vào đây để tự động đăng công khai kèm caption mà không cần TikTok Dev duyệt.
                </p>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Zernio API Key
                  </label>
                  <div className="flex gap-2">
                    <input
                      required
                      value={zernioApiKey}
                      onChange={(e) => setZernioApiKey(e.target.value)}
                      placeholder="zn_live_..."
                      className="input-field font-mono text-xs"
                    />
                    <button
                      type="button"
                      disabled={loadingZernio}
                      onClick={() => void handleFetchZernioAccounts()}
                      className="btn-secondary shrink-0 text-xs"
                    >
                      {loadingZernio ? "..." : "Tải kênh"}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Zernio TikTok Account ID
                  </label>
                  {zernioAccounts.length > 0 ? (
                    <select
                      required
                      value={zernioAccountId}
                      onChange={(e) => setZernioAccountId(e.target.value)}
                      className="input-field font-mono text-xs"
                    >
                      {zernioAccounts.map((acc) => (
                        <option key={acc.id} value={acc.id}>
                          @{acc.username} ({acc.id})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      value={zernioAccountId}
                      onChange={(e) => setZernioAccountId(e.target.value)}
                      placeholder="acc_... (hoặc bấm Tải kênh ở trên)"
                      className="input-field font-mono text-xs"
                    />
                  )}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Quyền riêng tư (Privacy)
                  </label>
                  <select
                    value={tiktokPrivacy}
                    onChange={(e) => setTiktokPrivacy(e.target.value)}
                    className="input-field text-xs"
                  >
                    <option value="PUBLIC_TO_EVERYONE">Công khai (PUBLIC_TO_EVERYONE)</option>
                    <option value="MUTUAL_FOLLOW_FRIENDS">Bạn bè (MUTUAL_FOLLOW_FRIENDS)</option>
                    <option value="SELF_ONLY">Chỉ mình tôi (SELF_ONLY)</option>
                  </select>
                </div>
              </div>
            ) : publishMode === "tiktok_api_draft" ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => void handleConnectTikTokOAuth()}
                  className="btn-secondary w-full border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800 hover:text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                >
                  Kết nối TikTok 1-click (OAuth)
                </button>
                <div className="text-center text-[11px] text-zinc-400">
                  — hoặc dán token thủ công bên dưới —
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    TikTok Access Token
                  </label>
                  <input
                    required
                    value={tiktokAccessToken}
                    onChange={(e) => setTiktokAccessToken(e.target.value)}
                    placeholder="act.xxxx..."
                    className="input-field font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    TikTok Refresh Token (auto-refresh)
                  </label>
                  <input
                    value={tiktokRefreshToken}
                    onChange={(e) => setTiktokRefreshToken(e.target.value)}
                    placeholder="rft.xxxx..."
                    className="input-field font-mono text-xs"
                  />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      Privacy (Direct Post)
                    </label>
                    <select
                      value={tiktokPrivacy}
                      onChange={(e) => setTiktokPrivacy(e.target.value)}
                      className="input-field text-xs"
                    >
                      <option value="PUBLIC_TO_EVERYONE">Công khai (Public)</option>
                      <option value="SELF_ONLY">Riêng tư (Sandbox)</option>
                      <option value="MUTUAL_FOLLOW_FRIENDS">Bạn bè</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 pt-5 text-xs text-zinc-600 dark:text-zinc-400">
                    <input
                      type="checkbox"
                      checked={tiktokDirectPost}
                      onChange={(e) => setTiktokDirectPost(e.target.checked)}
                    />
                    Tự đăng kèm Caption
                  </label>
                </div>
              </div>
            ) : (
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  TikTok Cookies JSON (xuất từ Cookie-Editor)
                </label>
                <textarea
                  rows={3}
                  value={credentialsText}
                  onChange={(e) => setCredentialsText(e.target.value)}
                  className="input-field font-mono text-xs"
                />
              </div>
            )}

            {publishMode === "tiktok_playwright" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  {t.settings.proxyUrl}
                </label>
                <input
                  value={proxyUrl}
                  onChange={(e) => setProxyUrl(e.target.value)}
                  placeholder="http://user:pass@isp-proxy:8080"
                  className="input-field font-mono text-xs"
                />
              </div>
            )}

            {formMsg && (
              <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">{formMsg}</p>
            )}

            <button type="submit" className="btn-primary w-full">
              <Plus className="h-4 w-4" />
              {t.settings.addChannel}
            </button>
          </form>

          {/* Existing Channels List */}
          <div className="space-y-3 lg:col-span-7">
            {channels.map((ch) => (
              <div
                key={ch.id}
                className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {ch.name}
                    </span>
                    <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-[11px] uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {ch.target_language}
                    </span>
                    <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                      {ch.publish_mode}
                    </span>
                  </div>
                  {ch.proxy_url && (
                    <p className="font-mono text-xs text-zinc-400">Proxy: {ch.proxy_url}</p>
                  )}
                  {cookieResult[ch.id] && (
                    <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                      {cookieResult[ch.id]}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {ch.publish_mode === "tiktok_playwright" && (
                    <button
                      type="button"
                      onClick={() => void handleTestCookies(ch.id)}
                      className="btn-secondary text-xs py-1.5"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {t.settings.testCookies}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDeleteChannel(ch.id)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 dark:border-zinc-800"
                    aria-label={t.common.delete}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: DOWNLOADER PROVIDERS */}
      {tab === "providers" && (
        <div className="surface-card p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {t.settings.providersTitle}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              {t.settings.providersDesc}
            </p>
          </div>

          <div className="divide-y divide-zinc-100 rounded-lg border border-zinc-200/80 dark:divide-zinc-800 dark:border-zinc-800">
            {providers.map((prov, idx) => (
              <div
                key={prov.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-100 font-mono text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                    #{prov.priority}
                  </span>
                  <div>
                    <div className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {prov.name}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {prov.is_active ? t.settings.active : t.settings.inactive}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                    <span>{t.settings.cooldown}:</span>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={prov.cooldown_seconds}
                      onChange={(e) => void handleCooldownChange(prov, Number(e.target.value))}
                      className="input-field w-16 py-1 text-center font-mono text-xs"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => void handleToggleProvider(prov)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                      prov.is_active
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : "border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-700 dark:bg-zinc-800"
                    }`}
                  >
                    {prov.is_active ? t.settings.active : t.settings.inactive}
                  </button>

                  <div className="inline-flex rounded-lg border border-zinc-200 dark:border-zinc-800">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMoveProvider(idx, -1)}
                      className="p-1.5 text-zinc-500 hover:text-zinc-900 disabled:opacity-30 dark:hover:text-zinc-100"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === providers.length - 1}
                      onClick={() => void handleMoveProvider(idx, 1)}
                      className="border-l border-zinc-200 p-1.5 text-zinc-500 hover:text-zinc-900 disabled:opacity-30 dark:border-zinc-800 dark:hover:text-zinc-100"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: APPEARANCE, LANGUAGE & API */}
      {tab === "preferences" && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="surface-card p-5 space-y-5">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {t.settings.appearanceTitle}
            </h2>

            {/* Theme Selection */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`flex items-center gap-2.5 rounded-xl border p-3.5 text-sm font-medium transition ${
                  theme === "light"
                    ? "border-indigo-600 bg-indigo-50/70 text-indigo-700 dark:border-indigo-400"
                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#0F1115] dark:text-zinc-300"
                }`}
              >
                <Sun className="h-4 w-4" />
                {t.common.lightMode}
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`flex items-center gap-2.5 rounded-xl border p-3.5 text-sm font-medium transition ${
                  theme === "dark"
                    ? "border-indigo-500 bg-indigo-950/60 text-indigo-200"
                    : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-[#0F1115] dark:text-zinc-300"
                }`}
              >
                <Moon className="h-4 w-4" />
                {t.common.darkMode}
              </button>
            </div>

            {/* UI Language */}
            <div>
              <label className="mb-2 flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                <Globe className="h-3.5 w-3.5" />
                {t.common.language}
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setLocale("vi")}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                    locale === "vi"
                      ? "border-indigo-600 bg-indigo-50/70 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200"
                      : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-[#0F1115] dark:text-zinc-300"
                  }`}
                >
                  Tiếng Việt (VI)
                </button>
                <button
                  type="button"
                  onClick={() => setLocale("en")}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                    locale === "en"
                      ? "border-indigo-600 bg-indigo-50/70 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/50 dark:text-indigo-200"
                      : "border-zinc-200 bg-white text-zinc-600 dark:border-zinc-800 dark:bg-[#0F1115] dark:text-zinc-300"
                  }`}
                >
                  English (EN)
                </button>
              </div>
            </div>
          </div>

          {/* API Endpoint */}
          <div className="surface-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-zinc-500" />
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {t.settings.apiEndpoint}
              </h2>
            </div>

            <input
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="https://your-modal-app.modal.run"
              className="input-field font-mono text-xs"
            />

            <button
              type="button"
              onClick={() => void handleSaveApiUrl()}
              className="btn-primary"
            >
              <CheckCircle2 className="h-4 w-4" />
              {t.settings.checkHealth}
            </button>

            {healthMsg && (
              <p className="text-xs font-medium text-zinc-600 dark:text-zinc-300">{healthMsg}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
