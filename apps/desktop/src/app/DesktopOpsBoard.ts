// @effect-diagnostics nodeBuiltinImport:off - A detached helper process started once at launch; plain Node is enough.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeNet from "node:net";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

// The ops board (GitLab MRs/issues, Feishu, T3 threads) is a small local Python service
// under resources/ops-board. The web app shows it at /board in an iframe.
const OPS_BOARD_PORT = 7788;

const isListening = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const socket = NodeNet.connect({ host: "127.0.0.1", port });
    const done = (value: boolean) => {
      socket.destroy();
      resolve(value);
    };
    socket.setTimeout(500, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });

const resolveServerScript = (dirname: string, resourcesPath: string): string | undefined =>
  [
    NodePath.join(dirname, "../resources/ops-board/server.py"),
    NodePath.join(resourcesPath, "ops-board/server.py"),
  ].find((candidate) => NodeFS.existsSync(candidate));

let child: NodeChildProcess.ChildProcess | undefined;

export async function startOpsBoard(input: {
  readonly dirname: string;
  readonly resourcesPath: string;
}): Promise<void> {
  if (child || (await isListening(OPS_BOARD_PORT))) return;
  const script = resolveServerScript(input.dirname, input.resourcesPath);
  if (!script) return;
  const dataDir = NodePath.join(NodeOS.homedir(), ".ops-board");
  NodeFS.mkdirSync(dataDir, { recursive: true });
  const log = NodeFS.openSync(NodePath.join(dataDir, "server.log"), "a");
  const python = ["/usr/bin/python3", "/opt/homebrew/bin/python3"].find((p) =>
    NodeFS.existsSync(p),
  );
  if (!python) return;
  child = NodeChildProcess.spawn(python, ["-u", script], {
    stdio: ["ignore", log, log],
    env: { ...process.env, OPS_BOARD_HOME: dataDir },
  });
  child.once("exit", () => {
    child = undefined;
  });
  process.once("exit", () => child?.kill("SIGTERM"));
}
