import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  createInitialPlatformGovernanceConfig,
  resolveExamStudioFeaturePolicy,
  type ActiveClassroomSessionRecord,
  type ClassroomSecurityAlert,
  type PlatformGovernanceConfig,
  type SessionCheckinPayload,
  type SessionCheckinResponse,
} from '../types/platformGovernance';

/**
 * Computes a deterministic, privacy-safe browser/device fingerprint hash (no secrets stored).
 * Combined with server-side IP inspection to catch multi-device/multi-location student account sharing.
 */
export function computeClientDeviceFingerprint(): {
  fingerprint: string;
  deviceSummary: string;
} {
  if (typeof window === 'undefined') {
    return { fingerprint: 'ssr-device', deviceSummary: 'Server Render' };
  }
  const nav = window.navigator;
  const scr = window.screen;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Ho_Chi_Minh';
  const cores = nav.hardwareConcurrency || 4;
  const lang = nav.language || 'vi-VN';
  const platform =
    (nav as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
    nav.platform ||
    'Web';
  const ua = nav.userAgent || '';

  const browserLabel = ua.includes('Edg')
    ? 'Edge'
    : ua.includes('Chrome')
    ? 'Chrome'
    : ua.includes('Firefox')
    ? 'Firefox'
    : ua.includes('Safari')
    ? 'Safari'
    : 'Trình duyệt';

  const deviceType = /Mobile|Android|iPhone|iPad/i.test(ua) ? 'Di động / Tablet' : 'Máy tính';
  const rawSeed = `${platform}|${scr.width}x${scr.height}x${scr.colorDepth}|${tz}|${cores}|${lang}|${browserLabel}`;

  // Simple FNV-1a 32-bit hash -> hex string
  let hash = 0x811c9dc5;
  for (let i = 0; i < rawSeed.length; i++) {
    hash ^= rawSeed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const fpHex = (hash >>> 0).toString(16).padStart(8, '0');

  return {
    fingerprint: `dev-${fpHex}-${scr.width}x${scr.height}`,
    deviceSummary: `${deviceType} · ${browserLabel} (${platform}, ${scr.width}×${scr.height})`,
  };
}

export async function fetchPlatformGovernanceConfig(): Promise<PlatformGovernanceConfig> {
  const defaults = createInitialPlatformGovernanceConfig();
  try {
    const res = await fetch('/api/platform/config');
    if (res.ok) {
      const data = (await res.json()) as Partial<PlatformGovernanceConfig>;
      if (data && Array.isArray(data.calculators) && data.securityPolicy && data.socialSharePolicy) {
        return {
          ...defaults,
          ...data,
          classroomControlPolicy: {
            ...defaults.classroomControlPolicy,
            ...(data.classroomControlPolicy || {}),
          },
          examStudioFeaturePolicy: resolveExamStudioFeaturePolicy(data.examStudioFeaturePolicy),
        };
      }
    }
  } catch {
    // Graceful fallback to initial defaults
  }
  return defaults;
}

export async function savePlatformGovernanceConfig(
  config: PlatformGovernanceConfig
): Promise<PlatformGovernanceConfig> {
  const res = await fetch('/api/platform/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Không thể lưu cấu hình quản trị nền tảng.');
  }
  const saved = (await res.json()) as PlatformGovernanceConfig;
  void mirrorPlatformGovernanceToFirestore(saved).catch(() => {});
  return saved;
}

export async function mirrorPlatformGovernanceToFirestore(
  config: PlatformGovernanceConfig
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const enabledCalculatorIds = config.calculators
    .filter((c) => c.enabledOnFrontend)
    .map((c) => c.id.slice(0, 60))
    .slice(0, 20);

  await setDoc(doc(db, 'platform_governance', 'main'), {
    enabledCalculatorIds,
    examModeLockEnabled: Boolean(config.examModeLockEnabled),
    moetRegulationRef: (config.moetRegulationRef || 'Quy chế Bộ GD&ĐT').slice(0, 160),
    studentMaxConcurrent: Math.max(1, Math.min(2, Math.round(config.securityPolicy.studentMaxConcurrent || 1))),
    parentMaxConcurrentPerStudent: Math.max(
      1,
      Math.min(4, Math.round(config.securityPolicy.parentMaxConcurrentPerStudent || 2))
    ),
    studentDuplicateAction:
      config.securityPolicy.studentDuplicateAction === 'kick_previous'
        ? 'kick_previous'
        : 'block_second',
    socialShareEnabled: Boolean(config.socialSharePolicy.enabled),
    allowResourceShare: Boolean(config.socialSharePolicy.allowResourceShare),
    allowAchievementCards: Boolean(config.socialSharePolicy.allowAchievementCards),
    allowCenterActivitiesShare: Boolean(config.socialSharePolicy.allowCenterActivitiesShare),
    defaultHashtags: config.socialSharePolicy.defaultHashtags.join(' ').slice(0, 200),
    updatedAt: serverTimestamp(),
  });
}

// ============================================================================
// CLASSROOM ANTI-ACCOUNT-SHARING & PARENT 2-SLOT CONCURRENCY API
// ============================================================================

export async function checkinClassroomSession(
  payload: SessionCheckinPayload
): Promise<SessionCheckinResponse> {
  const res = await fetch('/api/classroom/session/checkin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Không thể xác thực phiên vào lớp học.');
  }
  return (await res.json()) as SessionCheckinResponse;
}

export async function heartbeatClassroomSession(sessionId: string): Promise<{
  active: boolean;
  revokedReason?: string;
}> {
  try {
    const res = await fetch('/api/classroom/session/heartbeat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    });
    if (res.ok) {
      return (await res.json()) as { active: boolean; revokedReason?: string };
    }
  } catch {
    // Keep silent on transient network jitter
  }
  return { active: true };
}

export async function checkoutClassroomSession(sessionId: string): Promise<void> {
  try {
    await fetch('/api/classroom/session/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    });
  } catch {
    // Non-blocking cleanup
  }
}

export async function fetchClassroomSecurityMonitor(roomId?: string): Promise<{
  sessions: ActiveClassroomSessionRecord[];
  alerts: ClassroomSecurityAlert[];
}> {
  const qs = roomId ? `?roomId=${encodeURIComponent(roomId)}` : '';
  const res = await fetch(`/api/classroom/security/monitor${qs}`);
  if (!res.ok) {
    return { sessions: [], alerts: [] };
  }
  return (await res.json()) as {
    sessions: ActiveClassroomSessionRecord[];
    alerts: ClassroomSecurityAlert[];
  };
}

export async function resolveClassroomSecurityAlert(payload: {
  alertId: string;
  action: 'approve_device_switch' | 'keep_blocked' | 'revoke_session';
  sessionId?: string;
  reviewerName: string;
}): Promise<{ ok: boolean; messageVi: string }> {
  const res = await fetch('/api/classroom/security/resolve', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Không thể xử lý cảnh báo bảo mật.');
  }
  return (await res.json()) as { ok: boolean; messageVi: string };
}
