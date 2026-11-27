import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { SidebarInset } from "~/components/ui/sidebar";
import { isElectron } from "~/env";

// The desktop app starts the ops board service (apps/desktop/resources/ops-board) on this port.
const OPS_BOARD_URL = "http://127.0.0.1:7788/";

export function OpsBoardPage() {
  const [attempt, setAttempt] = useState(0);
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="flex min-h-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="relative bg-background">
          {/* oxlint-disable-next-line t3code/no-untranslated-copy -- personal fork page */}
          <WorkspaceBreadcrumb ariaLabel="看板">
            <WorkspaceBreadcrumbItem current>
              {/* oxlint-disable-next-line t3code/no-untranslated-copy -- personal fork page */}
              <h1 className="truncate">{"看板"}</h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
        </WorkspacePageHeader>
        <BoardFrame key={attempt} onRetry={() => setAttempt((n) => n + 1)} />
      </div>
    </SidebarInset>
  );
}

function BoardFrame({ onRetry }: { readonly onRetry: () => void }) {
  const [status, setStatus] = useState<"checking" | "up" | "down">("checking");
  const navigate = useNavigate();

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens for the board iframe asking to open one of its sessions
  useEffect(() => {
    const boardOrigin = new URL(OPS_BOARD_URL).origin;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== boardOrigin) return;
      const request = event.data as {
        readonly type?: unknown;
        readonly environmentId?: unknown;
        readonly threadId?: unknown;
      } | null;
      if (
        request?.type !== "ops-board:open-thread" ||
        typeof request.environmentId !== "string" ||
        typeof request.threadId !== "string"
      )
        return;
      (event.source as Window | null)?.postMessage(
        { type: "ops-board:open-thread:ack" },
        { targetOrigin: boardOrigin },
      );
      void navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: request.environmentId, threadId: request.threadId },
      });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [navigate]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls the local board service (a separate process) until it answers
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const probe = (triesLeft: number) => {
      fetch(`${OPS_BOARD_URL}api/health`, { cache: "no-store" })
        .then((response) => {
          if (!cancelled) setStatus(response.ok ? "up" : "down");
        })
        .catch(() => {
          if (cancelled) return;
          // The service may still be starting right after the app opens.
          if (triesLeft > 0) timer = setTimeout(() => probe(triesLeft - 1), 1000);
          else setStatus("down");
        });
    };
    probe(8);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  if (status === "up") {
    return (
      <iframe
        src={OPS_BOARD_URL}
        // oxlint-disable-next-line t3code/no-untranslated-copy -- personal fork page
        title="看板"
        // oxlint-disable-next-line react/iframe-missing-sandbox -- cross-origin local service; same-origin keeps its own origin for its API and storage
        sandbox="allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox"
        className="min-h-0 w-full flex-1 border-0"
      />
    );
  }
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
      {status === "checking" ? (
        // oxlint-disable-next-line t3code/no-untranslated-copy -- personal fork page
        <p>{"正在连接看板服务…"}</p>
      ) : (
        <>
          <p>
            {
              // oxlint-disable-next-line t3code/no-untranslated-copy -- personal fork page
              "看板服务没有运行（127.0.0.1:7788）。桌面端启动时会自动拉起它，需要 /usr/bin/python3：没有的话在终端运行 xcode-select --install 装命令行工具，再重开天机阁。日志在 ~/.ops-board/server.log。"
            }
          </p>
          <button
            type="button"
            className="rounded-md border border-border px-3 py-1 text-foreground hover:bg-accent"
            onClick={onRetry}
          >
            {/* oxlint-disable-next-line t3code/no-untranslated-copy -- personal fork page */}
            {"重试"}
          </button>
        </>
      )}
    </div>
  );
}
