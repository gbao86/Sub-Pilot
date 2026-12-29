"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Globe,
  KeyRound,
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
  const { locale, setLocale, theme, setTheme, t, backendOnline, checkBackendHealth, confirm } = useApp();
  const isVi = locale === "vi";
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

  // Change password form
  const [curPassword, setCurPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (newPassword.length < 6) {
      setPwMsg(isVi ? "Mật khẩu mới phải có ít nhất 6 ký tự." : "New password must be at least 6 characters.");
      return;
    }
    setPwSaving(true);
    try {
      await api.changePassword({ current_password: curPassword, new_password: newPassword });
      setCurPassword("");
      setNewPassword("");
      setPwMsg(isVi ? "Đã đổi mật khẩu thành công!" : "Password updated successfully!");
    } catch (err) {
      setPwMsg(err instanceof Error ? err.message : "Failed to change password");
    } finally {
      setPwSaving(false);
    }
  };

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
    const ch = channels.find((c) => c.id === channelId);
    const ok = await confirm({
      title: isVi ? `Xóa kênh "${ch?.name || ""}"?` : `Delete channel "${ch?.name || ""}"?`,
      description: isVi
        ? "Toàn bộ thông tin xác thực đã mã hóa (Token/API Key/Cookies) và lịch đăng gắn với kênh này sẽ bị xóa vĩnh viễn."
        : "Encrypted credentials and any scheduled posts linked to this channel will be permanently deleted.",
      confirmLabel: isVi ? "Xóa kênh" : "Delete channel",
      tone: "danger",
    });
    if (!ok) return;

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
    const prov = providers[index];
    const ok = await confirm({
      title: isVi ? "Thay đổi thứ tự ưu tiên nguồn tải?" : "Reorder downloader provider?",
      description: isVi
        ? `Chuyển "${prov.name}" từ vị trí #${index + 1} sang #${target + 1}. Thay đổi này áp dụng cho toàn hệ thống.`
        : `Move "${prov.name}" from #${index + 1} to #${target + 1}. This affects the global pipeline.`,
      confirmLabel: isVi ? "Cập nhật" : "Update",
      tone: "primary",
    });
    if (!ok) return;

    const reordered = [...providers];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    const updated = reordered.map((p, idx) => ({ ...p, priority: idx + 1 }));
    setProviders(updated);

    try {
      await api.reorderProviders(updated.map((p) => ({ id: p.id, priority: p.priority })));
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : "Failed to reorder providers");
    }
  };

  const handleToggleProvider = async (prov: DownloaderProvider) => {
    const next = !prov.is_active;
    const ok = await confirm({
      title: next
        ? isVi
          ? `Bật nguồn tải "${prov.name}"?`
          : `Enable provider "${prov.name}"?`
        : isVi
          ? `Tắt nguồn tải "${prov.name}"?`
          : `Disable provider "${prov.name}"?`,
      description: isVi
        ? "Cấu hình này ảnh hưởng đến quá trình tải video của toàn hệ thống."
        : "This change affects video downloading across the whole system.",
      confirmLabel: isVi ? "Cập nhật" : "Confirm",
      tone: "primary",
    });
    if (!ok) return;

    setProviders((prev) =>
      prev.map((p) => (p.id === prov.id ? { ...p, is_active: next } : p))
    );
    try {
      await api.updateProvider(prov.id, { is_active: next });
    } catch (err) {
      setFormMsg(err instanceof Error ? err.message : "Failed to update provider");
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
    const okConfirm = await confirm({
      title: isVi ? "Cập nhật địa chỉ Backend API?" : "Update Backend API URL?",
      description: isVi
        ? `Trình duyệt sẽ chuyển sang kết nối tới "${apiUrl.trim()}".`
        : `This browser will connect to "${apiUrl.trim()}".`,
      confirmLabel: isVi ? "Cập nhật & kiểm tra" : "Update & test",
      tone: "primary",
    });
    if (!okConfirm) return;

    setApiBaseUrl(apiUrl);
    const ok = await checkBackendHealth();
    setHealthMsg(ok ? "Connected to Backend API (/health OK)" : "Could not reach Backend API.");
  };

  const formatPublishMode = (mode: PublishMode) => {
    switch (mode) {
      case "tiktok_zernio":
        return "Zernio API";
      case "tiktok_api_draft":
        return "TikTok Official API";
      case "tiktok_playwright":
        return "TikTok Cookies";
      case "facebook_reels_api":
        return "Facebook Graph API";
      default:
        return mode;
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--text)]">
          {t.settings.title}
        </h1>
        <p className="text-sm text-[var(--muted)]">{t.settings.subtitle}</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-6 border-b border-[var(--border)]">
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
            className={`border-b-2 pb-2.5 text-sm font-medium transition-colors duration-150 ${
              tab === item.id
                ? "border-[#121212] text-[var(--text)] dark:border-[#F3F3F1]"
                : "border-transparent text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: CHANNELS */}
      {tab === "channels" && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          {/* Add Channel Form */}
          <form onSubmit={handleAddChannel} className="surface-muted p-5 space-y-4 lg:col-span-5">
            <h2 className="text-base font-semibold text-[var(--text)]">
              {t.settings.addChannel}
            </h2>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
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
                <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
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
                <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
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
              <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
                {t.settings.publishMode}
              </label>
              <select
                value={publishMode}
                onChange={(e) => setPublishMode(e.target.value as PublishMode)}
                className="input-field"
              >
                {platform === "tiktok" ? (
                  <>
                    <option value="tiktok_zernio">TikTok via Zernio (Auto Public, Free 2 kênh)</option>
                    <option value="tiktok_api_draft">TikTok Official API (Mode 1)</option>
                    <option value="tiktok_playwright">TikTok Studio Cookies (Mode 2)</option>
                  </>
                ) : (
                  <option value="facebook_reels_api">Meta Graph API (Facebook Reels)</option>
                )}
              </select>
            </div>

            {publishMode === "facebook_reels_api" ? (
              <div className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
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
                  <label className="mb-1.5 block text-xs font-medium text-[var(--muted)]">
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
                <p className="border-l-2 border-[#D94A27] pl-3 text-xs text-[var(--muted)] leading-relaxed">
                  Tạo tài khoản miễn phí tại <strong className="text-[var(--text)]">zernio.com</strong> (Free 2 kênh), kết nối TikTok rồi dán API Key vào đây để tự đăng công khai kèm caption.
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
                      placeholder="sk_..."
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
              <p className="text-xs font-medium text-[#D94A27] dark:text-[#F06441]">{formMsg}</p>
            )}

            <button type="submit" className="btn-primary w-full">
              <Plus className="h-4 w-4" />
              {t.settings.addChannel}
            </button>
          </form>

          {/* Existing Channels List — Flat Hairline List (no floating card cages) */}
          <div className="lg:col-span-7">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-semibold text-[var(--text)]">
                {locale === "vi" ? `Kênh đã kết nối (${channels.length})` : `Connected channels (${channels.length})`}
              </h2>
            </div>

            {channels.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--border)] px-6 py-10 text-center text-sm text-[var(--muted)]">
                {locale === "vi"
                  ? "Chưa có kênh nào. Thêm kênh đầu tiên ở cột bên trái."
                  : "No channels connected yet. Add your first channel on the left."}
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                {channels.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="truncate text-sm font-semibold text-[var(--text)]">
                        {ch.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--muted)]">
                        <span>{ch.platform === "facebook_reels" ? "Facebook Reels" : "TikTok"}</span>
                        <span>·</span>
                        <span>{formatPublishMode(ch.publish_mode)}</span>
                        <span>·</span>
                        <span>{ch.target_language.toUpperCase()}</span>
                      </div>
                      {ch.proxy_url && (
                        <p className="font-mono text-xs text-[var(--muted)]">Proxy: {ch.proxy_url}</p>
                      )}
                      {cookieResult[ch.id] && (
                        <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                          {cookieResult[ch.id]}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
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
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--border)] text-[var(--muted)] transition-colors duration-150 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 dark:hover:text-rose-400"
                        aria-label={t.common.delete}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DOWNLOADER PROVIDERS */}
      {tab === "providers" && (
        <div className="space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text)]">
              {t.settings.providersTitle}
            </h2>
            <p className="mt-0.5 text-sm text-[var(--muted)]">
              {t.settings.providersDesc}
            </p>
          </div>

          <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {providers.map((prov, idx) => (
              <div
                key={prov.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <span className="w-6 text-xs font-semibold text-[var(--muted)]">
                    #{prov.priority}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-[var(--text)]">
                      {prov.name}
                    </div>
                    <div className="text-xs text-[var(--muted)]">
                      {prov.is_active ? t.settings.active : t.settings.inactive}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-xs text-[var(--muted)]">
                    <span>{t.settings.cooldown}:</span>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={prov.cooldown_seconds}
                      onChange={(e) => void handleCooldownChange(prov, Number(e.target.value))}
                      className="input-field w-16 py-1 text-center text-xs"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => void handleToggleProvider(prov)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors duration-150 ${
                      prov.is_active
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]"
                    }`}
                  >
                    {prov.is_active ? t.settings.active : t.settings.inactive}
                  </button>

                  <div className="inline-flex rounded-md border border-[var(--border)]">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMoveProvider(idx, -1)}
                      className="p-1.5 text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === providers.length - 1}
                      onClick={() => void handleMoveProvider(idx, 1)}
                      className="border-l border-[var(--border)] p-1.5 text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-30"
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
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <div className="space-y-5">
            <h2 className="text-base font-semibold text-[var(--text)]">
              {t.settings.appearanceTitle}
            </h2>

            {/* Connected Segmented Theme Selection */}
            <div className="grid grid-cols-2 rounded-md border border-[var(--border)] bg-[var(--surface)] p-1">
              <button
                type="button"
                onClick={() => setTheme("light")}
                className={`flex items-center justify-center gap-2 rounded py-2 text-sm font-medium transition-colors duration-150 ${
                  theme === "light"
                    ? "bg-[var(--bg)] text-[var(--text)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                <Sun className="h-4 w-4" />
                {t.common.lightMode}
              </button>
              <button
                type="button"
                onClick={() => setTheme("dark")}
                className={`flex items-center justify-center gap-2 rounded py-2 text-sm font-medium transition-colors duration-150 ${
                  theme === "dark"
                    ? "bg-[var(--bg)] text-[var(--text)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                    : "text-[var(--muted)] hover:text-[var(--text)]"
                }`}
              >
                <Moon className="h-4 w-4" />
                {t.common.darkMode}
              </button>
            </div>

            {/* Connected Segmented UI Language */}
            <div>
              <label className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
                <Globe className="h-3.5 w-3.5" />
                {t.common.language}
              </label>
              <div className="grid grid-cols-2 rounded-md border border-[var(--border)] bg-[var(--surface)] p-1">
                <button
                  type="button"
                  onClick={() => setLocale("vi")}
                  className={`rounded py-2 text-sm font-medium transition-colors duration-150 ${
                    locale === "vi"
                      ? "bg-[var(--bg)] text-[var(--text)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  Tiếng Việt (VI)
                </button>
                <button
                  type="button"
                  onClick={() => setLocale("en")}
                  className={`rounded py-2 text-sm font-medium transition-colors duration-150 ${
                    locale === "en"
                      ? "bg-[var(--bg)] text-[var(--text)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                      : "text-[var(--muted)] hover:text-[var(--text)]"
                  }`}
                >
                  English (EN)
                </button>
              </div>
            </div>
          </div>

          {/* API Endpoint */}
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-[var(--muted)]" />
              <h2 className="text-base font-semibold text-[var(--text)]">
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
              <p className="text-xs font-medium text-[var(--muted)]">{healthMsg}</p>
            )}
          </div>

          {/* Change Account Password */}
          <form onSubmit={handleChangePassword} className="space-y-4 border-t border-[var(--border)] pt-6 lg:col-span-2">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[var(--muted)]" />
              <h2 className="text-base font-semibold text-[var(--text)]">
                {isVi ? "Đổi mật khẩu tài khoản" : "Change Account Password"}
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 max-w-xl">
              <input
                type="password"
                required
                autoComplete="current-password"
                value={curPassword}
                onChange={(e) => setCurPassword(e.target.value)}
                placeholder={isVi ? "Mật khẩu hiện tại" : "Current password"}
                className="input-field text-sm"
              />
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={isVi ? "Mật khẩu mới (≥ 6 ký tự)" : "New password (≥ 6 chars)"}
                className="input-field text-sm"
              />
            </div>

            <button type="submit" disabled={pwSaving} className="btn-secondary">
              <KeyRound className="h-4 w-4" />
              {pwSaving
                ? isVi
                  ? "Đang lưu..."
                  : "Saving..."
                : isVi
                ? "Cập nhật mật khẩu"
                : "Update Password"}
            </button>

            {pwMsg && (
              <p className="text-xs font-medium text-[var(--muted)]">{pwMsg}</p>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
