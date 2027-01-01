export interface PricingPlan {
  id: string;
  code: string;
  nameVi: string;
  nameEn: string;
  priceVnd: number;
  priceLabel: string;
  periodVi: string;
  periodEn: string;
  durationDays: number;
  monthlyJobLimit: number;
  badgeVi?: string;
  badgeEn?: string;
  popular?: boolean;
  featuresVi: string[];
  featuresEn: string[];
}

export const DEFAULT_ZALO_PHONE = process.env.NEXT_PUBLIC_ZALO_PHONE || "0868092445";

export function formatZaloDisplay(phone?: string | null): string {
  const digits = (phone || DEFAULT_ZALO_PHONE).replace(/\D/g, "") || "0868092445";
  if (digits.length === 10) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7)}`;
  }
  return digits;
}

export function getZaloUrl(phone?: string | null): string {
  const digits = (phone || DEFAULT_ZALO_PHONE).replace(/\D/g, "") || "0868092445";
  return `https://zalo.me/${digits}`;
}

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: "trial_1d",
    code: "1D",
    nameVi: "Trải nghiệm ngày",
    nameEn: "Daily Pass",
    priceVnd: 5000,
    priceLabel: "5.000đ",
    periodVi: "/ ngày",
    periodEn: "/ day",
    durationDays: 1,
    monthlyJobLimit: 15,
    featuresVi: [
      "Tối đa 15 video / chu kỳ",
      "Tải HD đa nền tảng không logo",
      "Phụ đề AI bám sát từng từ (VI / EN)",
      "Thuyết minh AI Edge Neural miễn phí",
      "Xuất MP4 CRF 18 sắc nét",
    ],
    featuresEn: [
      "Up to 15 videos per pass",
      "Watermark-free HD multi-platform download",
      "Word-synced AI subtitles (VI / EN)",
      "Free unlimited Edge Neural voiceover",
      "Crisp CRF 18 MP4 export",
    ],
  },
  {
    id: "weekly_7d",
    code: "7D",
    nameVi: "Creator Tuần",
    nameEn: "Weekly Creator",
    priceVnd: 29000,
    priceLabel: "29.000đ",
    periodVi: "/ 7 ngày",
    periodEn: "/ 7 days",
    durationDays: 7,
    monthlyJobLimit: 60,
    badgeVi: "Tiết kiệm 17%",
    badgeEn: "Save 17%",
    featuresVi: [
      "Tối đa 60 video / 7 ngày",
      "Full Review Studio biên tập trực quan",
      "Ghép thử giọng đọc live vào video",
      "3 gợi ý caption & hashtag AI mỗi video",
      "Hỗ trợ Zalo ưu tiên",
    ],
    featuresEn: [
      "Up to 60 videos per 7 days",
      "Full visual Review Studio editor",
      "Live voiceover sync preview",
      "3 AI caption & hashtag options per video",
      "Priority Zalo support",
    ],
  },
  {
    id: "monthly_30d",
    code: "30D",
    nameVi: "Pro Tháng",
    nameEn: "Pro Monthly",
    priceVnd: 99000,
    priceLabel: "99.000đ",
    periodVi: "/ 30 ngày",
    periodEn: "/ 30 days",
    durationDays: 30,
    monthlyJobLimit: 250,
    popular: true,
    badgeVi: "Phổ biến nhất",
    badgeEn: "Most Popular",
    featuresVi: [
      "Tối đa 250 video / tháng",
      "Xử lý hàng loạt nhiều link cùng lúc",
      "Hẹn giờ tự đăng TikTok & Facebook Reels",
      "Thuyết minh 10 giọng VI + 14 giọng EN",
      "Lưu trữ đám mây riêng biệt từng tài khoản",
    ],
    featuresEn: [
      "Up to 250 videos per month",
      "Batch multi-link queue processing",
      "Auto-schedule TikTok & Facebook Reels",
      "10 VI + 14 EN neural narration voices",
      "Isolated private workspace",
    ],
  },
  {
    id: "studio_90d",
    code: "90D",
    nameVi: "Studio Quý",
    nameEn: "Studio Quarterly",
    priceVnd: 249000,
    priceLabel: "249.000đ",
    periodVi: "/ 90 ngày",
    periodEn: "/ 90 days",
    durationDays: 90,
    monthlyJobLimit: 800,
    badgeVi: "Tiết kiệm 16%",
    badgeEn: "Best Value",
    featuresVi: [
      "Tối đa 800 video / tháng",
      "Phù hợp đội nhóm & hệ thống kênh",
      "Ưu tiên hỗ trợ cài đặt Zernio / API",
      "Full tính năng Review, Voiceover & Lịch đăng",
      "Báo cáo thống kê chi tiết",
    ],
    featuresEn: [
      "Up to 800 videos per month",
      "Built for teams & channel networks",
      "Priority Zernio / API onboarding",
      "Full Review, Voiceover & Scheduler suite",
      "Detailed analytics dashboard",
    ],
  },
];

export function getPlanById(planId?: string | null): PricingPlan | undefined {
  if (!planId) return undefined;
  return PRICING_PLANS.find((p) => p.id === planId);
}

export function getPlanDisplayName(planId?: string | null, isVi = true): string {
  if (!planId) return isVi ? "Tiêu chuẩn" : "Standard";
  if (planId === "admin") return "Admin";
  if (planId === "lifetime") return isVi ? "Vĩnh viễn" : "Lifetime";
  const found = getPlanById(planId);
  if (found) return isVi ? found.nameVi : found.nameEn;
  return planId;
}

export function buildVietQRUrl(params: {
  bankId: string;
  accountNo: string;
  accountName?: string;
  amount: number;
  addInfo: string;
}): string {
  const bank = encodeURIComponent(params.bankId.trim().toUpperCase());
  const acc = encodeURIComponent(params.accountNo.trim());
  const qs = new URLSearchParams({
    amount: String(Math.max(0, Math.round(params.amount))),
    addInfo: params.addInfo.trim().slice(0, 50),
  });
  if (params.accountName?.trim()) {
    qs.set("accountName", params.accountName.trim().toUpperCase());
  }
  return `https://img.vietqr.io/image/${bank}-${acc}-compact2.png?${qs.toString()}`;
}
