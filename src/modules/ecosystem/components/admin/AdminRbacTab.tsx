import React from "react";
import { CheckCircle2, Eye, Lock, Search, Unlock, XCircle } from "lucide-react";
import type {
  IdentityVerificationStatus,
  MemberAccessStatus,
  MemberPlanTier,
  PersonaMode,
  UserProfileDoc,
} from "../../../vinatest/vinatest-types";
import { isRootAdminEmail } from "../../../../services/firestoreEcosystem";

interface AdminRbacTabProps {
  uid: string | null;
  email: string | null;
  busyId: string | null;
  allUsersCount: number;
  allAdminsCount: number;
  pendingMembersCount: number;
  filteredUsers: UserProfileDoc[];
  adminUidSet: Set<string>;
  adminEmailByUid: Map<string, string>;
  userSearch: string;
  setUserSearch: (val: string) => void;
  roleFilter: "all" | PersonaMode | "admin";
  setRoleFilter: (val: "all" | PersonaMode | "admin") => void;
  accessFilter: "all" | MemberAccessStatus;
  setAccessFilter: (val: "all" | MemberAccessStatus) => void;
  planFilter: "all" | MemberPlanTier;
  setPlanFilter: (val: "all" | MemberPlanTier) => void;
  statusFilter: "all" | "active" | "suspended";
  setStatusFilter: (val: "all" | "active" | "suspended") => void;
  onRoleChange: (user: UserProfileDoc, nextRole: PersonaMode) => Promise<void>;
  onToggleAccountStatus: (user: UserProfileDoc) => Promise<void>;
  onToggleAdminGrant: (user: UserProfileDoc, currentlyAdmin: boolean) => Promise<void>;
  onReviewMemberAccess: (
    user: UserProfileDoc,
    patch: {
      accessStatus?: MemberAccessStatus;
      planTier?: MemberPlanTier;
      identityStatus?: IdentityVerificationStatus;
      personaMode?: PersonaMode;
    },
    successMsg: string,
  ) => Promise<void>;
  onOpenEvidenceModal: (user: UserProfileDoc) => Promise<void>;
}

export const AdminRbacTab: React.FC<AdminRbacTabProps> = ({
  uid,
  email,
  busyId,
  allUsersCount,
  allAdminsCount,
  pendingMembersCount,
  filteredUsers,
  adminUidSet,
  adminEmailByUid,
  userSearch,
  setUserSearch,
  roleFilter,
  setRoleFilter,
  accessFilter,
  setAccessFilter,
  planFilter,
  setPlanFilter,
  statusFilter,
  setStatusFilter,
  onRoleChange,
  onToggleAccountStatus,
  onToggleAdminGrant,
  onReviewMemberAccess,
  onOpenEvidenceModal,
}) => (
  <section className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
      <div>
        <h2 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
          Quản Trị Thành Viên, Xác Minh Danh Tính &amp; Gói Miễn phí / Đóng phí
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Duyệt tài khoản Gmail mới đăng ký, kiểm tra minh chứng danh tính thật, cấp/hủy quyền truy cập và nâng cấp gói Đóng phí (Pro).
        </p>
      </div>
      <div className="font-mono text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
        {filteredUsers.length} / {allUsersCount} tài khoản · {allAdminsCount + 1} Admin
      </div>
    </div>

    {pendingMembersCount > 0 && (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs">
        <div className="font-bold text-amber-900 dark:text-amber-200">
          Hiện có <span className="font-mono text-sm font-black">{pendingMembersCount}</span> hồ sơ thành viên mới đăng ký qua Gmail đang chờ Admin duyệt &amp; xác minh danh tính.
        </div>
        <button
          type="button"
          onClick={() => setAccessFilter("pending")}
          className="rounded-lg bg-amber-700 px-3 py-1.5 font-extrabold text-white hover:bg-amber-800 cursor-pointer"
        >
          Lọc hồ sơ Chờ duyệt
        </button>
      </div>
    )}

    <div className="grid gap-2.5 md:grid-cols-12">
      <div className="relative md:col-span-4">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={userSearch}
          onChange={(e) => setUserSearch(e.target.value)}
          placeholder="Tìm tên, Gmail, trường học, UID..."
          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-600 focus:outline-none"
        />
      </div>
      <div className="md:col-span-2">
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as "all" | PersonaMode | "admin")}
          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <option value="all">Mọi vai trò</option>
          <option value="student">Học sinh</option>
          <option value="teacher">Giáo viên</option>
          <option value="volunteer">Tình nguyện viên</option>
          <option value="admin">Có quyền Admin</option>
        </select>
      </div>
      <div className="md:col-span-2">
        <select
          value={accessFilter}
          onChange={(e) => setAccessFilter(e.target.value as "all" | MemberAccessStatus)}
          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <option value="all">Mọi quyền truy cập</option>
          <option value="pending">Chờ duyệt ({pendingMembersCount})</option>
          <option value="approved">Đã cấp quyền</option>
          <option value="revoked">Đã hủy quyền</option>
        </select>
      </div>
      <div className="md:col-span-2">
        <select
          value={planFilter}
          onChange={(e) => setPlanFilter(e.target.value as "all" | MemberPlanTier)}
          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <option value="all">Mọi gói</option>
          <option value="free">Miễn phí (Free)</option>
          <option value="paid">Đóng phí (Pro)</option>
        </select>
      </div>
      <div className="md:col-span-2">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "suspended")}
          className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          <option value="all">Mọi trạng thái</option>
          <option value="active">Đang hoạt động</option>
          <option value="suspended">Đang tạm khóa</option>
        </select>
      </div>
    </div>

    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead>
          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
            <th className="py-2.5 pr-3 font-bold">Thành viên &amp; Gmail</th>
            <th className="py-2.5 px-3 font-bold">Danh tính &amp; Trường</th>
            <th className="py-2.5 px-3 font-bold">Vai trò &amp; Gói</th>
            <th className="py-2.5 px-3 font-bold">Quyền truy cập</th>
            <th className="py-2.5 pl-3 font-bold text-right">Thao tác quản trị</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {filteredUsers.map((user) => {
            const isRoot = user.uid === uid && isRootAdminEmail(email);
            const isUserAdmin = isRoot || adminUidSet.has(user.uid) || isRootAdminEmail(user.email);
            const isSuspended = user.accountStatus === "suspended";
            const accStatus: MemberAccessStatus = isUserAdmin ? "approved" : user.accessStatus || "approved";
            const idStatus: IdentityVerificationStatus =
              user.identityStatus || (isUserAdmin ? "verified" : "unverified");
            const planTier: MemberPlanTier = user.planTier || "free";
            return (
              <tr key={user.uid} className={isSuspended || accStatus === "revoked" ? "opacity-70" : ""}>
                <td className="py-3 pr-3 align-top">
                  <div className="font-bold text-slate-900 dark:text-slate-100">
                    {user.displayName}
                    {user.uid === uid && (
                      <span className="ml-1.5 text-[10px] font-extrabold text-blue-700 dark:text-blue-400">
                        (Bạn)
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                    {user.email || adminEmailByUid.get(user.uid) || user.uid}
                    {user.emailVerified ? " · Gmail xác thực" : ""}
                  </div>
                  <div className="font-mono text-[10px] text-slate-400 tabular-nums mt-0.5">
                    {user.xp || 0} XP · {user.stars || 0}★ · M-XP {user.mentorXp || 0}
                  </div>
                </td>
                <td className="py-3 px-3 align-top space-y-1">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    {user.schoolName || "Chưa khai báo trường"}
                  </div>
                  {user.gradeOrSubject && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {user.gradeOrSubject}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`text-[10px] font-extrabold ${
                        idStatus === "verified"
                          ? "text-emerald-700 dark:text-emerald-400"
                          : idStatus === "pending_review"
                            ? "text-amber-700 dark:text-amber-400"
                            : idStatus === "rejected"
                              ? "text-rose-700 dark:text-rose-400"
                              : "text-slate-500"
                      }`}
                    >
                      {idStatus === "verified"
                        ? "Danh tính: Đã xác minh"
                        : idStatus === "pending_review"
                          ? "Danh tính: Chờ đối chiếu"
                          : idStatus === "rejected"
                            ? "Danh tính: Từ chối"
                            : "Danh tính: Chưa gửi"}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onOpenEvidenceModal(user)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-600 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Eye className="h-2.5 w-2.5" />
                      <span>Xem minh chứng</span>
                    </button>
                  </div>
                </td>
                <td className="py-3 px-3 align-top space-y-1.5">
                  <select
                    aria-label={`Vai trò của ${user.displayName}`}
                    disabled={busyId === user.uid}
                    value={user.personaMode}
                    onChange={(e) => void onRoleChange(user, e.target.value as PersonaMode)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1 text-[11px] font-bold text-slate-800 dark:text-slate-100"
                  >
                    <option value="student">Học sinh</option>
                    <option value="teacher">Giáo viên</option>
                    <option value="volunteer">Tình nguyện viên</option>
                  </select>
                  <button
                    type="button"
                    disabled={busyId === user.uid || isUserAdmin}
                    onClick={() =>
                      void onReviewMemberAccess(
                        user,
                        { planTier: planTier === "paid" ? "free" : "paid" },
                        `Đã chuyển "${user.displayName}" sang gói ${
                          planTier === "paid" ? "Miễn phí (Free)" : "Đóng phí (Pro)"
                        }.`,
                      )
                    }
                    className={`w-full rounded-lg px-2 py-1 text-[11px] font-extrabold border cursor-pointer disabled:opacity-50 ${
                      planTier === "paid" || isUserAdmin
                        ? "border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200"
                        : "border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {isUserAdmin
                      ? "Gói Pro (Admin)"
                      : planTier === "paid"
                        ? "Gói Đóng phí (Pro) ⇄"
                        : "Gói Miễn phí (Free) ⇄"}
                  </button>
                </td>
                <td className="py-3 px-3 align-top space-y-1.5">
                  <div
                    className={`text-[11px] font-extrabold ${
                      accStatus === "approved"
                        ? "text-emerald-700 dark:text-emerald-400"
                        : accStatus === "pending"
                          ? "text-amber-700 dark:text-amber-400"
                          : "text-rose-700 dark:text-rose-400"
                    }`}
                  >
                    {accStatus === "approved"
                      ? "Đang cấp quyền"
                      : accStatus === "pending"
                        ? "Đang chờ duyệt"
                        : "Đã hủy quyền"}
                  </div>
                  {isRoot || isRootAdminEmail(adminEmailByUid.get(user.uid)) || isRootAdminEmail(user.email) ? (
                    <div className="font-mono text-[10px] font-extrabold text-blue-700 dark:text-blue-400">
                      Admin Gốc (Cố định)
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busyId === `adm-${user.uid}`}
                      onClick={() => void onToggleAdminGrant(user, isUserAdmin)}
                      className={`rounded-lg px-2 py-1 text-[10px] font-extrabold transition cursor-pointer ${
                        isUserAdmin
                          ? "border border-blue-300 dark:border-blue-700 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200"
                          : "border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {isUserAdmin ? "Thu hồi Admin" : "Cấp quyền Admin"}
                    </button>
                  )}
                </td>
                <td className="py-3 pl-3 align-top text-right space-y-1.5">
                  {!isUserAdmin && (
                    <div className="flex flex-wrap justify-end gap-1">
                      {accStatus !== "approved" && (
                        <button
                          type="button"
                          disabled={busyId === user.uid}
                          onClick={() =>
                            void onReviewMemberAccess(
                              user,
                              { accessStatus: "approved", identityStatus: "verified" },
                              `Đã duyệt & cấp quyền truy cập + xác minh danh tính cho "${user.displayName}".`,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-emerald-800 cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Duyệt &amp; Cấp quyền</span>
                        </button>
                      )}
                      {accStatus !== "revoked" && (
                        <button
                          type="button"
                          disabled={busyId === user.uid || user.uid === uid}
                          onClick={() =>
                            void onReviewMemberAccess(
                              user,
                              { accessStatus: "revoked" },
                              `Đã hủy quyền truy cập của "${user.displayName}".`,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1 text-[11px] font-extrabold text-rose-700 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
                        >
                          <XCircle className="h-3 w-3" />
                          <span>Hủy quyền</span>
                        </button>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap justify-end gap-1">
                    {idStatus !== "verified" && !isUserAdmin && (
                      <button
                        type="button"
                        disabled={busyId === user.uid}
                        onClick={() =>
                          void onReviewMemberAccess(
                            user,
                            { identityStatus: "verified" },
                            `Đã xác minh danh tính thật cho "${user.displayName}".`,
                          )
                        }
                        className="rounded-lg border border-emerald-300 px-2 py-1 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 cursor-pointer"
                      >
                        Xác minh danh tính
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === user.uid || user.uid === uid}
                      onClick={() => void onToggleAccountStatus(user)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-extrabold disabled:opacity-40 cursor-pointer ${
                        isSuspended
                          ? "border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                          : "border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50"
                      }`}
                    >
                      {isSuspended ? (
                        <>
                          <Unlock className="h-3 w-3" />
                          <span>Mở khóa</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3 w-3" />
                          <span>Tạm khóa</span>
                        </>
                      )}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </section>
);
