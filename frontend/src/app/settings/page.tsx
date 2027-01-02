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
  RotateCcw,
  Server,
  ShieldCheck,
  Sun,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { VietQRModal } from "@/components/vietqr-modal";
import {
  api,
  getApiBaseUrl,
  getDefaultApiBaseUrl,
  resetApiBaseUrl,
  setApiBaseUrl,
  type HealthPingResult,
} from "@/lib/api";
import { getPlanDisplayName } from "@/lib/plans";
import type {
  Channel,
  DownloaderProvider,
  PlatformType,
  PublishMode,
  TargetLanguage,
} from "@/lib/types";

type SettingsTab = "channels" | "preferences" | "providers" | "system";

export default function SettingsPage() {
  const {
    locale,
    setLocale,
    theme,
    setTheme,
    t,
    user,
    backendOnline,
    checkBackendHealth,
    confirm,
  } = useApp();
  const isVi = locale === "vi";
  const isAdmin = user?.role === "admin";

  const [tab, setTab] = useState<SettingsTab>("channels");
  const [renewOpen, setRenewOpen] = useState(false);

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
  const [formError, setFormError] = useState(false);

  // Admin System & API state
  const [apiUrl, setApiUrl] = useState("");
  const [defaultApiUrl, setDefaultApiUrl] = useState("");
  const [pinging, setPinging] = useState(false);
  const [lastPing, setLastPing] = useState<HealthPingResult | null>(null);

  // Change password form
  const [curPassword, setCurPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwError, setPwError] = useState(false);
  const [pwSaving, setPwSaving] = useState(false);

  // Enforce role boundary on active tab
  useEffect(() => {
    if (!isAdmin && (tab === "providers" || tab === "system")) {
      setTab("channels");
    }
  }, [isAdmin, tab]);

  // Load settings scoped strictly by role (never fetch admin providers for regular users)
  useEffect(() => {
    if (!user) return;
    setDefaultApiUrl(getDefaultApiBaseUrl());
    setApiUrl(getApiBaseUrl());

    const load = async () => {
      try {
        if (isAdmin) {
          const [ch, pr] = await Promise.all([api.listChannels(), api.listProviders()]);
          setChannels(ch);
          setProviders(pr);
        } else {
          const ch = await api.listChannels();
          setChannels(ch);
          setProviders([]);
        }
      } catch (err) {
        setFormError(true);
        setFormMsg(
          err instanceof Error
            ? err.message
            : isVi
              ? "Không tải được cấu hình từ máy chủ."
              : "Failed to load settings from server."
        );
      }
    };
    void load();
  }, [user, isAdmin, backendOnline, isVi]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    setPwError(false);
    if (newPassword.length < 6) {
      setPwError(true);
      setPwMsg(
        isVi
          ? "Mật khẩu mới phải có ít nhất 6 ký tự."
          : "New password must be at least 6 characters."
      );
      return;
    }
    setPwSaving(true);
    try {
      await api.changePassword({ current_password: curPassword, new_password: newPassword });
      setCurPassword("");
      setNewPassword("");
      setPwMsg(isVi ? "Đã cập nhật mật khẩu thành công." : "Password updated successfully.");
    } catch (err) {
      setPwError(true);
      setPwMsg(
        err instanceof Error
          ? err.message
          : isVi
            ? "Không thể đổi mật khẩu."
            : "Failed to change password."
      );
    } finally {
      setPwSaving(false);
    }
  };

  const handlePlatformChange = (p: PlatformType) => {
    setPlatform(p);
    setPublishMode(p === "facebook_reels" ? "facebook_reels_api" : "tiktok_zernio");
  };

  const handleFetchZernioAccounts = async () => {
    if (!zernioApiKey.trim()) {
      setFormError(true);
      setFormMsg(isVi ? "Vui lòng nhập Zernio API Key trước." : "Enter your Zernio API Key first.");
      return;
    }
    setLoadingZernio(true);
    setFormMsg(null);
    setFormError(false);
    try {
      const res = await api.listZernioAccounts(zernioApiKey.trim());
      setZernioAccounts(res.accounts);
      if (res.accounts.length > 0) {
        setZernioAccountId(res.accounts[0].id);
        if (!name.trim()) setName(`TikTok - ${res.accounts[0].username}`);
        setFormMsg(
          isVi
            ? `Tìm thấy ${res.accounts.length} kênh TikTok trên Zernio.`
            : `Found ${res.accounts.length} TikTok account(s) on Zernio.`
        );
      } else {
        setFormError(true);
        setFormMsg(
          isVi
            ? "Không tìm thấy kênh TikTok nào trên Zernio. Hãy kết nối kênh trên dashboard Zernio trước."
            : "No TikTok accounts found on Zernio. Connect an account in your Zernio dashboard first."
        );
      }
    } catch (err) {
      setFormError(true);
      setFormMsg(
        err instanceof Error
          ? err.message
          : isVi
            ? "Không tải được danh sách kênh Zernio."
            : "Failed to fetch Zernio accounts."
      );
    } finally {
      setLoadingZernio(false);
    }
  };

  const handleAddChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormMsg(null);
    setFormError(false);

    let parsedCreds: Record<string, unknown> | unknown[];
    if (publishMode === "facebook_reels_api") {
      if (!fbPageId.trim() || !fbAccessToken.trim()) {
        setFormError(true);
        setFormMsg(
          isVi
            ? "Vui lòng nhập đủ Facebook Page ID và Page Access Token."
            : "Please enter both Facebook Page ID and Page Access Token."
        );
        return;
      }
      parsedCreds = { page_id: fbPageId.trim(), page_access_token: fbAccessToken.trim() };
    } else if (publishMode === "tiktok_zernio") {
      if (!zernioApiKey.trim() || !zernioAccountId.trim()) {
        setFormError(true);
        setFormMsg(
          isVi
            ? "Vui lòng nhập đủ Zernio API Key và TikTok Account ID."
            : "Please enter both Zernio API Key and TikTok Account ID."
        );
        return;
      }
      parsedCreds = {
        api_key: zernioApiKey.trim(),
        account_id: zernioAccountId.trim(),
        privacy_level: tiktokPrivacy,
      };
    } else if (publishMode === "tiktok_api_draft") {
      if (!tiktokAccessToken.trim()) {
        setFormError(true);
        setFormMsg(
          isVi
            ? "Vui lòng nhập TikTok Access Token hoặc kết nối qua OAuth."
            : "Enter your TikTok Access Token or connect via OAuth."
        );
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
        setFormError(true);
        setFormMsg(
          isVi
            ? "Cookies JSON không hợp lệ. Hãy dán đúng mảng JSON xuất từ Cookie-Editor."
            : "Invalid cookies JSON. Paste the JSON array exported from Cookie-Editor."
        );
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
      setFormMsg(
        isVi
          ? "Đã lưu kênh đăng. Thông tin xác thực được mã hóa bằng AES-256."
          : "Channel saved. Credentials are encrypted with AES-256."
      );
    } catch (err) {
      setFormError(true);
      setFormMsg(err instanceof Error ? err.message : "Failed to save channel");
    }
  };

  const handleConnectTikTokOAuth = async () => {
    setFormMsg(null);
    setFormError(false);
    try {
      const returnUrl = `${window.location.origin}/settings`;
      const res = await api.getTikTokOAuthUrl({
        channelName: name.trim() || "TikTok Channel",
        targetLanguage: defaultLang,
        returnUrl,
      });
      window.location.href = res.auth_url;
    } catch (err) {
      setFormError(true);
      setFormMsg(err instanceof Error ? err.message : "Failed to start TikTok OAuth");
    }
  };

  const handleTestCookies = async (channelId: string) => {
    try {
      const res = await api.testChannelCookies(channelId);
      setCookieResult((prev) => ({
        ...prev,
        [channelId]: res.valid
          ? isVi
            ? `Hợp lệ (${res.cookie_count} cookies)`
            : `Valid (${res.cookie_count} cookies)`
          : isVi
            ? `Không hợp lệ: ${res.reason}`
            : `Invalid: ${res.reason}`,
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
        ? "Toàn bộ thông tin xác thực đã mã hóa và lịch đăng gắn với kênh này sẽ bị xóa vĩnh viễn."
        : "Encrypted credentials and any scheduled posts linked to this channel will be permanently deleted.",
      confirmLabel: isVi ? "Xóa kênh" : "Delete channel",
      tone: "danger",
    });
    if (!ok) return;

    try {
      await api.deleteChannel(channelId);
      setChannels((prev) => prev.filter((c) => c.id !== channelId));
    } catch (err) {
      setFormError(true);
      setFormMsg(err instanceof Error ? err.message : "Failed to delete channel");
    }
  };

  const handleMoveProvider = async (index: number, direction: -1 | 1) => {
    if (!isAdmin) return;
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
      setFormError(true);
      setFormMsg(err instanceof Error ? err.message : "Failed to reorder providers");
    }
  };

  const handleToggleProvider = async (prov: DownloaderProvider) => {
    if (!isAdmin) return;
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

    setProviders((prev) => prev.map((p) => (p.id === prov.id ? { ...p, is_active: next } : p)));
    try {
      await api.updateProvider(prov.id, { is_active: next });
    } catch (err) {
      setFormError(true);
      setFormMsg(err instanceof Error ? err.message : "Failed to update provider");
    }
  };

  const handleCooldownChange = async (prov: DownloaderProvider, seconds: number) => {
    if (!isAdmin) return;
    setProviders((prev) =>
      prev.map((p) => (p.id === prov.id ? { ...p, cooldown_seconds: seconds } : p))
    );
    try {
      await api.updateProvider(prov.id, { cooldown_seconds: seconds });
    } catch {
      // ignore offline
    }
  };

  const handleSaveAndPingApiUrl = async () => {
    if (!isAdmin) return;
    const trimmed = apiUrl.trim().replace(/\/+$/, "");
    if (!trimmed) {
      setLastPing({
        ok: false,
        url: "",
        latencyMs: 0,
        error: isVi ? "Địa chỉ Backend API không được để trống." : "API URL cannot be empty.",
      });
      return;
    }

    setPinging(true);
    setLastPing(null);
    try {
      const result = await api.pingHealth(trimmed);
      setLastPing(result);
      if (result.ok) {
        setApiBaseUrl(trimmed);
        setApiUrl(trimmed);
        await checkBackendHealth();
      }
    } finally {
      setPinging(false);
    }
  };

  const handleResetApiUrl = async () => {
    if (!isAdmin) return;
    resetApiBaseUrl();
    const fallback = getDefaultApiBaseUrl();
    setApiUrl(fallback);
    setPinging(true);
    try {
      const result = await api.pingHealth(fallback);
      setLastPing(result);
      await checkBackendHealth();
    } finally {
      setPinging(false);
    }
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

  const visibleTabs: Array<{ id: SettingsTab; label: string }> = [
    { id: "channels", label: isVi ? "Kênh đăng" : "Channels" },
    { id: "preferences", label: isVi ? "Tài khoản & Giao diện" : "Account & appearance" },
    ...(isAdmin
      ? [
          { id: "providers" as const, label: isVi ? "Nguồn tải" : "Downloaders" },
          { id: "system" as const, label: isVi ? "Kết nối & Hệ thống" : "System & API" },
        ]
      : []),
  ];

  const quotaLimit = Number(user?.monthly_job_limit || 0);
  const quotaUsed = Number(user?.jobs_used_this_month || 0);
  const quotaPct =
    !isAdmin && quotaLimit > 0 ? Math.min(100, Math.round((quotaUsed / quotaLimit) * 100)) : 0;
  const expiryLabel = user?.expires_at
    ? new Intl.DateTimeFormat(isVi ? "vi-VN" : "en-US", {
        timeZone: "Asia/Ho_Chi_Minh",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }).format(new Date(user.expires_at))
    : isVi
      ? "Không giới hạn"
      : "No expiry";

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--text)]">
          {isAdmin
            ? isVi
              ? "Cài đặt hệ thống"
              : "System settings"
            : isVi
              ? "Cài đặt tài khoản"
              : "Account settings"}
        </h1>
        <p className="max-w-[65ch] text-sm text-[var(--muted)]">
          {isAdmin
            ? isVi
              ? "Quản lý kênh đăng, tài khoản, thứ tự nguồn tải và kết nối Backend API."
              : "Manage publishing channels, account preferences, downloader priority, and API connectivity."
            : isVi
              ? "Quản lý kênh đăng cá nhân, gói cước, giao diện hiển thị và mật khẩu tài khoản."
              : "Manage your publishing channels, subscription plan, appearance, and password."}
        </p>
      </div>

      {/* Role-scoped Tabs */}
      <div
        className="no-scrollbar -mx-4 flex gap-5 overflow-x-auto whitespace-nowrap border-b border-[var(--border)] px-4 sm:mx-0 sm:px-0"
        role="tablist"
        aria-label={isVi ? "Mục cài đặt" : "Settings sections"}
      >
        {visibleTabs.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`border-b-2 pb-2.5 text-sm font-medium transition-colors duration-150 ${
                active
                  ? "border-[#121212] text-[var(--text)] dark:border-[#F3F3F1]"
                  : "border-transparent text-[var(--muted)] hover:text-[var(--text)]"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB: CHANNELS (User & Admin) */}
      {tab === "channels" && (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-start">
          <form onSubmit={handleAddChannel} className="surface-muted p-6 space-y-4 lg:col-span-5">
            <h2 className="text-base font-semibold text-[var(--text)]">
              {t.settings.addChannel}
            </h2>

            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                {t.settings.channelName}
              </label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Review Đời Sống VN"
                className="input-field text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                  {t.settings.platform}
                </label>
                <select
                  value={platform}
                  onChange={(e) => handlePlatformChange(e.target.value as PlatformType)}
                  className="input-field text-sm"
                >
                  <option value="tiktok">TikTok</option>
                  <option value="facebook_reels">Facebook Reels</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                  {t.settings.defaultLang}
                </label>
                <select
                  value={defaultLang}
                  onChange={(e) => setDefaultLang(e.target.value as TargetLanguage)}
                  className="input-field text-sm"
                >
                  <option value="vi">Tiếng Việt (VI)</option>
                  <option value="en">English (EN)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                {t.settings.publishMode}
              </label>
              <select
                value={publishMode}
                onChange={(e) => setPublishMode(e.target.value as PublishMode)}
                className="input-field text-sm"
              >
                {platform === "tiktok" ? (
                  <>
                    <option value="tiktok_zernio">TikTok via Zernio (Auto Public, Free 2 kênh)</option>
                    <option value="tiktok_api_draft">TikTok Official API</option>
                    <option value="tiktok_playwright">TikTok Studio Cookies</option>
                  </>
                ) : (
                  <option value="facebook_reels_api">Meta Graph API (Facebook Reels)</option>
                )}
              </select>
            </div>

            {publishMode === "facebook_reels_api" ? (
              <div className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                    Facebook Page ID
                  </label>
                  <input
                    required
                    value={fbPageId}
                    onChange={(e) => setFbPageId(e.target.value)}
                    placeholder="e.g. 102938475610293"
                    className="input-field font-mono text-[13px]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                    Page Access Token (Meta Graph API)
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={fbAccessToken}
                    onChange={(e) => setFbAccessToken(e.target.value)}
                    placeholder="EAAG..."
                    className="input-field font-mono text-[13px]"
                  />
                </div>
              </div>
            ) : publishMode === "tiktok_zernio" ? (
              <div className="space-y-3">
                <p className="border-l-2 border-[#D94A27] pl-3 text-[13px] leading-relaxed text-[var(--muted)]">
                  {isVi ? (
                    <>
                      Tạo tài khoản miễn phí tại <strong className="text-[var(--text)]">zernio.com</strong>, kết nối kênh TikTok rồi dán API Key vào đây để tự đăng công khai kèm caption.
                    </>
                  ) : (
                    <>
                      Create a free account on <strong className="text-[var(--text)]">zernio.com</strong>, connect your TikTok account, and paste your API key to auto-publish publicly with captions.
                    </>
                  )}
                </p>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                    Zernio API Key
                  </label>
                  <div className="flex gap-2">
                    <input
                      required
                      value={zernioApiKey}
                      onChange={(e) => setZernioApiKey(e.target.value)}
                      placeholder="sk_..."
                      className="input-field min-w-0 flex-1 font-mono text-[13px]"
                    />
                    <button
                      type="button"
                      disabled={loadingZernio}
                      onClick={() => void handleFetchZernioAccounts()}
                      className="btn-secondary shrink-0 text-[13px]"
                    >
                      {loadingZernio ? "..." : isVi ? "Tải kênh" : "Fetch"}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                    Zernio TikTok Account ID
                  </label>
                  {zernioAccounts.length > 0 ? (
                    <select
                      required
                      value={zernioAccountId}
                      onChange={(e) => setZernioAccountId(e.target.value)}
                      className="input-field font-mono text-[13px]"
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
                      placeholder="acc_..."
                      className="input-field font-mono text-[13px]"
                    />
                  )}
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                    {isVi ? "Quyền riêng tư bài đăng" : "Post privacy"}
                  </label>
                  <select
                    value={tiktokPrivacy}
                    onChange={(e) => setTiktokPrivacy(e.target.value)}
                    className="input-field text-sm"
                  >
                    <option value="PUBLIC_TO_EVERYONE">
                      {isVi ? "Công khai" : "Public"}
                    </option>
                    <option value="MUTUAL_FOLLOW_FRIENDS">
                      {isVi ? "Bạn bè" : "Friends"}
                    </option>
                    <option value="SELF_ONLY">
                      {isVi ? "Chỉ mình tôi" : "Private"}
                    </option>
                  </select>
                </div>
              </div>
            ) : publishMode === "tiktok_api_draft" ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => void handleConnectTikTokOAuth()}
                  className="btn-secondary w-full"
                >
                  {isVi ? "Kết nối TikTok 1 chạm (OAuth)" : "Connect TikTok (OAuth)"}
                </button>
                <div className="text-center text-[13px] text-[var(--muted)]">
                  {isVi ? "hoặc nhập token thủ công bên dưới" : "or paste tokens manually below"}
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                    TikTok Access Token
                  </label>
                  <input
                    required
                    value={tiktokAccessToken}
                    onChange={(e) => setTiktokAccessToken(e.target.value)}
                    placeholder="act.xxxx..."
                    className="input-field font-mono text-[13px]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                    TikTok Refresh Token
                  </label>
                  <input
                    value={tiktokRefreshToken}
                    onChange={(e) => setTiktokRefreshToken(e.target.value)}
                    placeholder="rft.xxxx..."
                    className="input-field font-mono text-[13px]"
                  />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                      {isVi ? "Quyền riêng tư" : "Privacy"}
                    </label>
                    <select
                      value={tiktokPrivacy}
                      onChange={(e) => setTiktokPrivacy(e.target.value)}
                      className="input-field text-sm"
                    >
                      <option value="PUBLIC_TO_EVERYONE">{isVi ? "Công khai" : "Public"}</option>
                      <option value="SELF_ONLY">{isVi ? "Riêng tư" : "Private"}</option>
                      <option value="MUTUAL_FOLLOW_FRIENDS">{isVi ? "Bạn bè" : "Friends"}</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 pt-6 text-[13px] text-[var(--muted)]">
                    <input
                      type="checkbox"
                      checked={tiktokDirectPost}
                      onChange={(e) => setTiktokDirectPost(e.target.checked)}
                    />
                    {isVi ? "Tự đăng kèm caption" : "Direct post"}
                  </label>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                    {isVi
                      ? "TikTok Cookies JSON (xuất từ Cookie-Editor)"
                      : "TikTok Cookies JSON (from Cookie-Editor)"}
                  </label>
                  <textarea
                    rows={3}
                    value={credentialsText}
                    onChange={(e) => setCredentialsText(e.target.value)}
                    className="input-field font-mono text-[13px]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                    {t.settings.proxyUrl}
                  </label>
                  <input
                    value={proxyUrl}
                    onChange={(e) => setProxyUrl(e.target.value)}
                    placeholder="http://user:pass@isp-proxy:8080"
                    className="input-field font-mono text-[13px]"
                  />
                </div>
              </div>
            )}

            {formMsg && (
              <p
                className={`text-[13px] font-medium ${
                  formError
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-emerald-700 dark:text-emerald-400"
                }`}
              >
                {formMsg}
              </p>
            )}

            <button type="submit" className="btn-primary w-full text-sm">
              <Plus className="h-4 w-4" />
              {t.settings.addChannel}
            </button>
          </form>

          {/* Flat Hairline Channels List */}
          <div className="space-y-3 lg:col-span-7">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-semibold text-[var(--text)]">
                {isVi
                  ? `Kênh đã kết nối (${channels.length})`
                  : `Connected channels (${channels.length})`}
              </h2>
              <span className="text-[13px] text-[var(--muted)]">
                {isVi ? "Mã hóa AES-256" : "AES-256 encrypted"}
              </span>
            </div>

            {channels.length === 0 ? (
              <div className="border-y border-dashed border-[var(--border)] py-12 text-center text-sm text-[var(--muted)]">
                {isVi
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
                    <div className="min-w-0 space-y-1">
                      <div className="truncate text-sm font-semibold text-[var(--text)]">
                        {ch.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[var(--muted)]">
                        <span>{ch.platform === "facebook_reels" ? "Facebook Reels" : "TikTok"}</span>
                        <span>·</span>
                        <span>{formatPublishMode(ch.publish_mode)}</span>
                        <span>·</span>
                        <span>{ch.target_language.toUpperCase()}</span>
                      </div>
                      {ch.proxy_url && (
                        <p className="font-mono text-[13px] text-[var(--muted)]">
                          Proxy: {ch.proxy_url}
                        </p>
                      )}
                      {cookieResult[ch.id] && (
                        <p className="text-[13px] font-medium text-emerald-700 dark:text-emerald-400">
                          {cookieResult[ch.id]}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {ch.publish_mode === "tiktok_playwright" && (
                        <button
                          type="button"
                          onClick={() => void handleTestCookies(ch.id)}
                          className="btn-secondary py-1.5 text-[13px]"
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

      {/* TAB: ACCOUNT & APPEARANCE (User & Admin) */}
      {tab === "preferences" && (
        <div className="space-y-10">
          {/* Account & Subscription Summary */}
          {user && (
            <section className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <h2 className="text-base font-semibold text-[var(--text)]">
                    {isVi ? "Thông tin tài khoản & gói dịch vụ" : "Account & subscription"}
                  </h2>
                  <p className="truncate text-sm text-[var(--muted)]">
                    {user.display_name} · {user.email}
                  </p>
                </div>
                {!isAdmin && (
                  <button
                    type="button"
                    onClick={() => setRenewOpen(true)}
                    className="btn-primary self-start text-sm sm:self-auto"
                  >
                    {isVi ? "Gia hạn / Nâng cấp gói" : "Renew / Upgrade plan"}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 divide-y divide-[var(--border)] border-y border-[var(--border)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <div className="py-4 sm:pr-6">
                  <div className="text-[13px] text-[var(--muted)]">
                    {isVi ? "Gói hiện tại" : "Current plan"}
                  </div>
                  <div className="mt-1 text-base font-semibold text-[var(--text)]">
                    {getPlanDisplayName(user.plan, isVi)}
                  </div>
                </div>
                <div className="py-4 sm:px-6">
                  <div className="text-[13px] text-[var(--muted)]">
                    {isVi ? "Hạn sử dụng" : "Expires"}
                  </div>
                  <div className="mt-1 text-base font-semibold text-[var(--text)] tabular-nums">
                    {expiryLabel}
                  </div>
                </div>
                <div className="space-y-2 py-4 sm:pl-6">
                  <div className="flex items-baseline justify-between gap-2 text-[13px]">
                    <span className="text-[var(--muted)]">
                      {isVi ? "Video tháng này" : "Monthly usage"}
                    </span>
                    <span className="font-semibold text-[var(--text)] tabular-nums">
                      {isAdmin || quotaLimit <= 0
                        ? isVi
                          ? "Không giới hạn"
                          : "Unlimited"
                        : `${quotaUsed} / ${quotaLimit}`}
                    </span>
                  </div>
                  {!isAdmin && quotaLimit > 0 && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ${
                          quotaPct >= 90 ? "bg-rose-600" : "bg-[#D94A27] dark:bg-[#F06441]"
                        }`}
                        style={{ width: `${Math.max(2, quotaPct)}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* Appearance + Change Password */}
          <div className="grid grid-cols-1 gap-10 md:grid-cols-2">
            <section className="space-y-5">
              <h2 className="text-base font-semibold text-[var(--text)]">
                {t.settings.appearanceTitle}
              </h2>

              <div className="space-y-2">
                <div className="text-[13px] font-medium text-[var(--muted)]">
                  {isVi ? "Giao diện màu sắc" : "Color theme"}
                </div>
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
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--muted)]">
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
            </section>

            <form onSubmit={handleChangePassword} className="space-y-4">
              <div className="flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-[var(--muted)]" />
                <h2 className="text-base font-semibold text-[var(--text)]">
                  {isVi ? "Đổi mật khẩu tài khoản" : "Change password"}
                </h2>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                    {isVi ? "Mật khẩu hiện tại" : "Current password"}
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={curPassword}
                    onChange={(e) => setCurPassword(e.target.value)}
                    className="input-field text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[13px] font-medium text-[var(--muted)]">
                    {isVi ? "Mật khẩu mới (tối thiểu 6 ký tự)" : "New password (at least 6 characters)"}
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="input-field text-sm"
                  />
                </div>
              </div>

              {pwMsg && (
                <p
                  className={`text-[13px] font-medium ${
                    pwError
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-emerald-700 dark:text-emerald-400"
                  }`}
                >
                  {pwMsg}
                </p>
              )}

              <button type="submit" disabled={pwSaving} className="btn-secondary text-sm">
                <KeyRound className="h-4 w-4" />
                {pwSaving
                  ? isVi
                    ? "Đang lưu..."
                    : "Saving..."
                  : isVi
                    ? "Cập nhật mật khẩu"
                    : "Update password"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB: DOWNLOADER PROVIDERS (Admin only) */}
      {isAdmin && tab === "providers" && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[var(--text)]">
              {t.settings.providersTitle}
            </h2>
            <p className="max-w-[65ch] text-sm text-[var(--muted)]">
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
                  <span className="w-7 text-[13px] font-semibold text-[var(--muted)] tabular-nums">
                    #{prov.priority}
                  </span>
                  <div>
                    <div className="text-sm font-semibold text-[var(--text)]">{prov.name}</div>
                    <div className="text-[13px] text-[var(--muted)]">
                      {prov.is_active ? t.settings.active : t.settings.inactive}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-[13px] text-[var(--muted)]">
                    <span>{t.settings.cooldown} (s)</span>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={prov.cooldown_seconds}
                      onChange={(e) => void handleCooldownChange(prov, Number(e.target.value))}
                      className="input-field w-16 py-1 text-center text-[13px] tabular-nums"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => void handleToggleProvider(prov)}
                    className={`rounded-md border px-2.5 py-1 text-[13px] font-medium transition-colors duration-150 ${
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
                      className="p-1.5 text-[var(--muted)] transition-colors duration-150 hover:text-[var(--text)] disabled:opacity-30"
                      aria-label={isVi ? "Đẩy lên" : "Move up"}
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === providers.length - 1}
                      onClick={() => void handleMoveProvider(idx, 1)}
                      className="border-l border-[var(--border)] p-1.5 text-[var(--muted)] transition-colors duration-150 hover:text-[var(--text)] disabled:opacity-30"
                      aria-label={isVi ? "Đẩy xuống" : "Move down"}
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

      {/* TAB: SYSTEM & API (Admin only) */}
      {isAdmin && tab === "system" && (
        <div className="max-w-2xl space-y-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-[var(--muted)]" />
              <h2 className="text-base font-semibold text-[var(--text)]">
                {t.settings.apiEndpoint}
              </h2>
            </div>
            <p className="text-sm text-[var(--muted)]">
              {isVi
                ? "Chỉ hiển thị cho Admin. Thay đổi ở đây chỉ áp dụng trên trình duyệt này."
                : "Visible to admins only. Overrides apply strictly to this browser."}
            </p>
          </div>

          <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-[13px] font-medium text-[var(--muted)]">
                {isVi ? "Trạng thái hiện tại" : "Current status"}
              </span>
              <span className="inline-flex items-center gap-2 text-sm font-medium text-[var(--text)] tabular-nums">
                <span
                  className={`h-2 w-2 rounded-full ${
                    backendOnline ? "bg-emerald-600" : "bg-rose-600"
                  }`}
                />
                {backendOnline
                  ? isVi
                    ? "Đang trực tuyến"
                    : "Online"
                  : isVi
                    ? "Chưa kết nối được"
                    : "Offline"}
                {lastPing?.ok && ` · HTTP ${lastPing.status ?? 200} · ${lastPing.latencyMs} ms`}
              </span>
            </div>
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
              <span className="shrink-0 text-[13px] font-medium text-[var(--muted)]">
                {isVi ? "Địa chỉ mặc định" : "Default endpoint"}
              </span>
              <span className="break-all font-mono text-[13px] text-[var(--text)] sm:text-right">
                {defaultApiUrl || "https://sub-pilot-api.onrender.com"}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            <label className="block text-[13px] font-medium text-[var(--muted)]">
              {isVi ? "Địa chỉ Backend API đang dùng" : "Active Backend API URL"}
            </label>
            <input
              value={apiUrl}
              onChange={(e) => setApiUrl(e.target.value)}
              placeholder="https://sub-pilot-api.onrender.com"
              className="input-field font-mono text-[13px]"
            />

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                disabled={pinging}
                onClick={() => void handleSaveAndPingApiUrl()}
                className="btn-primary text-sm"
              >
                <CheckCircle2 className="h-4 w-4" />
                {pinging
                  ? isVi
                    ? "Đang kiểm tra..."
                    : "Checking..."
                  : isVi
                    ? "Lưu & kiểm tra kết nối"
                    : "Save & check connection"}
              </button>

              {defaultApiUrl && apiUrl.trim().replace(/\/+$/, "") !== defaultApiUrl && (
                <button
                  type="button"
                  disabled={pinging}
                  onClick={() => void handleResetApiUrl()}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--muted)] transition-colors duration-150 hover:text-[var(--text)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  {isVi ? "Khôi phục mặc định" : "Reset to default"}
                </button>
              )}
            </div>

            {lastPing && (
              <p
                className={`text-[13px] font-medium tabular-nums ${
                  lastPing.ok
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {lastPing.ok
                  ? isVi
                    ? `Đã kết nối thành công · HTTP ${lastPing.status ?? 200} · ${lastPing.latencyMs} ms`
                    : `Connected successfully · HTTP ${lastPing.status ?? 200} · ${lastPing.latencyMs} ms`
                  : lastPing.error ||
                    (isVi
                      ? "Không thể kết nối tới Backend API."
                      : "Could not reach Backend API.")}
              </p>
            )}
          </div>
        </div>
      )}

      <VietQRModal
        open={renewOpen}
        initialPlanId={user?.plan && user.plan !== "admin" ? user.plan : "monthly_30d"}
        onClose={() => setRenewOpen(false)}
      />
    </div>
  );
}
