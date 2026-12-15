import { useEffect, useState } from "react";
import type {
  AcademicSemester,
  ClassRosterMemberDoc,
  ClassroomDoc,
  ExamSubmissionDoc,
} from "../../vinatest/vinatest-types";
import {
  createTeacherClassroom,
  importGoogleClassroomRosterToClass,
} from "../../../services/firestoreEcosystem";
import {
  connectGoogleWorkspacePopup,
  getWorkspaceAccessToken,
} from "../../../lib/firebase";
import {
  createGoogleClassroomCourseWork,
  createGoogleClassroomMaterial,
  ensureDriveFolder,
  exportRowsToGoogleSheets,
  listGoogleClassroomCourses,
  listGoogleClassroomCourseWork,
  listGoogleClassroomGuardians,
  listGoogleClassroomStudents,
  listGoogleClassroomSubmissions,
  loadGoogleClassroomSyncMap,
  pushGradeToGoogleClassroom,
  type GoogleClassroomCourse,
  type GoogleClassroomCourseWorkItem,
  type GoogleClassroomStudent,
  type GoogleClassroomSyncMap,
} from "../../../services/googleWorkspace";
import {
  loadCrossDeviceSyncMapUseCase,
  saveCrossDeviceSyncMapUseCase,
} from "../../../application/use-cases/examAndClassroomUseCases";

export interface GcMatchedGradeRow {
  studentName: string;
  googleUserId: string;
  classroomSubmissionId: string;
  localScore10: number;
  scaledGrade: number;
}

export interface PendingGcConfirmState {
  title: string;
  detail: string;
  onConfirm: () => Promise<void>;
}

interface UseClassroomGoogleSyncParams {
  uid: string | null;
  displayName: string;
  activeClassId: string;
  activeClassSummary: {
    id: string;
    name: string;
    code: string;
    academicYear: string;
    semester: string;
  } | null;
  teacherClassrooms: ClassroomDoc[];
  newClassYear: string;
  newClassSemester: AcademicSemester;
  roster: ClassRosterMemberDoc[];
  classSubmissions: ExamSubmissionDoc[];
  setSelectedClassId: (id: string) => void;
  setSubTab: (
    tab:
      | "assignments"
      | "roster"
      | "submissions"
      | "discussions"
      | "live_workspace"
      | "gradebook_reports",
  ) => void;
  setBanner: (b: { type: "ok" | "err"; text: string } | null) => void;
}

export function useClassroomGoogleSync(p: UseClassroomGoogleSyncParams) {
  const [gcSyncMap, setGcSyncMap] = useState<GoogleClassroomSyncMap>(() =>
    loadGoogleClassroomSyncMap(),
  );
  useEffect(() => {
    if (!p.uid) return;
    let active = true;
    void loadCrossDeviceSyncMapUseCase().then((merged) => {
      if (active) setGcSyncMap(merged);
    });
    return () => {
      active = false;
    };
  }, [p.uid]);

  const [gcBusy, setGcBusy] = useState(false);
  const [showGcImportModal, setShowGcImportModal] = useState(false);
  const [gcCoursesList, setGcCoursesList] = useState<GoogleClassroomCourse[]>([]);
  const [gcImportCourseId, setGcImportCourseId] = useState("");
  const [gcImportTargetLocalId, setGcImportTargetLocalId] = useState("__new__");
  const [gcImportCreateDriveFolder, setGcImportCreateDriveFolder] = useState(true);
  const [gcImportPreviewStudents, setGcImportPreviewStudents] = useState<GoogleClassroomStudent[]>([]);

  const [showGcShareModal, setShowGcShareModal] = useState(false);
  const [gcShareKind, setGcShareKind] = useState<"courseWork" | "material">("material");
  const [gcShareCourseId, setGcShareCourseId] = useState("");
  const [gcShareTitle, setGcShareTitle] = useState("Tài liệu & Đề ôn tập Toán Khai Sáng");
  const [gcShareDesc, setGcShareDesc] = useState(
    "Thầy/Cô gửi tài liệu ôn tập và đề thực hành chuẩn Bộ GD&ĐT.",
  );
  const [gcShareLinkUrl, setGcShareLinkUrl] = useState("");
  const [gcShareStudents, setGcShareStudents] = useState<GoogleClassroomStudent[]>([]);
  const [gcShareAssigneeMode, setGcShareAssigneeMode] = useState<
    "ALL_STUDENTS" | "INDIVIDUAL_STUDENTS"
  >("ALL_STUDENTS");
  const [gcShareSelectedIds, setGcShareSelectedIds] = useState<string[]>([]);

  const [showGcGradeModal, setShowGcGradeModal] = useState(false);
  const [gcGradeCourseId, setGcGradeCourseId] = useState("");
  const [gcCourseWorks, setGcCourseWorks] = useState<GoogleClassroomCourseWorkItem[]>([]);
  const [gcGradeWorkId, setGcGradeWorkId] = useState("");
  const [gcGradeShouldReturn, setGcGradeShouldReturn] = useState(true);
  const [gcMatchedRows, setGcMatchedRows] = useState<GcMatchedGradeRow[]>([]);
  const [pendingGcConfirm, setPendingGcConfirm] = useState<PendingGcConfirmState | null>(null);

  const ensureWorkspaceToken = async (): Promise<string | null> => {
    const existing = getWorkspaceAccessToken();
    if (existing) return existing;
    const res = await connectGoogleWorkspacePopup();
    return res.accessToken || null;
  };

  const activeLinkedGcCourse = p.activeClassId
    ? gcSyncMap.classroomToCourse[p.activeClassId]
    : undefined;

  const handleOpenGcImporter = async () => {
    setShowGcImportModal(true);
    p.setBanner(null);
    setGcImportPreviewStudents([]);
    try {
      setGcBusy(true);
      const token = await ensureWorkspaceToken();
      if (!token) return;
      const courses = await listGoogleClassroomCourses(token);
      setGcCoursesList(courses);
      if (courses.length > 0) {
        const firstId = courses[0].id;
        setGcImportCourseId(firstId);
        const students = await listGoogleClassroomStudents(firstId, token);
        setGcImportPreviewStudents(students);
      }
    } catch (err) {
      p.setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể tải lớp từ Google Classroom.",
      });
    } finally {
      setGcBusy(false);
    }
  };

  const handleSelectImportCourse = async (courseId: string) => {
    setGcImportCourseId(courseId);
    setGcImportPreviewStudents([]);
    if (!courseId) return;
    try {
      setGcBusy(true);
      const token = await ensureWorkspaceToken();
      if (!token) return;
      const students = await listGoogleClassroomStudents(courseId, token);
      setGcImportPreviewStudents(students);
    } catch (err) {
      p.setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể tải danh sách học sinh lớp này.",
      });
    } finally {
      setGcBusy(false);
    }
  };

  const requestConfirmGcImport = () => {
    const course = gcCoursesList.find((c) => c.id === gcImportCourseId);
    if (!course || !p.uid) return;
    const uid = p.uid;
    const targetClsName =
      gcImportTargetLocalId === "__new__"
        ? `${course.name}${course.section ? ` (${course.section})` : ""}`
        : p.teacherClassrooms.find((c) => c.id === gcImportTargetLocalId)?.name || course.name;

    setPendingGcConfirm({
      title: "Xác nhận Nhập lớp & Danh sách từ Google Classroom",
      detail: `Hệ thống sẽ nhập ${gcImportPreviewStudents.length} học sinh từ Google Classroom "${course.name}" vào lớp "${targetClsName}"${
        gcImportCreateDriveFolder
          ? ` và tạo thư mục "Toán Khai Sáng / ${course.name}" trên Google Drive`
          : ""
      }.`,
      onConfirm: async () => {
        const token = await ensureWorkspaceToken();
        if (!token) throw new Error("Chưa kết nối Google Workspace.");
        const guardiansMap = await listGoogleClassroomGuardians(course.id, token);

        let localClsId = gcImportTargetLocalId;
        if (localClsId === "__new__") {
          const gradeGuess = Number(course.name.match(/\b(9|10|11|12)\b/)?.[1] || 12);
          const created = await createTeacherClassroom({
            teacherId: uid,
            teacherName: p.displayName,
            name: targetClsName,
            academicYear: p.newClassYear,
            semester: p.newClassSemester,
            grade: gradeGuess,
            subjects: ["math"],
          });
          localClsId = created.id;
        }

        const rosterResult = await importGoogleClassroomRosterToClass({
          classroomId: localClsId,
          students: gcImportPreviewStudents.map((s) => ({
            googleUserId: s.userId,
            fullName: s.fullName,
            guardianEmail: guardiansMap[s.userId],
          })),
        });

        let driveFolderId: string | undefined;
        let driveFolderUrl: string | undefined;
        if (gcImportCreateDriveFolder) {
          const root = await ensureDriveFolder("Toán Khai Sáng", undefined, token);
          const clsFolder = await ensureDriveFolder(course.name, root.folderId, token);
          driveFolderId = clsFolder.folderId;
          driveFolderUrl = clsFolder.webViewLink;
        }

        const nextMap: GoogleClassroomSyncMap = {
          ...gcSyncMap,
          classroomToCourse: {
            ...gcSyncMap.classroomToCourse,
            [localClsId]: {
              courseId: course.id,
              courseName: course.name,
              driveFolderId,
              driveFolderUrl,
            },
          },
          studentToGoogleUser: { ...gcSyncMap.studentToGoogleUser },
        };
        for (const st of gcImportPreviewStudents) {
          nextMap.studentToGoogleUser[`gc_${st.userId}`] = {
            googleUserId: st.userId,
            fullName: st.fullName,
            email: st.emailAddress,
          };
        }
        void saveCrossDeviceSyncMapUseCase(nextMap);
        setGcSyncMap(nextMap);
        p.setSelectedClassId(localClsId);
        setShowGcImportModal(false);
        p.setSubTab("roster");
        p.setBanner({
          type: "ok",
          text: `Đã đồng bộ lớp "${targetClsName}": thêm mới ${rosterResult.addedCount} học sinh, cập nhật ${rosterResult.updatedCount} học sinh${
            driveFolderUrl ? " và tạo thư mục lớp trên Google Drive!" : "!"
          }`,
        });
      },
    });
  };

  const handleOpenGcShareModal = async (defaultKind: "courseWork" | "material") => {
    setGcShareKind(defaultKind);
    setShowGcShareModal(true);
    setGcShareSelectedIds([]);
    const originUrl =
      typeof window !== "undefined" ? window.location.origin : "https://thuvien.toankhaisang.app";
    setGcShareLinkUrl(`${originUrl}/?embed=eureka_exam`);
    try {
      setGcBusy(true);
      const token = await ensureWorkspaceToken();
      if (!token) return;
      const courses = gcCoursesList.length > 0 ? gcCoursesList : await listGoogleClassroomCourses(token);
      setGcCoursesList(courses);
      const initialCourseId = activeLinkedGcCourse?.courseId || courses[0]?.id || "";
      setGcShareCourseId(initialCourseId);
      if (initialCourseId) {
        const stus = await listGoogleClassroomStudents(initialCourseId, token);
        setGcShareStudents(stus);
      }
    } catch (err) {
      p.setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể tải dữ liệu Google Classroom.",
      });
    } finally {
      setGcBusy(false);
    }
  };

  const requestConfirmGcShare = () => {
    const course = gcCoursesList.find((c) => c.id === gcShareCourseId);
    if (!course) return;
    if (gcShareAssigneeMode === "INDIVIDUAL_STUDENTS" && gcShareSelectedIds.length === 0) {
      p.setBanner({
        type: "err",
        text: "Hãy tích chọn ít nhất 1 học sinh để gửi bài/học liệu cá nhân hóa.",
      });
      return;
    }
    const targetText =
      gcShareAssigneeMode === "INDIVIDUAL_STUDENTS"
        ? `${gcShareSelectedIds.length} học sinh được chọn`
        : "Toàn bộ lớp";
    setPendingGcConfirm({
      title:
        gcShareKind === "courseWork"
          ? "Xác nhận Giao Bài tập lên Google Classroom"
          : "Xác nhận Chia sẻ Học liệu / Thư viện lên Google Classroom",
      detail: `Đăng "${gcShareTitle}" vào lớp "${course.name}" cho ${targetText}.`,
      onConfirm: async () => {
        const token = await ensureWorkspaceToken();
        if (!token) throw new Error("Chưa kết nối Google Workspace.");
        if (gcShareKind === "courseWork") {
          const created = await createGoogleClassroomCourseWork(
            {
              courseId: course.id,
              title: gcShareTitle,
              description: gcShareDesc,
              linkUrl: gcShareLinkUrl.trim() || undefined,
              maxPoints: 10,
              assigneeMode: gcShareAssigneeMode,
              studentIds:
                gcShareAssigneeMode === "INDIVIDUAL_STUDENTS" ? gcShareSelectedIds : undefined,
            },
            token,
          );
          p.setBanner({
            type: "ok",
            text: `Đã đăng bài tập "${gcShareTitle}" lên Google Classroom (${targetText})! Mã bài: ${created.courseWorkId}`,
          });
        } else {
          await createGoogleClassroomMaterial(
            {
              courseId: course.id,
              title: gcShareTitle,
              description: gcShareDesc,
              linkUrl: gcShareLinkUrl.trim() || undefined,
              assigneeMode: gcShareAssigneeMode,
              studentIds:
                gcShareAssigneeMode === "INDIVIDUAL_STUDENTS" ? gcShareSelectedIds : undefined,
            },
            token,
          );
          p.setBanner({
            type: "ok",
            text: `Đã chia sẻ học liệu "${gcShareTitle}" lên Google Classroom (${targetText})!`,
          });
        }
        setShowGcShareModal(false);
      },
    });
  };

  const buildMatchedGradeRows = async (
    courseId: string,
    work: GoogleClassroomCourseWorkItem,
    token?: string | null,
  ) => {
    const [gcStus, gcSubs] = await Promise.all([
      listGoogleClassroomStudents(courseId, token),
      listGoogleClassroomSubmissions(courseId, work.id, token),
    ]);
    const maxPts = work.maxPoints || 10;
    const rows: GcMatchedGradeRow[] = [];

    for (const gcSub of gcSubs) {
      const gcStudent = gcStus.find((s) => s.userId === gcSub.userId);
      const gcName = (gcStudent?.fullName || "").trim().toLowerCase();
      const matchedLocal = p.classSubmissions.find((ls) => {
        if (ls.studentId === `gc_${gcSub.userId}`) return true;
        if (gcName && ls.studentName.trim().toLowerCase() === gcName) return true;
        return false;
      });
      if (matchedLocal && gcStudent) {
        const scaled = Number(((matchedLocal.finalScore10 / 10) * maxPts).toFixed(2));
        rows.push({
          studentName: gcStudent.fullName,
          googleUserId: gcSub.userId,
          classroomSubmissionId: gcSub.id,
          localScore10: matchedLocal.finalScore10,
          scaledGrade: scaled,
        });
      }
    }
    setGcMatchedRows(rows);
  };

  const handleOpenGcGradePushback = async () => {
    setShowGcGradeModal(true);
    setGcMatchedRows([]);
    try {
      setGcBusy(true);
      const token = await ensureWorkspaceToken();
      if (!token) return;
      const courses = gcCoursesList.length > 0 ? gcCoursesList : await listGoogleClassroomCourses(token);
      setGcCoursesList(courses);
      const courseId = activeLinkedGcCourse?.courseId || courses[0]?.id || "";
      setGcGradeCourseId(courseId);
      if (courseId) {
        const works = await listGoogleClassroomCourseWork(courseId, token);
        setGcCourseWorks(works);
        const appOwned = works.find((w) => w.associatedWithDeveloper) || works[0];
        if (appOwned) {
          setGcGradeWorkId(appOwned.id);
          await buildMatchedGradeRows(courseId, appOwned, token);
        }
      }
    } catch (err) {
      p.setBanner({
        type: "err",
        text: err instanceof Error ? err.message : "Không thể tải danh sách bài tập Classroom.",
      });
    } finally {
      setGcBusy(false);
    }
  };

  const requestConfirmPushGradesToClassroom = () => {
    if (!gcGradeCourseId || !gcGradeWorkId || gcMatchedRows.length === 0) return;
    setPendingGcConfirm({
      title: "Xác nhận Đẩy điểm lên Google Classroom",
      detail: `Hệ thống sẽ ghi điểm cho ${gcMatchedRows.length} học sinh khớp tên/ID lên Google Classroom${
        gcGradeShouldReturn ? " và trả bài (Return) cho học sinh xem điểm ngay" : ""
      }.`,
      onConfirm: async () => {
        const token = await ensureWorkspaceToken();
        if (!token) throw new Error("Chưa kết nối Google Workspace.");
        for (const row of gcMatchedRows) {
          await pushGradeToGoogleClassroom(
            {
              courseId: gcGradeCourseId,
              courseWorkId: gcGradeWorkId,
              submissionId: row.classroomSubmissionId,
              assignedGrade: row.scaledGrade,
              draftGrade: row.scaledGrade,
              shouldReturn: gcGradeShouldReturn,
            },
            token,
          );
        }
        setShowGcGradeModal(false);
        p.setBanner({
          type: "ok",
          text: `Đã đồng bộ thành công điểm của ${gcMatchedRows.length} học sinh lên Google Classroom!`,
        });
      },
    });
  };

  const requestExportGradebookToSheets = () => {
    if (!p.activeClassSummary) return;
    const summary = p.activeClassSummary;
    setPendingGcConfirm({
      title: "Xác nhận Xuất Bảng điểm lớp ra Google Sheets",
      detail: `Tạo bảng tính Google Sheets gồm ${p.roster.length} học sinh của lớp "${summary.name}" và lưu trên Google Drive.`,
      onConfirm: async () => {
        const token = await ensureWorkspaceToken();
        if (!token) throw new Error("Chưa kết nối Google Workspace.");
        const res = await exportRowsToGoogleSheets(
          {
            spreadsheetTitle: `Toán Khai Sáng — Bảng điểm ${summary.name}`,
            sheetTitle: "BangDiemLop",
            headers: [
              "Họ và tên",
              "Nhóm học tập",
              "Số bài đã nộp",
              "Điểm TB (/10)",
              "Email Phụ huynh",
            ],
            rows: p.roster.map((m) => {
              const stuSubs = p.classSubmissions.filter((s) => s.studentId === m.studentId);
              const avg =
                stuSubs.length > 0
                  ? Number(
                      (
                        stuSubs.reduce((acc, s) => acc + s.finalScore10, 0) / stuSubs.length
                      ).toFixed(2),
                    )
                  : 0;
              return [m.studentName, m.targetGroup, stuSubs.length, avg, m.parentEmail || ""];
            }),
          },
          token,
        );
        p.setBanner({
          type: "ok",
          text: `Đã xuất Bảng điểm Google Sheets thành công! URL: ${res.spreadsheetUrl}`,
        });
      },
    });
  };

  return {
    gcBusy,
    setGcBusy,
    activeLinkedGcCourse,
    showGcImportModal,
    setShowGcImportModal,
    gcCoursesList,
    gcImportCourseId,
    gcImportTargetLocalId,
    setGcImportTargetLocalId,
    gcImportCreateDriveFolder,
    setGcImportCreateDriveFolder,
    gcImportPreviewStudents,
    showGcShareModal,
    setShowGcShareModal,
    gcShareKind,
    setGcShareKind,
    gcShareCourseId,
    setGcShareCourseId,
    gcShareTitle,
    setGcShareTitle,
    gcShareDesc,
    setGcShareDesc,
    gcShareLinkUrl,
    setGcShareLinkUrl,
    gcShareStudents,
    setGcShareStudents,
    gcShareAssigneeMode,
    setGcShareAssigneeMode,
    gcShareSelectedIds,
    setGcShareSelectedIds,
    showGcGradeModal,
    setShowGcGradeModal,
    gcGradeCourseId,
    setGcGradeCourseId,
    gcCourseWorks,
    setGcCourseWorks,
    gcGradeWorkId,
    setGcGradeWorkId,
    gcGradeShouldReturn,
    setGcGradeShouldReturn,
    gcMatchedRows,
    setGcMatchedRows,
    pendingGcConfirm,
    setPendingGcConfirm,
    handleOpenGcImporter,
    handleSelectImportCourse,
    requestConfirmGcImport,
    handleOpenGcShareModal,
    requestConfirmGcShare,
    buildMatchedGradeRows,
    handleOpenGcGradePushback,
    requestConfirmPushGradesToClassroom,
    requestExportGradebookToSheets,
  };
}
