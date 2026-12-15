import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged, type User as FirebaseUser } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import type { ThemeMode } from "../components/ThemeAndPwaControls";
import {
  DEFAULT_FEATURE_ENTITLEMENTS,
  type FeatureEntitlementConfig,
} from "../core/feature-entitlements";
import { fetchFeatureEntitlementConfigEdge } from "../adapters/cloudflareEdgeClient";
import {
  flushPendingOfflineDataUseCase,
  hydrateOfflineKnowledgeUseCase,
  loadSharedResourceUseCase,
} from "../application/use-cases/examAndClassroomUseCases";
import type { SharedResourceRecord } from "../domain/ports";
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  testFirestoreConnection,
} from "../lib/firebase";
import {
  ensureUserProfile,
  isRootAdminEmail,
  subscribeAdminRecord,
  subscribeCanonicalQuestions,
  subscribeCommunityHelpers,
  subscribeEnrolledClasses,
  subscribeFeatureEntitlements,
  subscribeHelpTickets,
  subscribePersonalVault,
  subscribeSubmissionsForRole,
  subscribeTeacherClassrooms,
} from "../services/firestoreEcosystem";
import type {
  CanonicalQuestionDoc,
  ClassroomDoc,
  EnrolledClassRefDoc,
  ExamSubmissionDoc,
  PeerHelpTicketDoc,
  PersistedUserDatabase,
  PersonaMode,
  PersonalVaultItemDoc,
  UserProfileDoc,
  VinaTestDataLibrary,
} from "../modules/vinatest/vinatest-types";
import {
  EMPTY_SEED_LIBRARY,
  isExamStudioHashRoute,
  loadUserDatabase,
  type MainTab,
} from "./navigationConfig";

export function useDeepLinkAndAuth(setTheme: (next: ThemeMode) => void) {
  const [reportIdParam, setReportIdParam] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get("report");
    } catch {
      return null;
    }
  });
  const [examCodeParam, setExamCodeParam] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get("exam");
    } catch {
      return null;
    }
  });
  const [embedParams] = useState<{ module: string | null; tenant: string }>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      return {
        module: sp.get("embed"),
        tenant: sp.get("tenant") || "tks-national",
      };
    } catch {
      return { module: null, tenant: "tks-national" };
    }
  });
  const [shareSlugParam, setShareSlugParam] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get("share");
    } catch {
      return null;
    }
  });
  const [sharedResource, setSharedResource] = useState<SharedResourceRecord | null>(null);
  const [sharedLoading, setSharedLoading] = useState(false);
  const [examStudioRouteActive, setExamStudioRouteActive] = useState<boolean>(() =>
    typeof window !== "undefined" ? isExamStudioHashRoute(window.location.hash) : false,
  );
  const [activeTab, setActiveTab] = useState<MainTab>(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("partition") === "cv7991" || window.location.hash === "#cv7991") {
        return "cv7991_bank";
      }
    } catch {
      // ignore URL parse error
    }
    return "overview";
  });

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfileDoc | null>(null);
  const [hasAdminRecord, setHasAdminRecord] = useState(false);
  const [guestPersona, setGuestPersona] = useState<PersonaMode>("student");
  const syncedThemeUidRef = useRef<string | null>(null);

  const [canonicalQuestions, setCanonicalQuestions] = useState<CanonicalQuestionDoc[]>([]);
  const [teacherClassrooms, setTeacherClassrooms] = useState<ClassroomDoc[]>([]);
  const [enrolledClassRefs, setEnrolledClassRefs] = useState<EnrolledClassRefDoc[]>([]);
  const [submissions, setSubmissions] = useState<ExamSubmissionDoc[]>([]);
  const [vaultItems, setVaultItems] = useState<PersonalVaultItemDoc[]>([]);
  const [helpTickets, setHelpTickets] = useState<PeerHelpTicketDoc[]>([]);
  const [communityHelpers, setCommunityHelpers] = useState<UserProfileDoc[]>([]);
  const [featureConfig, setFeatureConfig] = useState<FeatureEntitlementConfig>(
    DEFAULT_FEATURE_ENTITLEMENTS,
  );
  const [showRegistrationModal, setShowRegistrationModal] = useState(false);
  const [tenantTheme, setTenantTheme] = useState<{
    tenantId: string;
    brandName: string;
    primaryColor: string;
    logoUrl: string | null;
    isCustomDomain: boolean;
  }>({
    tenantId: "tks-national",
    brandName: "Toán Khai Sáng",
    primaryColor: "#1d4ed8",
    logoUrl: null,
    isCustomDomain: false,
  });

  const activeUid = firebaseUser?.uid || "guest-ks-student";
  const displayName =
    userProfile?.displayName || firebaseUser?.displayName || "Học viên Khai Sáng";
  const activePersona: PersonaMode = userProfile?.personaMode || guestPersona;
  const isAdmin = Boolean(
    firebaseUser?.emailVerified &&
      (isRootAdminEmail(firebaseUser?.email) || hasAdminRecord),
  );

  const [seedLibrary, setSeedLibrary] = useState<VinaTestDataLibrary>(EMPTY_SEED_LIBRARY);
  const [userDb, setUserDb] = useState<Partial<PersistedUserDatabase> | null>(() =>
    loadUserDatabase("guest-ks-student"),
  );

  useEffect(() => {
    let active = true;
    const hydrateSeedLibrary = async () => {
      try {
        const res = await fetch("/api/cf/snapshot");
        if (res.ok) {
          const snapshot = (await res.json()) as {
            library?: VinaTestDataLibrary;
            seedLibrary?: VinaTestDataLibrary;
          };
          const remoteLib = snapshot.seedLibrary || snapshot.library;
          if (remoteLib && Array.isArray(remoteLib.questions) && remoteLib.questions.length > 0) {
            if (active) setSeedLibrary(remoteLib);
            return;
          }
        }
      } catch {
        // Fallback to offline lazy JSON chunk below
      }
      try {
        const mod = await import("../modules/vinatest/vinatest-seed-data.json");
        if (active) setSeedLibrary((mod.default || mod) as unknown as VinaTestDataLibrary);
      } catch {
        // Ignore dynamic import error
      }
    };
    void hydrateSeedLibrary();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    testFirestoreConnection();
    const unsubCfg = subscribeFeatureEntitlements((cfg) => setFeatureConfig(cfg));
    void fetchFeatureEntitlementConfigEdge().then((edgeCfg) => {
      if (edgeCfg) setFeatureConfig(edgeCfg);
    });
    void fetch("/api/cf/tenant-theme")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { tenant?: { tenantId?: string; brandName?: string; primaryColor?: string; logoUrl?: string | null; isCustomDomain?: boolean } } | null) => {
        if (!data?.tenant) return;
        const nextTheme = {
          tenantId: data.tenant.tenantId || "tks-national",
          brandName: data.tenant.brandName || "Toán Khai Sáng",
          primaryColor: data.tenant.primaryColor || "#1d4ed8",
          logoUrl: data.tenant.logoUrl || null,
          isCustomDomain: Boolean(data.tenant.isCustomDomain),
        };
        setTenantTheme(nextTheme);
        if (typeof document !== "undefined") {
          document.documentElement.style.setProperty("--tks-primary", nextTheme.primaryColor);
          if (nextTheme.isCustomDomain && nextTheme.brandName) {
            document.title = `${nextTheme.brandName} · Nền tảng Khảo thí & Học liệu`;
          }
        }
      })
      .catch(() => undefined);
    const onHashChange = () => {
      setExamStudioRouteActive(isExamStudioHashRoute(window.location.hash));
    };
    window.addEventListener("hashchange", onHashChange);
    return () => {
      unsubCfg();
      window.removeEventListener("hashchange", onHashChange);
    };
  }, []);

  useEffect(() => {
    if (
      firebaseUser &&
      userProfile &&
      !isAdmin &&
      userProfile.registrationCompleted !== true &&
      userProfile.accessStatus !== "approved"
    ) {
      setShowRegistrationModal(true);
    }
  }, [firebaseUser, userProfile, isAdmin]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setAuthError(null);
        try {
          const prof = await ensureUserProfile({
            uid: user.uid,
            displayName: user.displayName || "Thành viên Khai Sáng",
            email: user.email,
          });
          setUserProfile(prof);
        } catch (err) {
          console.error("Failed to ensure user profile:", err);
        }
      } else {
        setUserProfile(null);
        setHasAdminRecord(false);
        syncedThemeUidRef.current = null;
        setCanonicalQuestions([]);
        setTeacherClassrooms([]);
        setEnrolledClassRefs([]);
        setSubmissions([]);
        setVaultItems([]);
        setHelpTickets([]);
        setCommunityHelpers([]);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (
      firebaseUser &&
      userProfile?.themePreference &&
      syncedThemeUidRef.current !== firebaseUser.uid
    ) {
      syncedThemeUidRef.current = firebaseUser.uid;
      setTheme(userProfile.themePreference);
    }
  }, [firebaseUser, userProfile?.themePreference, setTheme]);

  useEffect(() => {
    void hydrateOfflineKnowledgeUseCase();
    const handleOnline = () => {
      void flushPendingOfflineDataUseCase();
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, []);

  useEffect(() => {
    if (!shareSlugParam) {
      setSharedResource(null);
      setSharedLoading(false);
      return;
    }
    let active = true;
    setSharedLoading(true);
    void loadSharedResourceUseCase(shareSlugParam)
      .then((res) => { if (active) setSharedResource(res); })
      .catch(() => { if (active) setSharedResource(null); })
      .finally(() => { if (active) setSharedLoading(false); });
    return () => { active = false; };
  }, [shareSlugParam]);

  useEffect(() => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    void flushPendingOfflineDataUseCase();
    const unsubProfile = onSnapshot(
      doc(db, "users", uid),
      (snap) => { if (snap.exists()) setUserProfile(snap.data() as UserProfileDoc); },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`),
    );
    const unsubAdmin = subscribeAdminRecord(uid, setHasAdminRecord);
    return () => {
      unsubProfile();
      unsubAdmin();
    };
  }, [firebaseUser]);

  useEffect(() => {
    if (!firebaseUser) return;
    const needsBank =
      activeTab === "studio" ||
      activeTab === "classrooms" ||
      activeTab === "arena" ||
      activeTab === "vault_help" ||
      (activePersona === "teacher" && activeTab === "overview");
    if (!needsBank) return;
    return subscribeCanonicalQuestions(firebaseUser.uid, setCanonicalQuestions);
  }, [firebaseUser, activeTab, activePersona]);

  useEffect(() => {
    if (!firebaseUser) return;
    const needsTeacher = activePersona === "teacher" || activeTab === "classrooms" || activeTab === "studio";
    if (!needsTeacher) return;
    return subscribeTeacherClassrooms(firebaseUser.uid, setTeacherClassrooms);
  }, [firebaseUser, activeTab, activePersona]);

  useEffect(() => {
    if (!firebaseUser) return;
    if (activePersona !== "student" && activeTab !== "classrooms") return;
    return subscribeEnrolledClasses(firebaseUser.uid, setEnrolledClassRefs);
  }, [firebaseUser, activeTab, activePersona]);

  useEffect(() => {
    if (!firebaseUser) return;
    if (activeTab !== "vault_help" && !(activePersona === "student" && activeTab === "overview")) return;
    return subscribePersonalVault(firebaseUser.uid, setVaultItems);
  }, [firebaseUser, activeTab, activePersona]);

  useEffect(() => {
    if (!firebaseUser) return;
    const needsHelp =
      activeTab === "vault_help" ||
      activeTab === "admin" ||
      ((activePersona === "volunteer" || activePersona === "teacher") && activeTab === "overview");
    if (!needsHelp) return;
    const unsubTickets = subscribeHelpTickets(setHelpTickets);
    const unsubHelpers = subscribeCommunityHelpers(setCommunityHelpers);
    return () => {
      unsubTickets();
      unsubHelpers();
    };
  }, [firebaseUser, activeTab, activePersona]);

  useEffect(() => {
    if (!firebaseUser) return;
    if (activeTab !== "classrooms" && !(activePersona === "teacher" && activeTab === "overview")) return;
    return subscribeSubmissionsForRole(firebaseUser.uid, activePersona, setSubmissions);
  }, [firebaseUser, activePersona, activeTab]);

  useEffect(() => {
    setUserDb(loadUserDatabase(activeUid));
  }, [activeUid]);

  return {
    reportIdParam, setReportIdParam,
    examCodeParam, setExamCodeParam,
    embedParams,
    shareSlugParam, setShareSlugParam,
    sharedResource, setSharedResource, sharedLoading,
    examStudioRouteActive, setExamStudioRouteActive,
    activeTab, setActiveTab,
    firebaseUser, authReady, authError, setAuthError,
    userProfile, activePersona, isAdmin, displayName, activeUid,
    guestPersona, setGuestPersona,
    canonicalQuestions, teacherClassrooms, enrolledClassRefs,
    submissions, vaultItems, helpTickets, communityHelpers,
    featureConfig, showRegistrationModal, setShowRegistrationModal, tenantTheme,
    seedLibrary, userDb, setUserDb,
  };
}
