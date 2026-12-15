import React from "react";
import type { User as FirebaseUser } from "firebase/auth";
import { LogIn, LogOut, ShieldCheck, User, X } from "lucide-react";
import { EdgeAdminWarehouseModal } from "../components/EdgeAdminWarehouseModal";
import { MemberRegistrationModal } from "../components/MemberRegistrationModal";
import { SharedResourceViewerModal } from "../components/SharedResourceViewerModal";
import { TeacherStudentHandbookModal } from "../components/TeacherStudentHandbookModal";
import type { SharedResourceRecord } from "../domain/ports";
import { isRootAdminEmail } from "../services/firestoreEcosystem";
import type { PersonaMode, UserProfileDoc } from "../modules/vinatest/vinatest-types";
import type { MainTab } from "./navigationConfig";

interface ModalRegistryProps {
  showAccountModal: boolean;
  setShowAccountModal: (open: boolean) => void;
  showHandbookModal: boolean;
  setShowHandbookModal: (open: boolean) => void;
  showEdgeAdminModal: boolean;
  setShowEdgeAdminModal: (open: boolean) => void;
  showRegistrationModal: boolean;
  setShowRegistrationModal: (open: boolean) => void;
  firebaseUser: FirebaseUser | null;
  userProfile: UserProfileDoc | null;
  displayName: string;
  activePersona: PersonaMode;
  isAdmin: boolean;
  authError: string | null;
  summaryStars: number;
  summaryXp: number;
  sharedResource: SharedResourceRecord | null;
  sharedLoading: boolean;
  onClearShareSlugParam: () => void;
  onRemixSharedResource: (resource: SharedResourceRecord) => Promise<void>;
  onGoogleSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSwitchPersona: (mode: PersonaMode) => Promise<void>;
  onSetActiveTab: (tab: MainTab) => void;
  onShowToast: (msg: string) => void;
}

export const ModalRegistry: React.FC<ModalRegistryProps> = ({
  showAccountModal,
  setShowAccountModal,
  showHandbookModal,
  setShowHandbookModal,
  showEdgeAdminModal,
  setShowEdgeAdminModal,
  showRegistrationModal,
  setShowRegistrationModal,
  firebaseUser,
  userProfile,
  displayName,
  activePersona,
  isAdmin,
  authError,
  summaryStars,
  summaryXp,
  sharedResource,
  sharedLoading,
  onClearShareSlugParam,
  onRemixSharedResource,
  onGoogleSignIn,
  onSignOut,
  onSwitchPersona,
  onSetActiveTab,
  onShowToast,
}) => {
  return (
    <>
      {showAccountModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
                Tài khoản &amp; Vai trò Hệ sinh thái
              </h3>
              <button
                type="button"
                onClick={() => setShowAccountModal(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {authError && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-800">
                {authError}
              </div>
            )}

            <div className="space-y-4 text-xs">
              {firebaseUser ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3 space-y-1">
                  <div className="font-extrabold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <User className="h-4 w-4 text-emerald-600" />
                    <span>{displayName}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-slate-500 dark:text-slate-400">
                    <span>{firebaseUser.email}</span>
                    {firebaseUser.emailVerified && (
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        · Đã xác thực Google Auth
                      </span>
                    )}
                    {isAdmin && (
                      <span className="font-extrabold text-blue-700 dark:text-blue-400">
                        · Quản trị viên{isRootAdminEmail(firebaseUser.email) ? " Gốc" : ""}
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[11px] font-bold text-amber-700 dark:text-amber-400">
                    Mentor XP: {userProfile?.mentorXp || 0} · Đã giúp: {userProfile?.helpedCount || 0} · Sao:{" "}
                    {summaryStars} · XP: {summaryXp}
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3">
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    Đăng nhập Google để đồng bộ Kho Đáp án Chuẩn, Lớp học theo năm học, Bài chấm
                    AI/Thầy, Thư viện riêng và Mạng lưới Trợ giúp.
                  </p>
                  <button
                    type="button"
                    onClick={onGoogleSignIn}
                    className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-blue-700 py-2.5 font-extrabold text-white hover:bg-blue-800 cursor-pointer"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>Đăng nhập bằng Google</span>
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <div className="font-extrabold text-slate-800 dark:text-slate-200">
                  Chọn giao diện theo vai trò của bạn:
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "student", label: "Học sinh" },
                    { id: "teacher", label: "Giáo viên" },
                    { id: "volunteer", label: "Tình nguyện viên" },
                  ].map((roleOpt) => (
                    <button
                      key={roleOpt.id}
                      type="button"
                      onClick={() => onSwitchPersona(roleOpt.id as PersonaMode)}
                      className={`min-h-[44px] rounded-xl border py-2 font-extrabold cursor-pointer ${
                        activePersona === roleOpt.id
                          ? "border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200"
                          : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-300"
                      }`}
                    >
                      {roleOpt.label}
                    </button>
                  ))}
                </div>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onSetActiveTab("admin");
                    setShowAccountModal(false);
                  }}
                  className="inline-flex w-full min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-blue-700 py-2.5 font-extrabold text-white hover:bg-slate-800 dark:hover:bg-blue-600 cursor-pointer"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Mở Trung tâm Điều hành Quản trị</span>
                </button>
              )}

              {firebaseUser && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAccountModal(false);
                      setShowRegistrationModal(true);
                    }}
                    className="inline-flex w-full min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 py-2 font-extrabold text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 cursor-pointer"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>Hồ sơ Đăng ký &amp; Xác minh Danh tính</span>
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex w-full min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 py-2.5 font-extrabold text-red-700 dark:text-red-300 hover:bg-red-100 cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Đăng xuất tài khoản</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <TeacherStudentHandbookModal
        open={showHandbookModal}
        initialRole={activePersona === "teacher" ? "teacher" : "student"}
        onClose={() => setShowHandbookModal(false)}
        onJumpToTab={(tab) => onSetActiveTab(tab)}
      />

      <SharedResourceViewerModal
        resource={sharedResource}
        loading={sharedLoading}
        onClose={onClearShareSlugParam}
        onRemixToStudio={onRemixSharedResource}
      />

      <EdgeAdminWarehouseModal
        open={showEdgeAdminModal}
        onClose={() => setShowEdgeAdminModal(false)}
        googleEmail={firebaseUser?.email || null}
        googleEmailVerified={Boolean(firebaseUser?.emailVerified)}
        isGoogleAdmin={isAdmin}
      />

      <MemberRegistrationModal
        open={showRegistrationModal}
        blocking={false}
        firebaseUser={firebaseUser}
        userProfile={userProfile}
        onGoogleSignIn={onGoogleSignIn}
        onSignOut={onSignOut}
        onClose={() => setShowRegistrationModal(false)}
        onSubmitted={() => {
          setShowRegistrationModal(false);
          onShowToast("Đã gửi hồ sơ đăng ký & xác minh danh tính thành công!");
        }}
      />
    </>
  );
};
