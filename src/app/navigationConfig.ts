import {
  BookOpen,
  Compass,
  GraduationCap,
  Grid3X3,
  HeartHandshake,
  ShieldCheck,
  Trophy,
  Users,
  Wand2,
  type LucideIcon,
} from "lucide-react";
import { lazyWithRetry } from "../utils/lazyWithRetry";
import type {
  PersistedUserDatabase,
  PersonaMode,
  VinaTestDataLibrary,
} from "../modules/vinatest/vinatest-types";

export const TeacherStudioPanel = lazyWithRetry(() =>
  import("../modules/ecosystem/TeacherStudioPanel").then((m) => ({
    default: m.TeacherStudioPanel,
  })),
);
export const ClassroomEcosystemPanel = lazyWithRetry(() =>
  import("../modules/ecosystem/ClassroomEcosystemPanel").then((m) => ({
    default: m.ClassroomEcosystemPanel,
  })),
);
export const PersonalVaultAndPeerHelpPanel = lazyWithRetry(() =>
  import("../modules/ecosystem/PersonalVaultAndPeerHelpPanel").then((m) => ({
    default: m.PersonalVaultAndPeerHelpPanel,
  })),
);
export const AdminGovernancePanel = lazyWithRetry(() =>
  import("../modules/ecosystem/AdminGovernancePanel").then((m) => ({
    default: m.AdminGovernancePanel,
  })),
);
export const VnEduParentConnectPortal = lazyWithRetry(() =>
  import("../modules/vnedu-parent/VnEduParentConnectPortal").then((m) => ({
    default: m.VnEduParentConnectPortal,
  })),
);
export const LiveWorkspaceClassroomHub = lazyWithRetry(() =>
  import("../components/LiveWorkspaceClassroomHub").then((m) => ({
    default: m.LiveWorkspaceClassroomHub,
  })),
);
export const ToanKhaiSangArenaModule = lazyWithRetry(
  () => import("../modules/toankhaisang/ToanKhaiSangArenaModule"),
);
export const EurekaTeacherClassroomLMS = lazyWithRetry(() =>
  import("../modules/eureka-lms/EurekaTeacherClassroomLMS").then((m) => ({
    default: m.EurekaTeacherClassroomLMS,
  })),
);
export const StandaloneExamStudioPage = lazyWithRetry(() =>
  import("../components/StandaloneExamStudioPage").then((m) => ({
    default: m.StandaloneExamStudioPage,
  })),
);
export const OnlineExamRoomView = lazyWithRetry(() =>
  import("../components/OnlineExamRoomView").then((m) => ({
    default: m.OnlineExamRoomView,
  })),
);
export const Cv7991PartitionWorkspace = lazyWithRetry(() =>
  import("../web/Cv7991PartitionWorkspace").then((m) => ({
    default: m.Cv7991PartitionWorkspace,
  })),
);

export type MainTab =
  | "overview"
  | "arena"
  | "cv7991_bank"
  | "studio"
  | "classrooms"
  | "vault_help"
  | "admin"
  | "eureka_lms"
  | "vnedu_parent";

export interface NavItemConfig {
  id: MainTab;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
}

export const STORAGE_KEY_PREFIX = "toankhaisang_db_v6_";
export const LEGACY_STORAGE_KEY_PREFIX = "toankhaisang_vinatest_db_v5_";

export function isExamStudioHashRoute(hashStr: string): boolean {
  const normalized = (hashStr || "").replace(/^#\/?/, "").split("?")[0].toLowerCase();
  return normalized === "exam-studio" || normalized === "soan-de";
}

export const EMPTY_SEED_LIBRARY: VinaTestDataLibrary = {
  meta: {
    sourceApp: "toankhaisang.app",
    version: "6.2",
    exportedAt: "",
    description: "",
  },
  starRules: {
    initialStars: 50,
    referralRewardStars: 20,
    mockExamRewards: [],
    pvpBattleRewards: {
      questionCount: 5,
      timeLimitSeconds: 300,
      winnerStars: 15,
      drawStars: 8,
      participantStars: 3,
    },
  },
  tracks: [],
  subjects: [],
  questions: [],
  documentRepository: [],
  classrooms: [],
};

export function loadUserDatabase(uid: string): Partial<PersistedUserDatabase> | null {
  try {
    const raw =
      localStorage.getItem(`${STORAGE_KEY_PREFIX}${uid}`) ||
      localStorage.getItem(`${LEGACY_STORAGE_KEY_PREFIX}${uid}`);
    if (!raw) return null;
    return JSON.parse(raw) as Partial<PersistedUserDatabase>;
  } catch {
    return null;
  }
}

export function buildNavItems(activePersona: PersonaMode, isAdmin: boolean): NavItemConfig[] {
  const adminItem: NavItemConfig = {
    id: "admin",
    label: "Quản trị",
    shortLabel: "Quản trị",
    icon: ShieldCheck,
  };
  const eurekaItem: NavItemConfig = {
    id: "eureka_lms",
    label: "Eureka LMS",
    shortLabel: "Eureka LMS",
    icon: GraduationCap,
  };
  const vnEduItem: NavItemConfig = {
    id: "vnedu_parent",
    label: "Sổ Liên Lạc",
    shortLabel: "Liên lạc",
    icon: BookOpen,
  };
  const cv7991BankItem: NavItemConfig = {
    id: "cv7991_bank",
    label: "Ma trận 7991",
    shortLabel: "Ma trận 7991",
    icon: Grid3X3,
  };

  if (activePersona === "teacher") {
    return [
      { id: "overview", label: "Bảng điều khiển", shortLabel: "Trang chủ", icon: Compass },
      eurekaItem,
      vnEduItem,
      { id: "studio", label: "Xưởng Đề", shortLabel: "Xưởng Đề", icon: Wand2 },
      cv7991BankItem,
      { id: "classrooms", label: "Lớp & Chấm bài", shortLabel: "Lớp học", icon: Users },
      { id: "arena", label: "Kho Đề 2.067", shortLabel: "Kho Đề", icon: Trophy },
      ...(isAdmin ? [adminItem] : []),
    ];
  }
  if (activePersona === "volunteer") {
    return [
      { id: "overview", label: "Trực chiến", shortLabel: "Trang chủ", icon: Compass },
      eurekaItem,
      vnEduItem,
      { id: "vault_help", label: "Hàng đợi Trợ giúp", shortLabel: "Trợ giúp", icon: HeartHandshake },
      { id: "arena", label: "Kho Đề 2.067", shortLabel: "Kho Đề", icon: Trophy },
      cv7991BankItem,
      ...(isAdmin ? [adminItem] : []),
    ];
  }
  return [
    { id: "overview", label: "Trang chủ", shortLabel: "Trang chủ", icon: Compass },
    eurekaItem,
    vnEduItem,
    { id: "arena", label: "Phòng thi & Kho Đề", shortLabel: "Phòng thi", icon: Trophy },
    cv7991BankItem,
    { id: "classrooms", label: "Lớp học", shortLabel: "Lớp học", icon: Users },
    { id: "vault_help", label: "Thư viện & Hỏi bài", shortLabel: "Thư viện", icon: HeartHandshake },
    ...(isAdmin ? [adminItem] : []),
  ];
}
