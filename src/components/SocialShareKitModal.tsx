import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  Download,
  ExternalLink,
  Gift,
  QrCode,
  Share2,
  ShieldCheck,
  Sparkles,
  X,
  Youtube,
} from 'lucide-react';
import {
  createInitialPlatformGovernanceConfig,
  type PlatformGovernanceConfig,
} from '../types/platformGovernance';
import { fetchPlatformGovernanceConfig } from '../services/platformGovernanceService';
import { buildQrSvgDataUrl } from '../utils/qrSvgGenerator';
import type { SessionMindmapNode } from '../types/zpdWhiteboard';

export type SocialShareKind = 'resource' | 'achievement' | 'center_activity' | 'weekend_honor';
export type SocialPlatformTab = 'facebook' | 'zalo' | 'tiktok' | 'instagram';

export interface SocialSharePayload {
  kind: SocialShareKind;
  title: string;
  subtitle: string;
  highlightStat?: string;
  studentOrAuthorName?: string;
  gradeLabel?: string;
  shareUrl?: string;
  refCode?: string;
  referrerName?: string;
  praiseBadges?: string[];
  youtubeUrl?: string;
  youtubeTitle?: string;
  mindmapNodes?: SessionMindmapNode[];
  platformCaptions?: {
    facebook?: string;
    zalo?: string;
    tiktok?: string;
    instagram?: string;
  };
}

export interface SocialShareKitModalProps {
  isOpen: boolean;
  onClose: () => void;
  payload: SocialSharePayload | null;
  governanceConfig?: PlatformGovernanceConfig | null;
}

const PLATFORM_META: Record<
  SocialPlatformTab,
  { label: string; dimensionsLabel: string; width: number; height: number; accent: string }
> = {
  facebook: {
    label: 'Facebook',
    dimensionsLabel: '1200×630 (Ngang chuẩn FB)',
    width: 1200,
    height: 630,
    accent: '#1877F2',
  },
  zalo: {
    label: 'Zalo',
    dimensionsLabel: '1200×630 (Tin nhóm Phụ huynh)',
    width: 1200,
    height: 630,
    accent: '#0068FF',
  },
  tiktok: {
    label: 'TikTok',
    dimensionsLabel: '1080×1920 (Dọc 9:16 Reels/TikTok)',
    width: 1080,
    height: 1920,
    accent: '#111827',
  },
  instagram: {
    label: 'Instagram',
    dimensionsLabel: '1080×1080 (Vuông 1:1 Feed)',
    width: 1080,
    height: 1080,
    accent: '#C13584',
  },
};

function anonymizeName(raw?: string): string {
  if (!raw) return 'Bạn nhỏ TKS';
  const parts = raw.trim().split(/\s+/);
  return parts.length >= 2 ? `Bé ${parts[parts.length - 1]}` : `Bé ${raw}`;
}

function redactScoresText(text: string): string {
  return text.replace(/\b\d+(\.\d+)?\s*(\/\s*\d+|điểm|đ)\b/gi, 'tiến bộ nổi bật');
}

export const SocialShareKitModal: React.FC<SocialShareKitModalProps> = ({
  isOpen,
  onClose,
  payload,
  governanceConfig,
}) => {
  const [config, setConfig] = useState<PlatformGovernanceConfig>(
    () => governanceConfig || createInitialPlatformGovernanceConfig()
  );
  const [activePlatform, setActivePlatform] = useState<SocialPlatformTab>('facebook');
  const [privacyGuard, setPrivacyGuard] = useState<boolean>(false);
  const [copiedState, setCopiedState] = useState<string>('');
  const [posterDataUrl, setPosterDataUrl] = useState<string>('');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (governanceConfig) {
      setConfig(governanceConfig);
      return;
    }
    if (!isOpen) return;
    let active = true;
    void fetchPlatformGovernanceConfig().then((cfg) => {
      if (active) setConfig(cfg);
    });
    return () => {
      active = false;
    };
  }, [governanceConfig, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const effectiveRefCode = useMemo(() => {
    if (payload?.refCode) return payload.refCode.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    return 'tks-ph-2026';
  }, [payload]);

  const shareUrlWithUtm = useMemo(() => {
    const base =
      payload?.shareUrl ||
      (typeof window !== 'undefined' ? window.location.origin : 'https://thuvien.toankhaisang.app');
    const utm = encodeURIComponent(
      `${config.socialSharePolicy.referralUtmSource || 'tks_share'}_${activePlatform}`
    );
    const refPart = effectiveRefCode ? `&ref=${encodeURIComponent(effectiveRefCode)}` : '';
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}utm_source=${utm}&utm_medium=social_card${refPart}`;
  }, [payload, config, effectiveRefCode, activePlatform]);

  const qrCodeDataUrl = useMemo(() => buildQrSvgDataUrl(shareUrlWithUtm), [shareUrlWithUtm]);

  const hashtagsText = useMemo(
    () => config.socialSharePolicy.defaultHashtags.join(' '),
    [config]
  );

  const safeDisplayName = useMemo(() => {
    if (!payload?.studentOrAuthorName) return undefined;
    return privacyGuard ? anonymizeName(payload.studentOrAuthorName) : payload.studentOrAuthorName;
  }, [payload, privacyGuard]);

  const safeTitle = useMemo(() => {
    if (!payload) return '';
    let t = payload.title;
    if (privacyGuard && payload.studentOrAuthorName) {
      t = t.replace(payload.studentOrAuthorName, anonymizeName(payload.studentOrAuthorName));
    }
    return privacyGuard ? redactScoresText(t) : t;
  }, [payload, privacyGuard]);

  const safeSubtitle = useMemo(() => {
    if (!payload) return '';
    let s = payload.subtitle;
    if (privacyGuard && payload.studentOrAuthorName) {
      s = s.replace(payload.studentOrAuthorName, anonymizeName(payload.studentOrAuthorName));
    }
    return privacyGuard ? redactScoresText(s) : s;
  }, [payload, privacyGuard]);

  const safeHighlightStat = useMemo(() => {
    if (!payload?.highlightStat) return undefined;
    return privacyGuard ? redactScoresText(payload.highlightStat) : payload.highlightStat;
  }, [payload, privacyGuard]);

  const captionText = useMemo(() => {
    if (!payload) return '';
    const prebuilt = payload.platformCaptions?.[activePlatform];
    if (prebuilt) {
      let baseText = prebuilt;
      if (privacyGuard && payload.studentOrAuthorName) {
        baseText = baseText.replaceAll(
          payload.studentOrAuthorName,
          anonymizeName(payload.studentOrAuthorName)
        );
        baseText = redactScoresText(baseText);
      }
      if (!baseText.includes(effectiveRefCode)) {
        baseText += `\n\n🎁 Nhận 1 suất Đánh giá Năng lực ZPD miễn phí (${effectiveRefCode}): ${shareUrlWithUtm}`;
      }
      return baseText;
    }

    const ytLine = payload.youtubeUrl
      ? `\n🎥 Video bài giảng chính thống trên YouTube Trung tâm: ${payload.youtubeUrl}`
      : '';
    const badgesLine =
      payload.praiseBadges && payload.praiseBadges.length > 0
        ? `\n★ Điểm sáng: ${payload.praiseBadges.join(' · ')}`
        : '';

    if (activePlatform === 'zalo') {
      return `📚 ${safeTitle}\n• ${safeSubtitle}${safeHighlightStat ? `\n• Điểm nhấn: ${safeHighlightStat}` : ''}${badgesLine}${ytLine}\n👉 Trải nghiệm Toán Học Khai Sáng (mã mời ${effectiveRefCode}): ${shareUrlWithUtm}`;
    }
    if (activePlatform === 'tiktok') {
      return `Học Toán từ bản chất — không còn học vẹt công thức! 💡📐\n${safeTitle}${ytLine ? `\n🎬 Xem full bài giảng trên YouTube Toán Học Khai Sáng` : ''}\n${hashtagsText} #HocToanVui #StudyTokVN #ToanTuDuy`;
    }
    if (activePlatform === 'instagram') {
      return `📐✨ ${safeTitle}\n\n${safeSubtitle}${safeHighlightStat ? `\n🌱 ${safeHighlightStat}` : ''}${ytLine}\n\n🔗 Link trải nghiệm miễn phí: ${shareUrlWithUtm}\n${hashtagsText} #MathVisualization #EducationVietnam`;
    }
    return `✨ ${safeTitle}\n\n${safeSubtitle}${safeHighlightStat ? `\nĐiểm nhấn buổi học: ${safeHighlightStat}` : ''}${badgesLine}${ytLine}\n\n🎁 Nhận 1 suất Đánh giá năng lực ZPD miễn phí qua mã giới thiệu (${effectiveRefCode}): ${shareUrlWithUtm}\n${hashtagsText}`;
  }, [
    payload,
    activePlatform,
    privacyGuard,
    safeTitle,
    safeSubtitle,
    safeHighlightStat,
    effectiveRefCode,
    shareUrlWithUtm,
    hashtagsText,
  ]);

  // Dynamically draw platform-specific high-DPI PNG card on HTML5 Canvas
  useEffect(() => {
    if (!isOpen || !payload) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const meta = PLATFORM_META[activePlatform];
    const W = meta.width;
    const H = meta.height;
    canvas.width = W;
    canvas.height = H;

    const isWeekendHonor = payload.kind === 'weekend_honor';
    const isPortrait = H > W;
    const isSquare = H === W;

    // Navy Academic Background Gradient
    const grad = ctx.createLinearGradient(0, 0, W, H);
    if (isWeekendHonor) {
      grad.addColorStop(0, '#0A1E38');
      grad.addColorStop(0.65, '#13345F');
      grad.addColorStop(1, '#3D2A0D');
    } else {
      grad.addColorStop(0, '#0B213D');
      grad.addColorStop(1, '#143866');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle geometric math grid
    ctx.strokeStyle = isWeekendHonor ? 'rgba(251,191,36,0.08)' : 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    const gridStep = isPortrait ? 80 : 60;
    for (let x = gridStep; x < W; x += gridStep) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = gridStep; y < H; y += gridStep) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Top Accent Bar
    ctx.fillStyle = isWeekendHonor ? '#D97706' : '#C8102E';
    ctx.fillRect(0, 0, W, isPortrait ? 24 : 14);

    const padX = isPortrait ? 68 : 56;

    // Brand Header
    ctx.fillStyle = '#F8FAFC';
    ctx.font = `bold ${isPortrait ? 38 : 28}px Georgia, serif`;
    ctx.fillText('TOÁN HỌC KHAI SÁNG · thuvien.toankhaisang.app', padX, isPortrait ? 120 : 76);

    ctx.fillStyle = isWeekendHonor ? '#FCD34D' : '#93C5FD';
    ctx.font = `600 ${isPortrait ? 24 : 18}px sans-serif`;
    ctx.fillText(
      `PHÁT HÀNH CHUẨN ${meta.label.toUpperCase()} · PHƯƠNG PHÁP VYGOTSKY ZPD`,
      padX,
      isPortrait ? 168 : 110
    );

    // Editorial White Card
    const cardTop = isPortrait ? 220 : 142;
    const cardHeight = isPortrait ? 1320 : isSquare ? 720 : 362;
    ctx.fillStyle = isWeekendHonor ? '#FFFBEB' : '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(padX, cardTop, W - padX * 2, cardHeight, 22);
    ctx.fill();
    if (isWeekendHonor) {
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Grade / Author Ribbon
    const innerX = padX + 36;
    const innerW = W - (padX + 36) * 2;
    ctx.fillStyle = isWeekendHonor ? '#FEF3C7' : '#FEF2F2';
    ctx.beginPath();
    ctx.roundRect(innerX, cardTop + 34, Math.min(540, innerW), isPortrait ? 58 : 42, 10);
    ctx.fill();
    ctx.fillStyle = isWeekendHonor ? '#B45309' : '#C8102E';
    ctx.font = `bold ${isPortrait ? 25 : 18}px sans-serif`;
    ctx.fillText(
      (
        [safeDisplayName, payload.gradeLabel].filter(Boolean).join(' · ') ||
        'Học Toán Từ Bản Chất'
      ).slice(0, 48),
      innerX + 20,
      cardTop + (isPortrait ? 72 : 61)
    );

    // Wrapped Title
    ctx.fillStyle = '#0F2D52';
    const titleFontPx = isPortrait ? 48 : isSquare ? 40 : 34;
    ctx.font = `bold ${titleFontPx}px Georgia, serif`;
    const words = safeTitle.split(' ');
    const titleLines: string[] = [];
    let currentLine = '';
    for (const w of words) {
      const candidate = currentLine ? `${currentLine} ${w}` : w;
      if (ctx.measureText(candidate).width < innerW) {
        currentLine = candidate;
      } else {
        if (currentLine) titleLines.push(currentLine);
        currentLine = w;
      }
      if (titleLines.length >= (isPortrait ? 4 : 2)) break;
    }
    if (currentLine && titleLines.length < (isPortrait ? 4 : 2)) titleLines.push(currentLine);

    let cursorY = cardTop + (isPortrait ? 168 : 126);
    for (const line of titleLines) {
      ctx.fillText(line, innerX, cursorY);
      cursorY += titleFontPx + 14;
    }

    // Subtitle wrapped
    ctx.fillStyle = '#475569';
    const subFontPx = isPortrait ? 30 : isSquare ? 24 : 20;
    ctx.font = `500 ${subFontPx}px sans-serif`;
    const subWords = safeSubtitle.split(' ');
    const subLines: string[] = [];
    let sLine = '';
    for (const w of subWords) {
      const candidate = sLine ? `${sLine} ${w}` : w;
      if (ctx.measureText(candidate).width < innerW) {
        sLine = candidate;
      } else {
        if (sLine) subLines.push(sLine);
        sLine = w;
      }
      if (subLines.length >= (isPortrait ? 4 : isSquare ? 3 : 2)) break;
    }
    if (sLine && subLines.length < (isPortrait ? 4 : isSquare ? 3 : 2)) subLines.push(sLine);
    cursorY += 10;
    for (const line of subLines) {
      ctx.fillText(line, innerX, cursorY);
      cursorY += subFontPx + 12;
    }

    // Mindmap Milestones Strip (great on TikTok 9:16 & Instagram 1:1)
    if (payload.mindmapNodes && payload.mindmapNodes.length > 0 && (isPortrait || isSquare)) {
      cursorY += 16;
      ctx.fillStyle = '#0F2D52';
      ctx.font = `bold ${isPortrait ? 26 : 20}px sans-serif`;
      ctx.fillText('LỘ TRÌNH TIẾN BỘ TRONG BUỔI HỌC:', innerX, cursorY);
      cursorY += isPortrait ? 28 : 20;

      for (const node of payload.mindmapNodes.slice(0, 4)) {
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.roundRect(innerX, cursorY, innerW, isPortrait ? 112 : 76, 12);
        ctx.fill();
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#0F2D52';
        ctx.font = `bold ${isPortrait ? 25 : 19}px sans-serif`;
        ctx.fillText(node.title.slice(0, 56), innerX + 20, cursorY + (isPortrait ? 42 : 30));

        ctx.fillStyle = '#475569';
        ctx.font = `500 ${isPortrait ? 22 : 16}px sans-serif`;
        ctx.fillText(node.detail.slice(0, 68), innerX + 20, cursorY + (isPortrait ? 82 : 56));
        cursorY += isPortrait ? 128 : 88;
      }
    }

    // Highlight Stat Box
    if (safeHighlightStat) {
      const boxY = Math.min(cursorY + 14, cardTop + cardHeight - (payload.youtubeUrl ? 156 : 92));
      ctx.fillStyle = isWeekendHonor ? '#FFFFFF' : '#F0FDF4';
      ctx.beginPath();
      ctx.roundRect(innerX, boxY, innerW, isPortrait ? 90 : 62, 12);
      ctx.fill();
      ctx.strokeStyle = isWeekendHonor ? '#F59E0B' : '#86EFAC';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = isWeekendHonor ? '#0F2D52' : '#065F46';
      ctx.font = `bold ${isPortrait ? 28 : 21}px sans-serif`;
      ctx.fillText(safeHighlightStat.slice(0, 66), innerX + 22, boxY + (isPortrait ? 54 : 38));
    }

    // Official YouTube Lecture Ribbon inside card bottom
    if (payload.youtubeUrl) {
      const ytY = cardTop + cardHeight - (isPortrait ? 102 : 72);
      ctx.fillStyle = '#FEF2F2';
      ctx.beginPath();
      ctx.roundRect(innerX, ytY, innerW, isPortrait ? 72 : 50, 10);
      ctx.fill();
      ctx.strokeStyle = '#FCA5A5';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#B91C1C';
      ctx.font = `bold ${isPortrait ? 24 : 17}px sans-serif`;
      ctx.fillText(
        `▶ Video bài giảng chính thống YouTube: ${(payload.youtubeTitle || payload.youtubeUrl).slice(0, 56)}`,
        innerX + 18,
        ytY + (isPortrait ? 44 : 31)
      );
    }

    // Footer Tagline & Referral Code
    const footerY = H - (isPortrait ? 220 : isSquare ? 136 : 86);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = `600 ${isPortrait ? 26 : 18}px sans-serif`;
    ctx.fillText(
      (
        config.socialSharePolicy.centerShareTagline ||
        'Chia sẻ tri thức, gửi gắm yêu thương · Khai sáng trẻ em, niềm vui người thầy'
      ).slice(0, isPortrait ? 52 : 84),
      padX,
      footerY
    );
    ctx.fillStyle = '#FCD34D';
    ctx.font = `bold ${isPortrait ? 26 : 17}px sans-serif`;
    ctx.fillText(
      `${hashtagsText.slice(0, 46)} · Mã mời ZPD: ${effectiveRefCode}`,
      padX,
      footerY + (isPortrait ? 52 : 38)
    );

    try {
      setPosterDataUrl(canvas.toDataURL('image/png'));
    } catch {
      setPosterDataUrl('');
    }
  }, [
    isOpen,
    payload,
    activePlatform,
    config,
    hashtagsText,
    effectiveRefCode,
    safeDisplayName,
    safeTitle,
    safeSubtitle,
    safeHighlightStat,
  ]);

  if (!isOpen || !payload) return null;

  const isAllowedByPolicy =
    config.socialSharePolicy.enabled &&
    ((payload.kind === 'resource' && config.socialSharePolicy.allowResourceShare) ||
      ((payload.kind === 'achievement' || payload.kind === 'weekend_honor') &&
        config.socialSharePolicy.allowAchievementCards) ||
      (payload.kind === 'center_activity' && config.socialSharePolicy.allowCenterActivitiesShare));

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState(label);
      window.setTimeout(() => setCopiedState(''), 2600);
    } catch {
      setCopiedState('Vui lòng bôi đen sao chép thủ công.');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: safeTitle,
          text: captionText,
          url: shareUrlWithUtm,
        });
        setCopiedState('Đã mở khay chia sẻ hệ thống!');
      } catch {
        // User cancelled share sheet
      }
    } else {
      await copyToClipboard(captionText, 'Đã chép trọn bộ nội dung để dán lên mạng xã hội!');
    }
  };

  const handleDownloadPoster = () => {
    if (!posterDataUrl) return;
    const a = document.createElement('a');
    a.href = posterDataUrl;
    a.download = `toankhaisang-${activePlatform}-${payload.kind}-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setCopiedState(
      `Đã tải thẻ ảnh PNG chuẩn ${PLATFORM_META[activePlatform].label} (${PLATFORM_META[activePlatform].dimensionsLabel})!`
    );
  };

  const facebookShareHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    shareUrlWithUtm
  )}&quote=${encodeURIComponent(captionText)}`;

  const activeMeta = PLATFORM_META[activePlatform];

  return (
    <div
      className="fixed inset-0 z-[96] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Chia sẻ lan tỏa Toán Học Khai Sáng"
    >
      <div className="w-full max-w-3xl max-h-[92vh] bg-white rounded-xl border border-slate-300 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Bar with Prominent Crimson Close Button */}
        <div className="px-5 py-3.5 bg-[#0F2D52] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Share2 className="w-5 h-5 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                Bộ Đóng Gói Chia Sẻ 4 Kênh · Facebook · Zalo · TikTok · Instagram
              </h3>
              <p className="text-xs text-slate-300 truncate">
                Tự động căn kích thước ảnh PNG chuẩn từng nền tảng + nhúng link YouTube chính thống của Trung tâm
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ chia sẻ"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C8102E] hover:bg-[#A30D25] text-white text-xs font-bold shadow-md whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Đóng</span>
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4 bg-slate-50">
          {!isAllowedByPolicy ? (
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-sm">
              Quản trị viên hiện đang tạm tắt tính năng chia sẻ cho hạng mục này trong mục{' '}
              <strong>Quản trị Nền tảng → Chia sẻ Mạng Xã Hội</strong>.
            </div>
          ) : (
            <>
              {/* 4 Platform Tabs + Privacy Guard Switch */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl p-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(['facebook', 'zalo', 'tiktok', 'instagram'] as SocialPlatformTab[]).map((pKey) => {
                    const isActive = activePlatform === pKey;
                    return (
                      <button
                        key={pKey}
                        type="button"
                        onClick={() => setActivePlatform(pKey)}
                        className={`h-8 px-3 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                          isActive
                            ? 'bg-[#0F2D52] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {PLATFORM_META[pKey].label}
                      </button>
                    );
                  })}
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F2D52] cursor-pointer px-2 py-1 rounded bg-emerald-50 border border-emerald-200">
                  <input
                    type="checkbox"
                    checked={privacyGuard}
                    onChange={(e) => setPrivacyGuard(e.target.checked)}
                    className="rounded border-emerald-400 text-emerald-700"
                  />
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>Ẩn điểm chi tiết / Dùng tên thân mật</span>
                </label>
              </div>

              {/* Official YouTube Channel Integration Strip */}
              {payload.youtubeUrl && (
                <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Youtube className="w-4 h-4 text-[#C8102E] shrink-0" />
                    <span className="text-[#0F2D52] truncate">
                      <strong>Đã tích hợp Video YouTube chính thống:</strong>{' '}
                      {payload.youtubeTitle || payload.youtubeUrl}
                    </span>
                  </div>
                  <a
                    href={payload.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-[#C8102E] hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <span>Mở YouTube</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              {/* Branded PNG Card Preview */}
              <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0F2D52] inline-flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-[#C8102E]" />
                    <span>Thẻ ảnh tự động · {activeMeta.dimensionsLabel}</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleDownloadPoster}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F2D52] hover:bg-[#173d6b] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Tải ảnh PNG ({activeMeta.label})</span>
                  </button>
                </div>
                <div className="flex justify-center bg-slate-100 rounded-lg p-2">
                  <canvas
                    ref={canvasRef}
                    className={`rounded-lg border border-slate-200 shadow-sm ${
                      activePlatform === 'tiktok'
                        ? 'max-h-[380px] w-auto'
                        : activePlatform === 'instagram'
                          ? 'max-h-[340px] w-auto'
                          : 'w-full h-auto'
                    }`}
                  />
                </div>
              </div>

              {/* Parent Referral Code & Scannable QR Strip */}
              <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                    <Gift className="w-4 h-4 text-[#C8102E] shrink-0" />
                    <span>Mã giới thiệu Phụ huynh · Tặng 1 suất Đánh giá ZPD miễn phí</span>
                  </div>
                  <p className="text-[11px] text-slate-700 leading-relaxed">
                    Khi phụ huynh hoặc bạn bè truy cập qua mã{' '}
                    <strong className="font-mono text-[#0F2D52]">{effectiveRefCode}</strong>, hệ thống tự động chào đón và ghi nhận lượt lan tỏa trong CRM Trung tâm.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      void copyToClipboard(
                        shareUrlWithUtm,
                        `Đã chép link giới thiệu kèm mã ${effectiveRefCode}!`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white border border-amber-300 text-[11px] font-bold text-[#0F2D52] hover:bg-amber-100 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Chép Link mời ({effectiveRefCode})</span>
                  </button>
                </div>
                <div className="flex flex-col items-center gap-1 shrink-0 bg-white p-2 rounded-lg border border-amber-200">
                  <img
                    src={qrCodeDataUrl}
                    alt="Mã QR chia sẻ Toán Học Khai Sáng"
                    className="w-20 h-20 object-contain"
                  />
                  <span className="text-[10px] font-semibold text-slate-600 inline-flex items-center gap-1">
                    <QrCode className="w-3 h-3" />
                    <span>Quét mở ngay</span>
                  </span>
                </div>
              </div>

              {/* Platform-Tailored Caption Box */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>Nội dung chuẩn đăng {activeMeta.label} (kèm Link & Hashtag)</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void copyToClipboard(
                        captionText,
                        `Đã sao chép bài đăng chuẩn ${activeMeta.label}!`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Sao chép bài đăng</span>
                  </button>
                </div>
                <textarea
                  readOnly
                  value={captionText}
                  rows={5}
                  className="w-full text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-2.5 font-sans leading-relaxed"
                />
              </div>

              {/* 1-Click Distribution Channels */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <a
                  href={facebookShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#1877F2] hover:bg-[#1565D8] text-white text-xs font-bold whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Đăng Facebook</span>
                </a>
                <button
                  type="button"
                  onClick={() =>
                    void copyToClipboard(
                      captionText,
                      'Đã chép nội dung chuẩn Zalo — mở Zalo dán gửi nhóm Phụ huynh ngay!'
                    )
                  }
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#0068FF] hover:bg-[#0057D9] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Gửi Zalo</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActivePlatform('tiktok');
                    void copyToClipboard(
                      captionText,
                      'Đã chuyển khung dọc 9:16 & chép caption chuẩn TikTok/Instagram!'
                    );
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>TikTok / IG</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleNativeShare()}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Chia sẻ nhanh</span>
                </button>
              </div>

              {copiedState && (
                <div className="px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{copiedState}</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
