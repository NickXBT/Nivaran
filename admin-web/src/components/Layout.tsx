import Lenis from "lenis";
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Landmark,
  LogOut,
  UserRound,
  Compass,
  CopyCheck,
  Database,
  Download,
  LayoutList,
  MapPin,
  PanelLeft,
  PhoneCall,
  Play,
  RefreshCw,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { LiveStreamStatus } from "../lib/api";

export type AdminTab =
  | "overview"
  | "assistant"
  | "outreach"
  | "queue"
  | "teams"
  | "duplicates"
  | "sla"
  | "map"
  | "history"
  | "audit"
  | "guide";

interface LayoutProps {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  officerName: string;
  stats: {
    total: number;
    needsDecision: number;
    sensitive: number;
    slaAtRisk: number;
    disputed: number;
    clusters: number;
    teams: number;
  };
  refreshing: boolean;
  runningDemo: boolean;
  liveStatus?: LiveStreamStatus;
  onRefresh: () => void;
  onRunDemo: () => void;
  onExportCsv: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

interface NavGroup {
  heading: string;
  items: Array<{
    id: AdminTab;
    label: string;
    icon: typeof LayoutList;
    badge?: number;
    badgeTone?: string;
  }>;
}

export function Layout({
  activeTab,
  onSelectTab,
  officerName,
  stats,
  refreshing,
  runningDemo,
  liveStatus = "connecting",
  onRefresh,
  onRunDemo,
  onExportCsv,
  onSignOut,
  children,
}: LayoutProps) {
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const sidebarWrapRef = useRef<HTMLElement | null>(null);
  const sidebarContentRef = useRef<HTMLDivElement | null>(null);
  const mainWrapRef = useRef<HTMLDivElement | null>(null);
  const mainContentRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const isDesktop = window.matchMedia("(min-width: 768px)").matches;
    const instances: Lenis[] = [];

    if (isDesktop && sidebarWrapRef.current && sidebarContentRef.current && mainWrapRef.current && mainContentRef.current) {
      const sideLenis = new Lenis({
        wrapper: sidebarWrapRef.current,
        content: sidebarContentRef.current,
        eventsTarget: sidebarWrapRef.current,
        duration: 1.0,
        smoothWheel: true,
        overscroll: false,
      });
      const mainLenis = new Lenis({
        wrapper: mainWrapRef.current,
        content: mainContentRef.current,
        eventsTarget: mainWrapRef.current,
        allowNestedScroll: "smooth",
        duration: 1.05,
        smoothWheel: true,
        overscroll: false,
      });
      instances.push(sideLenis, mainLenis);
    } else {
      instances.push(
        new Lenis({
          allowNestedScroll: "smooth",
          duration: 1.05,
          smoothWheel: true,
        })
      );
    }

    let rafId = 0;
    const raf = (time: number) => {
      for (const inst of instances) {
        inst.raf(time);
      }
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafId);
      for (const inst of instances) {
        inst.destroy();
      }
    };
  }, []);

  // Scroll main view smoothly back to top when switching sections
  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    mainWrapRef.current?.scrollTo({ top: 0, behavior: reducedMotion ? "instant" : "smooth" });
    if (reducedMotion || activeTab === "overview") return;

    const entrance = mainContentRef.current?.animate(
      [{ opacity: 0, translate: "0 6px" }, { opacity: 1, translate: "0 0" }],
      { duration: 240, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }
    );
    return () => entrance?.cancel();
  }, [activeTab]);

  const groups: NavGroup[] = [
    {
      heading: "Workspace",
      items: [
        {
          id: "overview",
          label: "Dashboard",
          icon: Compass,
          badge: stats.needsDecision || undefined,
          badgeTone: "bg-amber-100 text-amber-900 border border-amber-300",
        },
        {
          id: "queue",
          label: "Active Complaints",
          icon: LayoutList,
          badge: stats.total,
          badgeTone: "bg-blue-100 text-blue-900 border border-blue-200",
        },
      ],
    },
    {
      heading: "Complaint Operations",
      items: [
        {
          id: "duplicates",
          label: "Duplicate Incidents",
          icon: CopyCheck,
          badge: stats.clusters || undefined,
          badgeTone: "bg-sky-100 text-sky-900 border border-sky-200",
        },
        {
          id: "sla",
          label: "Delay & SLA Watchdog",
          icon: AlertTriangle,
          badge: stats.slaAtRisk || undefined,
          badgeTone: "bg-rose-100 text-rose-900 border border-rose-200",
        },
        {
          id: "assistant",
          label: "Command Assistant",
          icon: Bot,
        },
        {
          id: "outreach",
          label: "WhatsApp & Calling Agent",
          icon: PhoneCall,
        },
      ],
    },
    {
      heading: "Field Teams & Geography",
      items: [
        {
          id: "teams",
          label: "Officers & Teams",
          icon: Users,
          badge: stats.teams || undefined,
          badgeTone: "bg-blue-100 text-blue-900 border border-blue-200",
        },
        {
          id: "map",
          label: "Nanded Area Map",
          icon: MapPin,
        },
      ],
    },
    {
      heading: "Records, Proof & Handbook",
      items: [
        {
          id: "history",
          label: "Past Cases & Policies",
          icon: Database,
        },
        {
          id: "audit",
          label: "Decision Action Log",
          icon: ShieldCheck,
        },
        {
          id: "guide",
          label: "How This Centre Works",
          icon: BookOpen,
        },
      ],
    },
  ];

  const activeLabel = groups.flatMap((group) => group.items).find(({ id }) => id === activeTab)?.label;
  const pageTitle = activeTab === "overview" ? "Officer Dashboard" : activeLabel;

  return (
    <div className="min-h-screen md:h-screen md:overflow-hidden command-shell flex flex-col md:flex-row">
      <aside
        id="officer-sidebar"
        ref={sidebarWrapRef}
        hidden={!sidebarVisible}
        className="command-sidebar w-full md:w-[18.5rem] xl:w-[20rem] md:h-full md:overflow-y-auto sidebar-scroll shrink-0"
      >
        <div ref={sidebarContentRef} className="min-h-full flex flex-col">
          <div className="command-brand px-5 py-6">
            <div className="flex items-center gap-2.5">
              <div className="command-mark size-11 flex items-center justify-center shrink-0">
                <Landmark className="size-5" aria-hidden="true" />
              </div>
              <div>
                <div className="command-brand-title font-bold tracking-tight">
                  Nivaran Command
                </div>
                <div className="command-brand-caption text-xs text-blue-700 font-bold">
                  Nanded District Operations
                </div>
              </div>
            </div>
          </div>

          <nav aria-label="Officer navigation" className="flex md:flex-col gap-2 px-4 py-4 overflow-x-auto md:overflow-visible">
            {groups.map((grp) => (
              <div key={grp.heading} className="flex md:flex-col gap-1 shrink-0">
                {grp.items.map(({ id, label, icon: Icon, badge, badgeTone }) => {
                  const active = activeTab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectTab(id)}
                      aria-current={active ? "page" : undefined}
                      className="command-nav-item flex items-center justify-between gap-2 px-3 py-2 text-left whitespace-nowrap"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className="command-nav-icon w-4 h-4 shrink-0" aria-hidden="true"
                        />
                        <span className="min-w-0">
                          <span className="command-nav-label block font-semibold">{label}</span>
                        </span>
                      </span>
                      {typeof badge === "number" && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
                            active ? "bg-[#11243d] text-white" : badgeTone || "bg-blue-100 text-blue-900"
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          {/* Bottom Sidebar Quick Tools & Officer Session */}
          <div className="command-session mt-auto hidden md:block p-4 space-y-3 text-xs">
            <button
              type="button"
              onClick={onExportCsv}
              className="w-full px-3 py-2 rounded-xl bg-white border border-blue-300 hover:bg-blue-50 text-blue-900 flex items-center justify-center gap-2 font-semibold shadow-2xs"
            >
              <Download className="w-4 h-4 text-blue-700" />
              <span>Export Daily Case Brief (.csv)</span>
            </button>

            <div className="command-profile">
              <span className="command-profile-avatar">
                <UserRound className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="font-bold text-sm">{officerName}</div>
                <div className="text-xs text-slate-600">Duty Supervisor</div>
              </div>
              <button type="button" className="command-sign-out col-span-2" onClick={onSignOut}>
                <LogOut className="size-4" aria-hidden="true" />
                Log out
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0 md:h-full md:overflow-hidden">
        <header className="command-toolbar px-4 sm:px-7 py-3 shrink-0">
          <div className="command-toolbar-row flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                className="command-sidebar-toggle"
                onClick={() => setSidebarVisible((visible) => !visible)}
                aria-controls="officer-sidebar"
                aria-expanded={sidebarVisible}
              >
                <PanelLeft className="size-4" aria-hidden="true" />
                <span>Sidebar</span>
              </button>
              <span className="command-page-title">{pageTitle}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                title="Real-time Server-Sent Events stream from backend"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                  liveStatus === "live"
                    ? "bg-emerald-50 border-emerald-300 text-emerald-900"
                    : "bg-amber-50 border-amber-300 text-amber-900"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    liveStatus === "live" ? "bg-emerald-500 motion-safe:animate-pulse" : "bg-amber-500"
                  }`}
                />
                <span>
                  {liveStatus === "live"
                    ? "Live Sync"
                    : liveStatus === "reconnecting"
                      ? "Reconnecting..."
                      : "Connecting..."}
                </span>
              </div>
              <button
                type="button"
                onClick={onExportCsv}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-blue-300 bg-white text-blue-900 ${sidebarVisible ? "md:hidden" : ""}`}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                className={`command-sign-out ${sidebarVisible ? "md:hidden" : ""}`}
                onClick={onSignOut}
              >
                <LogOut className="size-4" aria-hidden="true" />
                Log out
              </button>
              <button
                type="button"
                onClick={onRunDemo}
                disabled={runningDemo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 shadow-2xs"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{runningDemo ? "Running 3 Scenarios..." : "Run 3 Demo Scenarios"}</span>
              </button>
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold border border-blue-300 bg-white text-blue-900 hover:bg-blue-50 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>
          <div className="command-toolbar-stats">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <div className="command-counter command-counter--active">
                Total Active: <span className="font-bold">{stats.total}</span>
              </div>
              <div className="command-counter command-counter--decision">
                Needs Decision: <span className="font-bold">{stats.needsDecision}</span>
              </div>
              <div className="command-counter command-counter--protected">
                Protected Sensitive: <span className="font-bold">{stats.sensitive}</span>
              </div>
              <div className="command-counter command-counter--disputed">
                Citizen Disputed: <span className="font-bold">{stats.disputed}</span>
              </div>
            </div>
          </div>
        </header>

        {/* Dedicated Lenis Smooth-Scroll Viewport for Main Content */}
        <div ref={mainWrapRef} className="flex-1 md:overflow-y-auto min-w-0">
          <main ref={mainContentRef} className="command-content p-4 sm:p-7 lg:p-9">
            {children}
          </main>
        </div>
      </div>

      <div key={activeTab} className="command-route-transition" aria-hidden="true">
        <div className="command-route-card">
          <span className="command-route-mark"><Landmark className="size-7" /></span>
          <strong>Nivaran Command</strong>
          <span className="command-route-caption">{pageTitle}</span>
          <span className="command-route-progress" />
        </div>
      </div>
    </div>
  );
}
