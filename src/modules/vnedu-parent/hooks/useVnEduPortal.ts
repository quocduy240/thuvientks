import { useEffect, useMemo, useState } from "react";
import {
  verifyAndLinkByQrToken,
  verifyTuitionInvoiceSettlement,
} from "../../../adapters/cloudflareEdgeClient";
import { notifyParentEmbedHost } from "../../../core/embed-sdk";
import { resolveGradingStandardForStage } from "../../../core/edu-engines";
import {
  classifyChildGrowthWho,
  linkNewChildByStudentCode,
  loadVnEduParentLocalDatabase,
  pushDedupedInboxMessage,
  saveVnEduParentLocalDatabase,
  syncParentDataWithAzotaLocalDb,
} from "../vnedu-parent-engine";
import type {
  LeaveRequestTicket,
  LinkedChildProfile,
  MedicineInstructionTicket,
  MessageChannelType,
  PhysicalGrowthRecord,
  PickupDropoffRegistration,
  TuitionInvoice,
  VnEduParentLocalDatabase,
} from "../vnedu-parent-types";

export type VnEduScreenTab =
  | "multi_child_switcher"
  | "home_dashboard"
  | "gradebook"
  | "messages_inbox"
  | "attendance_timetable"
  | "tuition_payment"
  | "preschool_suite";

export type VnEduPreschoolSubTab =
  | "good_child"
  | "nutrition_menu"
  | "physical_growth"
  | "medicine_pickup";

export interface UseVnEduPortalOptions {
  currentUser?: {
    uid?: string;
    displayName?: string | null;
    email?: string | null;
    phoneNumber?: string | null;
  } | null;
  tenantId: string;
}

export function useVnEduPortal({ currentUser, tenantId }: UseVnEduPortalOptions) {
  const [db, setDb] = useState<VnEduParentLocalDatabase>(() =>
    loadVnEduParentLocalDatabase(tenantId),
  );
  const [activeTab, setActiveTab] = useState<VnEduScreenTab>("home_dashboard");
  const [selectedChildId, setSelectedChildId] = useState<string>(
    () => db.children[0]?.id || "",
  );
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [linkMode, setLinkMode] = useState<"qr_token" | "manual_code">("qr_token");
  const [qrInviteInput, setQrInviteInput] = useState<string>("");
  const [linkStudentCode, setLinkStudentCode] = useState<string>("");
  const [linkClassCode, setLinkClassCode] = useState<string>("");
  const [linkStudentName, setLinkStudentName] = useState<string>("");
  const [linkingBusy, setLinkingBusy] = useState(false);

  const [selectedSemester, setSelectedSemester] = useState<"HK1" | "HK2" | "CA_NAM">("HK1");
  const [showSemesterRetrospectiveModal, setShowSemesterRetrospectiveModal] =
    useState<boolean>(false);

  const [messageFilterChannel, setMessageFilterChannel] = useState<"ALL" | MessageChannelType>(
    "ALL",
  );
  const [chatMessageInput, setChatMessageInput] = useState<string>("");

  const [leaveFromDate, setLeaveFromDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [leaveToDate, setLeaveToDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [leaveSession, setLeaveSession] = useState<"CA_NGAY" | "BUOI_SANG" | "BUOI_CHIEU">(
    "CA_NGAY",
  );
  const [leaveReasonCategory, setLeaveReasonCategory] = useState<
    LeaveRequestTicket["reasonCategory"]
  >("Ốm / Sốt / Khám bệnh");
  const [leaveReasonDetail, setLeaveReasonDetail] = useState<string>("");

  const [verifyingInvoiceId, setVerifyingInvoiceId] = useState<string | null>(null);
  const [txRefDraftByInvoice, setTxRefDraftByInvoice] = useState<Record<string, string>>({});
  const [receiptModalInvoice, setReceiptModalInvoice] = useState<TuitionInvoice | null>(null);

  const [preschoolSubTab, setPreschoolSubTab] = useState<VnEduPreschoolSubTab>("good_child");
  const [newWeightKg, setNewWeightKg] = useState<number>(0);
  const [newHeightCm, setNewHeightCm] = useState<number>(0);
  const [newMeasureMonth, setNewMeasureMonth] = useState<string>("");

  const [medSymptoms, setMedSymptoms] = useState<string>("");
  const [medList, setMedList] = useState<string>("");
  const [medTime, setMedTime] = useState<string>("11:30 (Sau bữa trưa)");
  const [pickupType, setPickupType] =
    useState<PickupDropoffRegistration["pickupType"]>("Đăng ký đón muộn");
  const [pickupTime, setPickupTime] = useState<string>("17:30");
  const [pickupGuardianName, setPickupGuardianName] = useState<string>("");
  const [pickupGuardianPhone, setPickupGuardianPhone] = useState<string>("");

  const [showFloatingAiBot, setShowFloatingAiBot] = useState<boolean>(false);

  useEffect(() => {
    saveVnEduParentLocalDatabase(db, tenantId);
  }, [db, tenantId]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((c) => (c === msg ? null : c));
    }, 4500);
  };

  const activeChild = useMemo(
    () => db.children.find((c) => c.id === selectedChildId) || db.children[0],
    [db.children, selectedChildId],
  );

  const isPreschoolTheme = activeChild?.stage === "preschool";
  const gradingStandard = activeChild
    ? resolveGradingStandardForStage(activeChild.stage)
    : "tt22_score10";

  const childGrades = useMemo(
    () =>
      db.subjectGrades.filter(
        (g) =>
          g.childId === activeChild?.id &&
          (selectedSemester === "CA_NAM" || g.semester === selectedSemester),
      ),
    [db.subjectGrades, activeChild, selectedSemester],
  );

  const childMessages = useMemo(
    () =>
      db.inboxMessages.filter(
        (m) =>
          m.childId === activeChild?.id &&
          (messageFilterChannel === "ALL" || m.channel === messageFilterChannel),
      ),
    [db.inboxMessages, activeChild, messageFilterChannel],
  );

  const childTimetable = useMemo(
    () =>
      db.attendanceAndTimetables.find((a) => a.childId === activeChild?.id) ||
      db.attendanceAndTimetables[0],
    [db.attendanceAndTimetables, activeChild],
  );

  const childInvoices = useMemo(
    () => db.tuitionInvoices.filter((inv) => inv.childId === activeChild?.id),
    [db.tuitionInvoices, activeChild],
  );

  const childAwards = useMemo(
    () =>
      db.goodChildAwards.filter((a) => a.childId === activeChild?.id).length > 0
        ? db.goodChildAwards.filter((a) => a.childId === activeChild?.id)
        : db.goodChildAwards,
    [db.goodChildAwards, activeChild],
  );

  const childMenus = useMemo(
    () =>
      db.nutritionMenus.filter((m) => m.childId === activeChild?.id).length > 0
        ? db.nutritionMenus.filter((m) => m.childId === activeChild?.id)
        : db.nutritionMenus,
    [db.nutritionMenus, activeChild],
  );

  const childGrowthRecords = useMemo(
    () =>
      db.physicalGrowthRecords.filter((r) => r.childId === activeChild?.id).length > 0
        ? db.physicalGrowthRecords.filter((r) => r.childId === activeChild?.id)
        : db.physicalGrowthRecords,
    [db.physicalGrowthRecords, activeChild],
  );

  const handleManualSyncWithAzota = () => {
    const synced = syncParentDataWithAzotaLocalDb(db);
    setDb(synced);
    showToast("Đã đồng bộ tức thời bảng điểm & bài nộp mới nhất từ Eureka LMS!");
  };

  const handleLinkChildByCode = () => {
    const res = linkNewChildByStudentCode({
      db,
      studentCodeInput: linkStudentCode,
      classCodeInput: linkClassCode,
      fallbackFullName: linkStudentName,
      tenantId,
    });
    setDb(res.updatedDb);
    if (res.linkedChild) {
      setSelectedChildId(res.linkedChild.id);
      notifyParentEmbedHost({
        type: "CHILD_SELECTED",
        tenantId,
        payload: { studentCode: res.linkedChild.studentCode },
      });
    }
    showToast(res.message);
  };

  const handleLinkByQrToken = async () => {
    if (!qrInviteInput.trim()) {
      showToast("Vui lòng dán mã mời QR từ giáo viên chủ nhiệm.");
      return;
    }
    setLinkingBusy(true);
    try {
      const verified = await verifyAndLinkByQrToken(qrInviteInput.trim());
      const res = linkNewChildByStudentCode({
        db,
        studentCodeInput: verified.studentCode,
        classCodeInput: verified.classCodeHash,
        fallbackFullName: verified.studentName,
        tenantId: verified.tenantId,
      });
      setDb(res.updatedDb);
      if (res.linkedChild) {
        setSelectedChildId(res.linkedChild.id);
        notifyParentEmbedHost({
          type: "CHILD_SELECTED",
          tenantId: verified.tenantId,
          payload: { studentCode: verified.studentCode },
        });
      }
      setQrInviteInput("");
      showToast(res.message);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Mã mời QR chưa hợp lệ hoặc đã hết hạn.");
    } finally {
      setLinkingBusy(false);
    }
  };

  const handleSubmitLeaveRequest = () => {
    if (!activeChild) return;
    if (!leaveReasonDetail.trim()) {
      showToast("Vui lòng nhập lý do xin nghỉ học cụ thể để GVCN nắm thông tin!");
      return;
    }
    const ticket: LeaveRequestTicket = {
      id: `leave-${Date.now()}`,
      childId: activeChild.id,
      childName: activeChild.fullName,
      className: activeChild.className,
      fromDate: leaveFromDate,
      toDate: leaveToDate,
      session: leaveSession,
      reasonCategory: leaveReasonCategory,
      reasonDetail: leaveReasonDetail.trim(),
      parentPhone: db.parentAccount.phone,
      createdAt: new Date().toISOString(),
      approvalStatus: "pending",
      approvedByTeacher: activeChild.homeroomTeacherName,
    };

    const nextWithMsg = pushDedupedInboxMessage(
      { ...db, leaveRequests: [ticket, ...db.leaveRequests] },
      {
        id: `msg-leave-${ticket.id}`,
        idempotencyKey: `leave-${ticket.id}`,
        childId: activeChild.id,
        channel: "OTT",
        category: "attendance_alert",
        senderName: activeChild.homeroomTeacherName,
        title: "Đã tiếp nhận Đơn xin nghỉ phép trực tuyến",
        content: `Đơn xin nghỉ phép của em ${activeChild.fullName} (${activeChild.className}) ngày ${leaveFromDate} (${leaveSession}) đang chờ GVCN xác nhận. Lý do: ${leaveReasonCategory} - ${leaveReasonDetail.trim()}.`,
        createdAt: new Date().toISOString(),
        dateLabel: new Date().toLocaleDateString("vi-VN"),
        timeLabel: new Date().toLocaleTimeString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        isRead: false,
      },
    );

    setDb(nextWithMsg);
    setLeaveReasonDetail("");
    showToast(
      `Đã gửi đơn xin nghỉ phép cho ${activeChild.fullName} tới ${activeChild.homeroomTeacherName}!`,
    );
  };

  const handleVerifyPayInvoice = async (invoice: TuitionInvoice) => {
    setVerifyingInvoiceId(invoice.id);
    try {
      const txRef = (txRefDraftByInvoice[invoice.id] || "").trim() || undefined;
      const verified = await verifyTuitionInvoiceSettlement({
        invoiceId: invoice.id,
        studentCode: invoice.studentCode,
        amountVnd: invoice.totalAmountVnd,
        transactionRef: txRef,
      });

      const updatedInvoices = db.tuitionInvoices.map((inv) =>
        inv.id === invoice.id
          ? {
              ...inv,
              status: "paid" as const,
              paidAt: verified.settledAt,
              paymentMethod: "VietQR Napas 247" as const,
              transactionRef: verified.transactionRef,
            }
          : inv,
      );

      const updatedChildren = db.children.map((c) => {
        if (c.id !== invoice.childId) return c;
        const remaining = updatedInvoices
          .filter((i) => i.childId === c.id && i.status === "unpaid")
          .reduce((s, i) => s + i.totalAmountVnd, 0);
        return { ...c, unpaidTuitionVnd: remaining };
      });

      setDb((prev) => ({
        ...prev,
        tuitionInvoices: updatedInvoices,
        children: updatedChildren,
      }));
      notifyParentEmbedHost({
        type: "RESIZE",
        tenantId,
        payload: {
          event: "tuition_settled",
          invoiceId: invoice.id,
          transactionRef: verified.transactionRef,
        },
      });
      showToast(
        `Đã đối soát & xác nhận thanh toán hóa đơn ${invoice.id} (${invoice.totalAmountVnd.toLocaleString("vi-VN")}đ)!`,
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : "Chưa ghi nhận giao dịch từ ngân hàng. Vui lòng quét VietQR hoặc liên hệ Tài vụ đối soát.",
      );
    } finally {
      setVerifyingInvoiceId(null);
    }
  };

  const handleAddGrowthRecord = () => {
    if (!activeChild) return;
    const result = classifyChildGrowthWho(newWeightKg, newHeightCm);
    const rec: PhysicalGrowthRecord = {
      id: `grw-${Date.now()}`,
      childId: activeChild.id,
      measureMonth: newMeasureMonth,
      weightKg: newWeightKg,
      heightCm: newHeightCm,
      bmi: result.bmi,
      classification: result.classification,
      healthNote: result.healthNote,
    };
    setDb((prev) => ({
      ...prev,
      physicalGrowthRecords: [rec, ...prev.physicalGrowthRecords],
    }));
    showToast(
      `Đã lưu chỉ số tháng ${newMeasureMonth}: ${newWeightKg}kg / ${newHeightCm}cm (${result.classification})!`,
    );
  };

  const handleSubmitMedicineTicket = () => {
    if (!activeChild || !medList.trim()) {
      showToast("Vui lòng nhập tên thuốc và liều lượng dặn cô giáo!");
      return;
    }
    const ticket: MedicineInstructionTicket = {
      id: `med-${Date.now()}`,
      childId: activeChild.id,
      date: new Date().toISOString().slice(0, 10),
      diseaseSymptoms: medSymptoms.trim() || "Theo dõi sức khỏe",
      medicineList: medList.trim(),
      dosageTime: medTime,
      parentNote: "Nhờ cô giáo cho cháu uống đúng giờ giúp gia đình.",
      nurseConfirmed: false,
      confirmedBy: `Đang gửi tới ${activeChild.homeroomTeacherName}`,
    };
    setDb((prev) => ({
      ...prev,
      medicineTickets: [ticket, ...prev.medicineTickets],
    }));
    setMedSymptoms("");
    setMedList("");
    showToast(`Đã gửi đơn dặn thuốc cho ${activeChild.homeroomTeacherName}!`);
  };

  const handleSubmitPickupRegistration = () => {
    if (!activeChild) return;
    const reg: PickupDropoffRegistration = {
      id: `pick-${Date.now()}`,
      childId: activeChild.id,
      date: new Date().toISOString().slice(0, 10),
      pickupType,
      expectedTime: pickupTime,
      guardianName:
        pickupGuardianName.trim() || currentUser?.displayName || db.parentAccount.fullName,
      guardianRelation:
        pickupType === "Nhờ người thân đón hộ" ? "Người thân được ủy quyền" : "Bố/Mẹ",
      guardianPhone: pickupGuardianPhone.trim() || db.parentAccount.phone,
      guardianIdCard: "Đã xác thực tài khoản",
      status: "confirmed",
    };
    setDb((prev) => ({
      ...prev,
      pickupRegistrations: [reg, ...prev.pickupRegistrations],
    }));
    setPickupGuardianName("");
    setPickupGuardianPhone("");
    showToast(`Đã đăng ký "${pickupType}" lúc ${pickupTime} cho bé ${activeChild.fullName}!`);
  };

  const handleSwitchChild = (child: LinkedChildProfile) => {
    setSelectedChildId(child.id);
    setActiveTab("home_dashboard");
    notifyParentEmbedHost({
      type: "CHILD_SELECTED",
      tenantId,
      payload: {
        studentCode: child.studentCode,
        stage: child.stage,
      },
    });
    showToast(`Đã chuyển sang hồ sơ của ${child.fullName} (${child.className})!`);
  };

  const handleMarkAllMessagesRead = () => {
    if (!activeChild) return;
    setDb((prev) => ({
      ...prev,
      inboxMessages: prev.inboxMessages.map((m) =>
        m.childId === activeChild.id ? { ...m, isRead: true } : m,
      ),
      children: prev.children.map((c) =>
        c.id === activeChild.id ? { ...c, unreadMessagesCount: 0 } : c,
      ),
    }));
    showToast("Đã đánh dấu đọc tất cả tin nhắn!");
  };

  const handleMarkMessageRead = (msgId: string) => {
    setDb((prev) => ({
      ...prev,
      inboxMessages: prev.inboxMessages.map((m) => (m.id === msgId ? { ...m, isRead: true } : m)),
    }));
  };

  const handleSendChatMessage = () => {
    if (!activeChild || !chatMessageInput.trim()) return;
    const next = pushDedupedInboxMessage(db, {
      id: `msg-chat-${Date.now()}`,
      idempotencyKey: `chat-${Date.now()}`,
      childId: activeChild.id,
      channel: "OTT",
      category: "teacher_chat",
      senderName: `Phụ huynh gửi ${activeChild.homeroomTeacherName}`,
      title: "Tin nhắn trao đổi từ Phụ huynh",
      content: chatMessageInput.trim(),
      createdAt: new Date().toISOString(),
      dateLabel: new Date().toLocaleDateString("vi-VN"),
      timeLabel: new Date().toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      }),
      isRead: true,
    });
    setDb(next);
    setChatMessageInput("");
    showToast(`Đã gửi tin nhắn tới ${activeChild.homeroomTeacherName}!`);
  };

  return {
    db,
    activeTab,
    setActiveTab,
    toastMsg,
    showToast,
    linkMode,
    setLinkMode,
    qrInviteInput,
    setQrInviteInput,
    linkStudentCode,
    setLinkStudentCode,
    linkClassCode,
    setLinkClassCode,
    linkStudentName,
    setLinkStudentName,
    linkingBusy,
    selectedSemester,
    setSelectedSemester,
    showSemesterRetrospectiveModal,
    setShowSemesterRetrospectiveModal,
    messageFilterChannel,
    setMessageFilterChannel,
    chatMessageInput,
    setChatMessageInput,
    leaveFromDate,
    setLeaveFromDate,
    leaveToDate,
    setLeaveToDate,
    leaveSession,
    setLeaveSession,
    leaveReasonCategory,
    setLeaveReasonCategory,
    leaveReasonDetail,
    setLeaveReasonDetail,
    verifyingInvoiceId,
    txRefDraftByInvoice,
    setTxRefDraftByInvoice,
    receiptModalInvoice,
    setReceiptModalInvoice,
    preschoolSubTab,
    setPreschoolSubTab,
    newWeightKg,
    setNewWeightKg,
    newHeightCm,
    setNewHeightCm,
    newMeasureMonth,
    setNewMeasureMonth,
    medSymptoms,
    setMedSymptoms,
    medList,
    setMedList,
    medTime,
    setMedTime,
    pickupType,
    setPickupType,
    pickupTime,
    setPickupTime,
    pickupGuardianName,
    setPickupGuardianName,
    pickupGuardianPhone,
    setPickupGuardianPhone,
    showFloatingAiBot,
    setShowFloatingAiBot,
    activeChild,
    isPreschoolTheme,
    gradingStandard,
    childGrades,
    childMessages,
    childTimetable,
    childInvoices,
    childAwards,
    childMenus,
    childGrowthRecords,
    handleManualSyncWithAzota,
    handleLinkChildByCode,
    handleLinkByQrToken,
    handleSubmitLeaveRequest,
    handleVerifyPayInvoice,
    handleAddGrowthRecord,
    handleSubmitMedicineTicket,
    handleSubmitPickupRegistration,
    handleSwitchChild,
    handleMarkAllMessagesRead,
    handleMarkMessageRead,
    handleSendChatMessage,
  };
}
