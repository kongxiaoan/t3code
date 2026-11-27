# 天机阁安装与看板配置（给 Agent 看）

你在帮一位同事装好「天机阁 (Beta)」并把里面的工作看板配置能用。照下面的顺序做，每一步做完按「怎么确认」检查，不要跳过。遇到要对方本人操作的（登录、输入密码、授权弹窗），停下来告诉对方点什么，等对方做完再继续。

## 这是什么

- 天机阁是 T3 Code 的内部定制版，桌面 app，管理编码 Agent 会话。
- 「看板」是 app 里的一个页面（左侧栏「看板」，地址 `/board`），背后是 app 启动时拉起的本地 Python 服务，监听 `127.0.0.1:7788`。
- 看板汇总：GitLab 的 MR / issue / 待办、GitHub 的 PR / issue / 讨论（Discussions）、飞书消息、T3 会话。卡片上的按钮会在对应项目目录里开 T3 会话去处理。
- 看板的个人配置和状态都在 `~/.ops-board/`：
  - `config.json`：配置（下面有全部字段）
  - `config.json.bak`：上一次保存前的配置
  - `server.log`：看板服务日志
  - `launches.json`、`dismissed.json`：看板开过的会话（包括标过「解决了 / 不做了」的收尾结果）、点过「知道了」的飞书卡片和 GitHub 讨论
  - `release.json`：最近一次统一发布的进度和结果
  - `migration_requests.json`：每个项目最近一次把迁移说明发给谁、对应哪个提交
  - `issue_status.json`：在看板上手动给 issue 标的状态（进行中 / 阻塞 / 待处理），只在本机，不改 GitLab / GitHub

## 1. 安装 app

1. 只支持 Apple 芯片的 Mac（`uname -m` 输出 `arm64`）。Intel Mac 装不了，直接告诉对方。
2. **如果装了官方 T3 Code，要先卸载**：两者共用应用 ID `com.t3tools.t3code` 和数据目录 `~/.t3`，同时存在会互相抢占，表现为打不开或提示 home 不可用。
   - 先退出官方 T3 Code，再把 `/Applications/T3 Code*.app` 移到废纸篓。
   - 不要删 `~/.t3`，里面是对方的会话数据，天机阁会接着用。
   - 如果 `~/Library/LaunchAgents/` 里有 T3 Code 的后台服务（文件名包含 `t3`），先问过对方，再用 `launchctl bootout gui/$(id -u) <plist 路径>` 停掉，并把 plist 移走。
3. 让对方把 dmg 里的「天机阁 (Beta)」拖到「应用程序」。
4. 这个 app 没有用开发者证书签名，第一次打开会被系统拦下。用下面任意一种方式放行：
   ```sh
   xattr -dr com.apple.quarantine "/Applications/天机阁 (Beta).app"
   ```
   或者让对方在 Finder 里右键 app，选「打开」。
5. 打开 app。第一次启动会自动安装 `t3` 命令到 `~/.local/bin/t3`。

**怎么确认**：

- `ls ~/.local/bin/t3` 存在。
- `curl -s 127.0.0.1:7788/api/health` 返回 `{"ok": true, "app": "ops-board"}`。

## 2. 看板的依赖

看板只依赖下面这些命令行工具，不需要别的。设置面板里的「环境检查」也会逐项检查，缺的项后面有按钮，点了会在终端执行对应命令。

| 工具                       | 用途                           | 安装                                                                 | 登录 / 初始化                                      |
| -------------------------- | ------------------------------ | -------------------------------------------------------------------- | -------------------------------------------------- |
| `/usr/bin/python3`（3.9+） | 运行看板服务，没有它看板起不来 | `xcode-select --install`                                             | —                                                  |
| `git`                      | 克隆项目                       | 同上                                                                 | —                                                  |
| Homebrew                   | 装下面的工具                   | 见 https://brew.sh                                                   | —                                                  |
| `glab`                     | GitLab 数据                    | `brew install glab`                                                  | `glab auth login --hostname gitlab.fluxvitae.com`  |
| `gh`                       | GitHub 数据                    | `brew install gh`                                                    | `gh auth login --hostname github.com --web`        |
| `lark-cli`                 | 飞书消息（可选）               | `npm install -g @larksuite/cli`（没有 npm 就先 `brew install node`） | `lark-cli config init`，然后 `lark-cli auth login` |

注意：

- 只用到 GitHub 项目就不必装 glab，反过来也一样；不看飞书就不必装 lark-cli。
- 所有登录都要对方本人在终端或浏览器里完成，不要替对方输入任何密码或 token。
- `lark-cli config init` 要填公司飞书应用的 app id 和 app secret，这两个值找管理员要。不要把它们写进任何文件、日志或聊天记录。
- 外网访问 GitLab 时如果出现 TLS EOF 之类的报错，多半是代理节点的问题，换节点或让代理对 `gitlab.fluxvitae.com` 直连。

**怎么确认**：

```sh
glab auth status --hostname gitlab.fluxvitae.com
gh auth status --hostname github.com
lark-cli auth status    # identities.user.status 是 "ready"
```

## 3. 配置看板

推荐让对方在看板页面里点右上角的「设置」完成配置。第一次打开时配置是空的，设置面板会自动弹出。

1. **环境检查**：所有不带「可选」的项都要是 ✓。
2. **账号**：
   - 点「自动识别」，会读 glab、gh、lark-cli 当前登录的账号，填进 GitLab 用户名、GitHub 账号、飞书 open_id 和飞书名字。
   - 识别不到的项，说明对应的工具没登录，回第 2 步处理。
3. **项目**：每个要看的仓库加一行。
   - 平台：GitLab 或 GitHub。
   - 仓库：写成 `group/project`。
   - 本地目录：绝对路径。
   - 简称：短名字，不能重复。
   - 本地还没有代码的，保存后在环境检查里点「克隆」。
4. **刷新间隔**：默认 3 分钟。
5. 点「保存」。看板会立刻按新设置刷新，不用重启。

也可以直接编辑 `~/.ops-board/config.json`，改完要重启看板服务（见第 4 节）才生效。在重启之前不要在设置面板里点保存：面板里显示的是服务内存中的旧配置，保存会把手改的内容覆盖掉。字段如下，没写的字段都用默认值：

```json
{
  "refresh_seconds": 180,
  "wip_limit": 5,
  "gitlab_host": "gitlab.fluxvitae.com",
  "gitlab_user": "对方的 GitLab 用户名",
  "gitlab_aliases": [],
  "gitlab_migrate_from": [],
  "github_user": "",
  "feishu_open_id": "ou_开头，lark-cli auth status 里的 openId",
  "feishu_name": "对方的飞书名字",
  "feishu_chats": 14,
  "feishu_hours": 48,
  "projects": [
    { "github": "owner/repo", "dir": "/Users/对方/work/repo", "short": "repo" },
    {
      "path": "group/project",
      "dir": "/Users/对方/work/project",
      "short": "proj",
      "review_all": true
    }
  ],
  "default_dir": "",
  "models": { "simple": "claude-opus-5-5", "hard": "claude-fable-5-2" },
  "t3_provider": ""
}
```

| 字段                             | 含义                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `refresh_seconds`                | 自动刷新间隔，30 到 3600 秒                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `wip_limit`                      | 同时进行的事的上限，默认 5。「按事情」视图里，有会话在跑或刚出结果的事算在进行；超过上限时开新会话会先提醒                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `gitlab_user`                    | GitLab 用户名。有 GitLab 项目时必填                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `gitlab_aliases`                 | 对方在 GitLab 上的其他账号，这些账号的 MR 也算对方的                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `gitlab_migrate_from`            | **会改 GitLab 上的数据**：指派给这些旧账号的 MR、issue 会被自动改派给 `gitlab_user`。只有对方明确说自己换过账号时才填，而且只能填对方本人的旧账号，默认留空                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `github_user`                    | GitHub 账号，留空就用 gh 登录的账号                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `feishu_open_id` / `feishu_name` | 留空就不看飞书                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `feishu_chats` / `feishu_hours`  | 看最近多少个会话，以及多少小时内的消息                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `projects[]`                     | `github` 填 `owner/repo`，或 `path` 填 GitLab 的 `group/project`，二选一。`dir` 是本地绝对路径，`short` 是简称。`review_all: true` 表示没请对方审的 MR 也放进「需要我处理」                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `projects[].release`             | 只对 GitLab 项目，可选。配了就会出现「发布」按钮：把上次成功部署以来合进 main 的改动一次发出去——打下一个版本 tag，等 `images_job` 跑完，登记 `ready_var`（如果填了，发布前要对方确认数据库迁移兼容），再点 `deploy_job`，最后给每个改动对应的 T3 会话发回执。`environment` 是部署记录所在的 GitLab 环境，`migration_paths` 是要提醒的迁移文件，`target` 是显示用的名字。迁移要别人手动跑时，填 `migration_owner`（`name` 和飞书 `open_id`）和可选的 `migration_howto`（怎么跑，一句话）：发布窗口会出现「发给 某某 迁移」，按线上版本和 main 的差别写好要跑哪些迁移、建了什么表、改了什么列，给对方本人确认后用对方的飞书发出。要求项目用「受保护版本 tag 触发发布流水线、部署是手动作业」的流程，对方要有打这种 tag 的权限。设置面板不改这一项，保存时会保留 |
| `default_dir`                    | 飞书卡片开会话时用的目录，必须是某个项目的 `dir`。留空就用第一个项目                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `models`                         | 开会话用的模型：简单任务用 `simple`，要判断或要写代码的用 `hard`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `t3_provider`                    | T3 的 provider 实例 id，留空自动识别                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

**怎么确认**：

```sh
curl -s 127.0.0.1:7788/api/state | python3 -c "import sys,json; d=json.load(sys.stdin); print(len(d['items']), d['errors'], d['setup'])"
curl -s 127.0.0.1:7788/api/env    # 每项的 ok；optional 为 true 的可以不管
```

`errors` 和 `setup` 都是空列表，`items` 有数字，就是配好了。刚保存时要等一次刷新，大概十几秒到一分钟。

## 4. 排查

- **看板页面显示「看板服务没有运行」**：
  - 看 `~/.ops-board/server.log` 的最后几十行。
  - 常见原因有三个：没有 `/usr/bin/python3`；`config.json` 不是合法的 JSON；7788 端口被别的程序占了（用 `lsof -nP -iTCP:7788 -sTCP:LISTEN` 查）。
  - 处理完以后退出天机阁再打开。
- **手动重启看板服务**：
  - 先用上面的 `lsof` 命令拿到 PID，确认它的命令行里有 `ops-board/server.py`，再 `kill` 这个 PID。
  - 不要按进程名批量杀进程。
  - 然后重新拉起：
    ```sh
    cd ~ && OPS_BOARD_HOME=$HOME/.ops-board nohup /usr/bin/python3 -u "/Applications/天机阁 (Beta).app/Contents/Resources/ops-board/server.py" >> ~/.ops-board/server.log 2>&1 < /dev/null & disown
    ```
- **顶部红条「部分数据没取到」**：一般是某个工具没登录，或者网络不通，按报错去对应的工具上查。
- **点设置面板里的按钮没有反应**：第一次会弹窗问「是否允许天机阁控制终端」，要选允许。如果之前点了拒绝，到「系统设置 → 隐私与安全性 → 自动化」里打开。

## 规矩

- 看板开出去的会话默认不在飞书上发消息。只有「催一下」「催作者」类的按钮会发，而且是对方自己点的。不要擅自给任何人发消息。
- 不要替对方打开 `gitlab_migrate_from`，不要替对方批准或合并 MR / PR。
- 不要替对方点「发布」，也不要替对方勾选迁移确认：发布会直接上线生产环境。也不要替对方点「发给 某某 迁移」。
- 不要把 token、app secret、open_id 这类个人信息贴到聊天、issue 或代码仓库里。
- 不要动 `~/.t3` 里的数据库文件。
