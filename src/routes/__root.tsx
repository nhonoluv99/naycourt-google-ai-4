import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  useNavigate,
} from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { reportLovableError } from "../lib/lovable-error-reporting";
import {
  getActiveRefereeSession,
  getLiveTournamentIdFromUrl,
  TournamentProvider,
  useTournament,
} from "../lib/tournament-store";
import { MyTournamentsModal } from "../components/MyTournamentsModal";
import { HostAdminMonitorModal } from "../components/HostAdminMonitorModal";
import { UnsavedConfirmDialog } from "../components/UnsavedConfirmDialog";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4">
      <div className="max-w-md text-center">
        <h1 className="font-head text-7xl font-bold uppercase tracking-tighter text-ink">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-ink">Không tìm thấy trang</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Trang bạn tìm không tồn tại hoặc đã được chuyển đi.
        </p>
        <div className="mt-6">
          <Link to="/" className="btn-accent">
            Về trang tạo giải
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-4">
      <div className="max-w-md text-center">
        <h1 className="font-head text-xl font-bold uppercase tracking-tight text-ink">
          Trang không tải được
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">Bạn có thể thử lại hoặc quay về đầu.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="btn-accent"
          >
            Thử lại
          </button>
          <a href="/" className="btn-ghost">
            Về trang chủ
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

const NAV = [
  { to: "/", label: "Tạo giải" },
  { to: "/noi-dung", label: "Nội dung" },
  { to: "/van-dong-vien", label: "Danh sách VĐV" },
  { to: "/quan-ly-giai", label: "Quản lý giải" },
  { to: "/livestream", label: "Livestream" },
] as const;

function Header({
  isWide,
  isCenteredWide,
}: {
  isWide: boolean;
  isCenteredWide?: boolean;
}) {
  const {
    state,
    user,
    authLoading,
    isSyncing,
    loginWithGoogle,
    logout,
    syncNow,
    createNewTournament,
    saveCurrentToArchive,
    discardChanges,
    exitSharedToOwnWorkspace,
    hasUnsavedChanges,
    isDirty,
    isReadOnly,
    currentRole,
  } = useTournament();
  const isLiveUrl = Boolean(getLiveTournamentIdFromUrl());
  const isReferee = currentRole === "referee";
  const isRefereeSessionLock = isReferee && Boolean(getActiveRefereeSession());
  const isRestrictedHeader = isReadOnly || isReferee;
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const [myTournamentsOpen, setMyTournamentsOpen] = useState(false);
  const [hostAdminOpen, setHostAdminOpen] = useState(false);
  const [unsavedDialogOpen, setUnsavedDialogOpen] = useState(false);
  const [isSavingTournament, setIsSavingTournament] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const isServerHost = Boolean(user && user.email === "nhonoluv99@gmail.com");

  // Bảo vệ cảnh báo khi tắt trang/reload nếu có thay đổi chưa lưu
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges()) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    }
    if (profileOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [profileOpen]);

  const handleLogin = async () => {
    try {
      await loginWithGoogle();
      toast.success("Đăng nhập thành công! Giải đấu đã được đồng bộ đám mây.");
    } catch {
      toast.error("Không thể đăng nhập tài khoản Google. Vui lòng thử lại.");
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      setProfileOpen(false);
      toast.info("Đã đăng xuất tài khoản.");
    } catch {
      toast.error("Lỗi khi đăng xuất.");
    }
  };

  const executeCreateNew = async () => {
    try {
      await createNewTournament();
      void navigate({ to: "/" });
      toast.success("Đã tạo giải mới và tự động lưu vào Giải đấu của tôi!");
    } catch {
      toast.error("Lỗi khi tạo giải mới.");
    }
  };

  const handleCreateTournamentClick = () => {
    setProfileOpen(false);
    if (hasUnsavedChanges()) {
      setUnsavedDialogOpen(true);
    } else {
      void executeCreateNew();
    }
  };

  const handleSaveAndCreate = async () => {
    setUnsavedDialogOpen(false);
    try {
      await saveCurrentToArchive();
      toast.success("Đã lưu giải hiện tại!");
    } catch {
      console.error("Lỗi lưu giải trước khi tạo mới");
    }
    await executeCreateNew();
  };

  const handleDiscardAndCreate = async () => {
    setUnsavedDialogOpen(false);
    discardChanges();
    await executeCreateNew();
  };

  const handleSaveCurrentTournament = async () => {
    if (!isDirty || isSavingTournament) return;
    setIsSavingTournament(true);
    try {
      const savedId = await saveCurrentToArchive();
      const tourName = state.name?.trim() || "hiện tại";
      if (savedId) {
        toast.success(`Đã lưu giải "${tourName}" thành công!`);
      } else {
        toast.success("Đã lưu giải đấu thành công!");
      }
    } catch (err) {
      console.error("Lỗi khi lưu giải đấu:", err);
      toast.error("Không thể lưu giải đấu. Vui lòng thử lại!");
    } finally {
      setIsSavingTournament(false);
    }
  };

  const logoContent = (
    <>
      <div className="grid size-9 place-items-center rounded-lg bg-accent shrink-0">
        <span className="font-head text-lg font-bold leading-none text-accent-foreground pl-[3px] h-[17px] flex items-center justify-center">
          P
        </span>
      </div>
      <div className="leading-none">
        <p className="font-['Verdana',sans-serif] italic no-underline text-left leading-[28px] text-[18px] h-[25px] pt-0 pb-0 pl-0 pr-0 mt-0 mr-0 ml-0 w-[156.594px] text-[#0a3320] font-bold uppercase tracking-tight">
          Nảy Court
        </p>
        <p className="h-[13px] pt-[1px] text-[10px] font-medium uppercase tracking-[0.18em] text-line/60">
          Quản lý giải pickleball
        </p>
      </div>
    </>
  );

  const infoParts: string[] = [];
  if (state.date?.trim()) infoParts.push(`📅 ${state.date.trim()}`);
  if (state.venueName?.trim()) infoParts.push(`🏟️ ${state.venueName.trim()}`);
  if (state.venue?.trim()) infoParts.push(`📍 ${state.venue.trim()}`);
  infoParts.push(`${(state.courts || []).length} sân`);
  infoParts.push(`${(state.events || []).length} nội dung`);

  return (
    <div className="relative z-40 border-b-4 border-line">
      <div
        className={`mx-auto flex w-full ${
          isCenteredWide ? "max-w-[1440px]" : isWide ? "sticky left-0 max-w-[100vw]" : "max-w-5xl"
        } flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8`}
      >
        {isLiveUrl ? (
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              window.location.assign(`${window.location.origin}/`);
            }}
            className="flex items-center gap-3 shrink-0 cursor-pointer hover:opacity-85 transition"
            title="Về trang chủ mặc định"
          >
            {logoContent}
          </a>
        ) : isRefereeSessionLock || isReadOnly ? (
          <Link
            to="/quan-ly-giai"
            className="flex items-center gap-3 shrink-0 cursor-pointer hover:opacity-85 transition"
          >
            {logoContent}
          </Link>
        ) : (
          <Link
            to="/"
            onClick={() => {
              if (isReferee) {
                void exitSharedToOwnWorkspace();
              }
            }}
            className="flex items-center gap-3 shrink-0 cursor-pointer hover:opacity-85 transition"
            title="Về trang chủ Nảy Court"
          >
            {logoContent}
          </Link>
        )}

        {isRestrictedHeader ? (
          <div className="order-3 w-full md:order-2 md:w-auto md:flex-1 min-w-0 flex flex-col items-center justify-center text-center px-2">
            <h2
              className="font-head text-base sm:text-xl font-black uppercase tracking-tight text-[#0a3320] truncate max-w-full"
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
            >
              {state.name?.trim() || "Giải đấu Pickleball"}
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[11px] sm:text-xs font-semibold text-line/75">
              {infoParts.map((part, idx) => (
                <span key={idx} className="inline-flex items-center gap-1 whitespace-nowrap">
                  {idx > 0 && <span className="text-line/30 mr-2 hidden sm:inline">•</span>}
                  {part}
                </span>
              ))}
              {isReferee && !isReadOnly && (
                <span className="inline-flex items-center gap-2 ml-1">
                  <Link
                    to="/quan-ly-giai"
                    className="underline decoration-line/30 hover:text-ink whitespace-nowrap"
                  >
                    Quản lý giải
                  </Link>
                  <span className="text-line/30">·</span>
                  <Link
                    to="/livestream"
                    className="font-bold text-accent underline decoration-accent/40 hover:opacity-80 whitespace-nowrap"
                  >
                    Livestream
                  </Link>
                </span>
              )}
            </div>
          </div>
        ) : (
          <nav className="flex items-center gap-1 text-sm font-medium">
            {NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                className="rounded-lg px-3 py-2 text-line/70 hover:text-line"
                activeOptions={{ exact: n.to === "/" }}
                activeProps={{ className: "rounded-lg px-3 py-2 bg-line text-paper" }}
              >
                {n.label}
              </Link>
            ))}
          </nav>
        )}

        {isReadOnly && isLiveUrl ? (
          <div className="hidden md:block md:w-[205px] shrink-0" aria-hidden="true" />
        ) : (
          <div className="order-2 md:order-3 flex items-center gap-3 shrink-0">
            {/* Nút Logo Gmail bên phải gọn gàng chuẩn Ảnh 1 */}
            {authLoading ? (
              <div className="size-8 animate-pulse rounded-full bg-line/10" />
            ) : user ? (
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((prev) => !prev)}
                  className="grid size-8 place-items-center rounded-full border border-line/25 bg-card hover:border-line/50 transition cursor-pointer shadow-2xs"
                  title={`Đã đăng nhập: ${user.email} (Đang tự động đồng bộ)`}
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt=""
                      className="size-7 rounded-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="grid size-7 place-items-center rounded-full bg-[#0a3320] text-xs font-bold text-white">
                      {(user.displayName || user.email || "G")[0]?.toUpperCase()}
                    </div>
                  )}
                </button>

                {profileOpen && (
                  <div className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 w-52 max-w-[calc(100vw-24px)] rounded-2xl border border-line/15 bg-card p-2 shadow-xl z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                    <div className="flex flex-col gap-1">
                      {(!isReadOnly && !isLiveUrl && !isRefereeSessionLock) && (
                        <button
                          type="button"
                          onClick={handleCreateTournamentClick}
                          className="w-full rounded-xl px-3 py-2 text-xs font-bold text-ink hover:bg-secondary transition cursor-pointer text-left"
                          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                        >
                          Tạo giải
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          setMyTournamentsOpen(true);
                        }}
                        className="w-full rounded-xl px-3 py-2 text-xs font-bold text-ink hover:bg-secondary transition cursor-pointer text-left border-t border-line/10"
                        style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                      >
                        Giải đấu của tôi
                      </button>

                      {isServerHost && (
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            setHostAdminOpen(true);
                          }}
                          className="w-full rounded-xl px-3 py-2 text-xs font-bold text-[#0a3320] hover:bg-[#0a3320]/10 transition cursor-pointer text-left border-t border-line/10"
                          style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                        >
                          Quản trị máy chủ
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full rounded-xl px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-500/10 transition cursor-pointer text-left border-t border-line/10"
                        style={{ fontFamily: "'Space Grotesk', sans-serif" }}
                      >
                        Đăng xuất
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : isReferee && getActiveRefereeSession() ? (
              <span
                className="rounded-lg border border-[#0a3320]/25 bg-[#0a3320]/10 px-2.5 py-1 text-[11px] font-bold text-[#0a3320]"
                style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              >
                ⚖️ Trọng tài
              </span>
            ) : (
              <button
                type="button"
                onClick={handleLogin}
                className="grid size-8 place-items-center rounded-full border border-line/25 bg-card hover:border-line/50 hover:bg-secondary transition cursor-pointer shadow-2xs group"
                title="Đăng nhập Gmail để tự động đồng bộ giải đấu giữa các thiết bị"
              >
                <svg className="size-5 transition-transform group-hover:scale-110" viewBox="0 0 48 48">
                  <path fill="#4caf50" d="M45,16.2l-5,2.75l-5,4.75L35,40h7c1.657,0,3-1.343,3-3V16.2z"/>
                  <path fill="#1e88e5" d="M3,16.2l3.614,1.71L13,23.7V40H6c-1.657,0-3-1.343-3-3V16.2z"/>
                  <polygon fill="#e53935" points="35,11.2 24,19.45 13,11.2 12,17 13,23.7 24,31.95 35,23.7 36,17"/>
                  <path fill="#c62828" d="M3,12.298V16.2l10,7.5V11.2L8.685,7.964C7.039,6.729,4.685,7.915,4.685,9.974L3,12.298z"/>
                  <path fill="#fbc02d" d="M45,12.298V16.2l-10,7.5V11.2l4.315-3.236c1.646-1.235,4-0.049,4,2.01L45,12.298z"/>
                </svg>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Modal Giải đấu của tôi */}
      <MyTournamentsModal
        isOpen={myTournamentsOpen}
        onClose={() => setMyTournamentsOpen(false)}
      />

      {/* Modal Quản trị máy chủ dành cho host */}
      <HostAdminMonitorModal
        isOpen={hostAdminOpen}
        onClose={() => setHostAdminOpen(false)}
      />

      {/* Pop-up cảnh báo lưu khi bấm Tạo giải */}
      <UnsavedConfirmDialog
        isOpen={unsavedDialogOpen}
        title="Lưu giải đấu trước khi tạo mới?"
        message="Giải đấu hiện tại có các chỉnh sửa chưa được lưu. Bạn có muốn lưu lại trước khi tạo giải mới không?"
        saveButtonText="Lưu & Tạo mới"
        discardButtonText="Không lưu"
        onSaveAndProceed={handleSaveAndCreate}
        onDiscardAndProceed={handleDiscardAndCreate}
        onCancel={() => setUnsavedDialogOpen(false)}
      />
    </div>
  );
}

function RootContent() {
  const routerLocation = useRouterState({ select: (s) => s.location });
  const pathname = routerLocation.pathname;
  const navigate = useNavigate();
  const { isReadOnly, currentRole, exitSharedToOwnWorkspace } = useTournament();

  const isOverlayLivestream = (() => {
    const normalizedPath = pathname.replace(/\/+$/, "");
    if (normalizedPath !== "/livestream") return false;
    if (typeof window === "undefined") return false;
    const fromRouter = new URLSearchParams(routerLocation.searchStr || "").get("overlay") === "1";
    const fromSearch = new URLSearchParams(window.location.search).get("overlay") === "1";
    const hash = window.location.hash || "";
    const qIdx = hash.indexOf("?");
    const fromHash =
      qIdx !== -1 && new URLSearchParams(hash.slice(qIdx)).get("overlay") === "1";
    return fromRouter || fromSearch || fromHash;
  })();

  useEffect(() => {
    if (isOverlayLivestream) return;
    const liveId = getLiveTournamentIdFromUrl();
    const isRefLinkSession = Boolean(getActiveRefereeSession());
    if ((isReadOnly || liveId) && pathname !== "/quan-ly-giai") {
      void navigate({ to: "/quan-ly-giai", replace: true });
    } else if (
      currentRole === "referee" &&
      isRefLinkSession &&
      pathname !== "/quan-ly-giai" &&
      pathname !== "/livestream" &&
      !pathname.startsWith("/cham-diem/")
    ) {
      void navigate({ to: "/quan-ly-giai", replace: true });
    } else if (
      currentRole === "referee" &&
      !isRefLinkSession &&
      !liveId &&
      pathname !== "/quan-ly-giai" &&
      pathname !== "/livestream" &&
      !pathname.startsWith("/cham-diem/")
    ) {
      void exitSharedToOwnWorkspace();
    }
  }, [isOverlayLivestream, isReadOnly, currentRole, pathname, navigate, exitSharedToOwnWorkspace]);

  if (isOverlayLivestream) {
    return <Outlet />;
  }

  const isTableWide = pathname.startsWith("/van-dong-vien") || pathname.startsWith("/quan-ly-giai");
  const isCenteredWide = pathname.startsWith("/livestream");
  const isWide = isTableWide || isCenteredWide;
  const containerClass = isCenteredWide
    ? "mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8 lg:py-10"
    : isTableWide
      ? "mx-auto w-full px-4 py-8 sm:px-6 lg:px-8 lg:py-10"
      : "mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10";

  return (
    <div className={`min-h-screen ${isTableWide ? "min-w-fit w-full" : ""} bg-paper font-body text-ink`}>
      <Header isWide={isWide} isCenteredWide={isCenteredWide} />
      <div className="courtlines">
        <div className={containerClass}>
          {/* Required: nested routes render here. */}
          <Outlet />
        </div>
        <div
          className={`mx-auto flex w-full items-center gap-2 px-4 pb-8 text-xs font-medium text-line/50 sm:px-6 lg:px-8 ${
            isCenteredWide ? "max-w-[1440px]" : isWide ? "max-w-none" : "max-w-5xl"
          }`}
        >
          <span className="size-2 shrink-0 rounded-full bg-accent" />
          <span>
            Nảy Court . Hệ thống quản lý điều hành giải chuyên nghiệp, hiện đại, đầy khả ái và
            ngây ngất lòng người...
          </span>
        </div>
      </div>
    </div>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <TournamentProvider>
        <RootContent />
      </TournamentProvider>
    </QueryClientProvider>
  );
}
