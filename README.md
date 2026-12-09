# AED-SkyRescue

中大校园 AED 投递训练

独立 Cesium 城市飞行小游戏。代码包需按下文恢复本地素材与运行库，恢复后无需依赖原项目、无需 npm install 或 Cesium ion 令牌。需 Node.js 18+ 和支持 WebGL 的 Edge / Chrome。原装 DJI 串口输入另需 Python 3.9+ / pyserial。默认仅监听本机。

## 代码包与素材还原

本仓库和 `AED-SkyRescue-source.zip` 提供应用代码、测试、启动脚本和文档。城市模型、无人机模型、学院 Logo、Cesium 运行库和 `preview/` 截图均不随包发布。运行前先按下面的表复制资源。以下目标路径都相对于解压或克隆后的项目根目录，目录名和文件名大小写保持一致。

### 素材文件名与目标位置

| 内容 | 原项目中的来源 | 新项目中的目标路径 / 文件名 | 要求 |
| --- | --- | --- | --- |
| 城市 3D Tiles | `F:/AED-SkyRescue/public/assets/models/` | `public/assets/models/tileset.json` 及同目录下所有 `Block*/` 子目录 | 整个 `models/` 原样复制，包含 475 个 JSON 和 9,483 个 B3DM，共 9,958 个文件；只复制入口 JSON 无法显示地图 |
| 默认标准无人机 | `F:/AED-SkyRescue/public/assets/Drone/Normal_Drone.glb` | `public/assets/Drone/Normal_Drone.glb` | 默认机型，启动训练需要 |
| DJI M3E | `F:/AED-SkyRescue/public/assets/Drone/Dji_M3E.glb` | `public/assets/Drone/Dji_M3E.glb` | 对应设置中的 DJI M3E，注意 `Dji` 大小写 |
| DJI M300 | `F:/AED-SkyRescue/public/assets/Drone/DJI_M300.glb` | `public/assets/Drone/DJI_M300.glb` | 对应设置中的 DJI M300 |
| 标准载人机 | `F:/AED-SkyRescue/public/assets/Drone/Normal_MannedDrone.glb` | `public/assets/Drone/Normal_MannedDrone.glb` | 对应设置中的标准载人机 |
| XP 载人机 | `F:/AED-SkyRescue/public/assets/Drone/XP_MannedDrone.glb` | `public/assets/Drone/XP_MannedDrone.glb` | 对应设置中的 XP 载人机 |
| 优化无人机副本 | `F:/AED-SkyRescue/public/assets/Drone/optimized/` | 整目录复制到 `public/assets/Drone/optimized/` | 包含上表同名 5 个 GLB 和 `build-report.json`；缺少时自动回退原模型 |
| 学院白色标志 | `F:/AED-SkyRescue/public/brand/white-logo.png` | `public/brand/white-logo.png` | 保持原名称；缺少时页眉标志无法显示 |
| Cesium 外部运行库 | `F:/AED-SkyRescue/public/Cesium/` | `public/Cesium/` | 整目录复制，包含 `Cesium.js`、`Cesium.d.ts`、`Assets/`、`Widgets/`、`Workers/`、`ThirdParty/`、`Scene/`；保留其原有版权信息，勿只复制 JS |
| 预览截图 | 原项目 `preview/` | 可选放在 `preview/` | 仅供展示，游戏运行不需要 |

Cesium 是外部运行依赖，本次与素材一起排除。使用原项目自带版本即可，无需 npm install 下载引擎。城市瓦片的子目录和文件名由各级 `tileset.json` 的相对 URI 引用，不能改名、合并或拉平目录。

全部外部资源的逐文件名称、相对目标路径与字节数见 [asset-manifest.json](asset-manifest.json)。该清单只记录元数据，不包含素材内容；可用于检查是否漏拷或大小不符，不代替内容哈希校验。截图不列入运行资源清单。

还原后的目录应为：

```text
AED-SkyRescue/
  README.md
  index.html
  server.mjs
  package.json
  src/
  tests/
  tools/
  public/
    brand-preview.html
    brand/
      white-logo.png
    assets/
      Drone/
        Normal_Drone.glb
        Dji_M3E.glb
        DJI_M300.glb
        Normal_MannedDrone.glb
        XP_MannedDrone.glb
      models/
        tileset.json
        BlockAAAAB/...
        ...（其余 Block 子目录保持原样）
    Cesium/
      Cesium.js
      Cesium.d.ts
      Assets/...
      Widgets/widgets.css
      Workers/...
      ThirdParty/...
      Scene/...
```

### 在另一份代码目录中恢复资源（PowerShell）

先进入解压后的项目根目录，再执行以下命令。`$assetSource` 指向保留完整素材的原项目；目标必须是另一份代码目录。

```powershell
$assetSource = 'F:\AED-SkyRescue'
New-Item -ItemType Directory -Force -Path '.\public\assets', '.\public\brand' | Out-Null
Copy-Item -LiteralPath "$assetSource\public\assets\models" -Destination '.\public\assets' -Recurse -Force
Copy-Item -LiteralPath "$assetSource\public\assets\Drone" -Destination '.\public\assets' -Recurse -Force
Copy-Item -LiteralPath "$assetSource\public\brand\white-logo.png" -Destination '.\public\brand\white-logo.png' -Force
Copy-Item -LiteralPath "$assetSource\public\Cesium" -Destination '.\public' -Recurse -Force
node tools/check-assets.mjs
npm start
```

复制后应直接出现 `public/assets/models/tileset.json`，不要多套一层 `models/models/`。检查脚本会对清单中的全部资源检查存在性和字节数；缺少或大小不符时返回非零退出码。完整测试 `npm test` 中的坐标测试依赖 Cesium 和城市入口 JSON，应在恢复资源后运行。串口测试为 `npm run test:serial`。

### Git 发布与重新打包

本次发布使用独立的干净 Git 仓库，原项目的本地历史和未提交代码保留在原位置。`.gitignore` 已排除 `public/assets/`、`public/brand/`、`public/Cesium/`、`preview/`、依赖缓存、环境变量和压缩包。忽略规则不会从旧提交中移除已跟踪素材；请从本次干净发布目录推送。

发布目录配置的远端为 `https://github.com/hiwebsun0914/AED-SkyRescue.git`，分支为 `main`。已生成首个代码提交后，在该目录执行：

```powershell
git push -u origin main
```

本机需要具备该仓库的 GitHub 写入凭据。以后重新生成无素材 ZIP：

```powershell
python tools/package-source.py --output ../AED-SkyRescue-source.zip
```

打包脚本按代码路径和扩展名白名单收集文件，ZIP 中不含 `.git/` 或外部资源，即使本地已经恢复素材也不会将其打入包中。

## 启动

双击 `启动游戏.cmd`，保持命令窗口开启，访问 http://localhost:4173 。也可在此目录执行 `npm start`。停止：在命令窗口按 Ctrl+C。端口占用时可在 PowerShell 执行 `$env:PORT=4180; npm start` 并访问对应端口。不支持直接双击 index.html。

## 玩法

每局从校医院、体育馆、东教学楼、工学园这 4 个候选点中随机抽取 1 个任务，5 分钟内完成 1 次 AED 投递即成功。相邻两局不重复（有多个可用点时）。起点和救援平台根据本地实景模型采样高度，采样不可用时会提示并启用高空训练平台。橙色信标和雷达指引目标。一次投递完成后立即结算，显示 5 秒后自动回到起降站待机，不要求返航。也可点击“返回待机”立即返回，或“再次挑战”开始下一局。

到达当前平台中心半径 7 m 内，保持平台上方 2–10 m，三维速度小于 2.5 m/s，按一次对应投递键或点击亮起的按钮，自动悬停完成约 2.5 秒投递。本局投递成功获得 1000 分；成功后再按剩余时间和电量加分，最佳成绩保存在当前浏览器。

| 输入 | 美国手 / Mode 2 |
| --- | --- |
| W / S | 上升 / 下降（左杆纵向） |
| A / D | 左 / 右偏航（左杆横向） |
| ↑ / ↓ | 机头方向前进 / 后退（右杆纵向） |
| ← / → | 机身左 / 右平移（右杆横向） |
| Shift | 精细模式：水平 4 m/s、垂直 2 m/s |
| 空格 | 快速刹停；松杆也会逐渐悬停 |
| 左杆右下 ↘ + 右杆左下 ↙ | 保持 1 秒，回中后开始；飞行中不触发重开 |
| 拍照键 / 屏幕按钮 | 按一次发起投递（仅在绿色可投递状态） |
| Fn | 暂停 / 继续 |
| E | 仅键盘模式投递；遥控器模式忽略 E |
| V / P / R | 切换视角 / 暂停继续 / 重开 |

默认水平最大指令速度 16 m/s、垂直 5 m/s。高度范围为相对起点 -70 至 240 m，场景中心半径 900 m 为边界。遥控器输入丢失时立即悬停，保持位置与航向，倒计时和电量继续变化；恢复连接后自动接续操控。切换窗口或打开设置仍自动暂停，手动暂停需按 P 继续。

实景触碰检测根据**当前已加载**的 3D Tiles 表面采样，约每 180 ms 检查一次；不是连续网格物理引擎，未加载表面、垂直墙面或高速穿越可能漏检。模型只作游戏外观展示，参数不代表真实 Mini 4K 性能。本项目不控制真实无人机，也不用于真实医疗派送。

## Mini 4K 原装遥控器已接入

已增加直接读取 DJI VCOM Protocol 串口的 Python 桥接，游戏服务自动启动。当前电脑 COM4 已实测收到摇杆数据，四个轴完整变化并回中，CRC 校验通过。默认输入来源为 DJI 串口直连，无需虚拟 Xbox / ViGEm 驱动。已有旧版设置会一次迁移到 DJI 输入，之后尊重用户选择。

详细步骤、实测范围和排错见 **DJI遥控器使用说明.md**。本机已有 Python 3.12 / pyserial 3.5；其它电脑需要 Python 3.9+ 和 `python -m pip install -r tools/requirements.txt`。

遥控器底部 USB-C 连接电脑并开机，关闭其它占用串口的软件。在游戏设置中核对 COM 连接、四通道方向并校准。拍照键或屏幕按钮投递，Fn / P / 屏幕按钮暂停。拨轮的第五路数据已接入相机俯仰，设置中可调整方向与速度；E 仅键盘模式使用。

可切换为键盘或标准 USB 手柄。串口只请求遥测，不发送真实飞行控制。协议出处见 THIRD_PARTY.md。

## 本地输入桥接协议

为将来真正可读取原装遥控器的外部程序预留 UDP JSON 入口。游戏服务器监听 `127.0.0.1:4174`，浏览器在设置中选择「本地 UDP 输入桥接」。外部程序建议以 30–60 Hz 发送：

```json
{"axes":[0,0,0,0],"buttons":[false,false]}
```

4–16 个轴，均为 -1 到 1 的有限数值；按钮数组布尔值，最多 32 个。默认通道顺序同上，可在界面改。超过 600 ms 没收到数据视为断开并悬停；此时不接受陈旧摇杆指令。现已内置 `tools/dji_serial_bridge.py` 将 DJI 串口转换为该 UDP 协议；同时传递显式 connected、COM 号、原始通道和包速率。connected=false 会立即清零；只有串口持续输出有效帧时才保持在线。不要同时运行演示发送器和真实串口桥接。

快速验证入口（只验证程序链路，不代表实际遥控器已连接）：

```powershell
node tools/bridge-demo.mjs
```

该示例持续发送居中轴数据，Ctrl+C 退出。不能把该示例用于验证真实遥控器操控。

## 文件

- `server.mjs`：无依赖本地静态服务、Range 请求和 UDP 输入桥接
- `src/main.js`：Cesium 场景、任务、HUD、输入与高度采样
- `src/flight.js`：可测试的飞行与投送判定
- `public/assets/Drone`：5 个原有无人机模型
- `public/assets/models`：完整城市数据，9958 个文件，约 2.87 GB
- `public/Cesium`：原项目使用的 Cesium 分发包，保留原引擎和第三方授权
- `tests/flight.test.mjs`：核心行为测试，运行 `npm test`

模型来自用户提供的 `D:\科研与成长\实验室项目\UAMplantform\uam-skytwin-platform\src\assets`，Cesium 来自同项目 `Cesium` 目录。没有修改源项目。未包含 Mini 4K 专属 GLB；默认使用已有标准无人机，设置内可切换其它模型及机头偏移角。

## 清晰度与加载

默认流畅精细，也可随时切换画质。已保存的画质选择继续有效。

| 档位 | 几何误差（CSS px） | 缓存目标 | 渲染比例 |
| --- | --- | --- | --- |
| 流畅精细 | 0.12 | 2 GB | 85%–100%，停稳恢复 100% |
| 高清 | 0.06 | 2.5 GB | 95%–100% |
| 源数据最高层 | 0.01 | 3 GB | 100% |

优先请求目标精度层，空闲时预取附近及约 4 秒飞行预测位置的最高层文件。`tile-detail-index.json` 索引 4,669 个源数据叶瓦片；每批预取最多 24 块 / 24 MB，并发 2 个，仅缓存文件。替换地图后运行 `npm run index:tiles` 重新生成索引。

抬头、转向和切换视角时先给出预览，停稳约 1.4 秒后补齐最终精度；第三人称与俯视使用约 700 ms 过渡。根据实际渲染器、帧耗时和解码积压调整请求：独显最多 4 并发，核显最多 2，软件渲染最多 1。已缓存的精细瓦片保持可复用。渲染比例变化时补偿几何误差，保持近景精度；缓存目标不是显存硬上限。

起点精细视野连续就绪后开放开始，最多额外等待约 18 秒，超时后继续后台加载。无人机优先使用本地合并网格副本，保留三角面数量和有效动画。前进低头、后退抬头，左右平移分别向对应方向倾斜，松杆平滑回正。

双击 `启动游戏.cmd` 自动打开独立浏览器配置并请求高性能 GPU；已有救援版服务时复用。`打开独显窗口.cmd` 连接已有服务。设置显示实际渲染器及请求并发。浏览器配置位于 `.browser-profile/`，不纳入 Git 或代码包。直接 `npm start` 仍可使用原方式启动服务，默认网页端口 4173、UDP 4174、输入流 4175；修改 PORT 时后两项随之调整。

源模型中已存在的纹理模糊、扫描缺损仍需更高质量的重建数据改善。

## 操作教程动画

画面中央使用大号透明摇杆示意，无背景卡片。待机时循环演示左杆右下 ↘、右杆左下 ↙，保持 1 秒后松杆回中启动；键盘也可点击开始或按 Enter。启动后显示左杆上推 / W 起飞教程，上升约 1.5 米后依次练习左平转、右平转、前进、后退、左飞、右飞、镜头抬头、镜头俯视。

每项操作完成后自动收起并切换下一项，松杆回中后继续；镜头教程要求实际调整约 6°，到达边界或切换视角不计完成。键盘 PageUp 抬头、PageDown 俯视；拨轮反向设置仅影响遥控器。暂停、设置、断连或自动投递时不推进教程；结算时隐藏。可跳过或重播教程。教程期间任务倒计时照常运行，投递、评分、五分钟时限和原任务点不变。

## Cesium 地球底图

先加载本地 Natural Earth II 全球底图，再并行连接 Esri World Imagery 卫星影像，不阻塞校园模型。在线影像需要联网，无需 Cesium ion 令牌；不可用时保留本地全球影像。底图状态可在设置中查看，Cesium 版权区域保留影像来源署名。

本地底图已包含在外部 Cesium 目录内：复制 `public/Cesium/Assets/Textures/NaturalEarthII/`，保留 `tilemapresource.xml`、`0/`、`1/`、`2/` 下所有 JPG 文件名和目录层级。恢复整个 `public/Cesium/` 即可，无需额外下载素材。卫星瓦片由浏览器按需请求，不打入代码包。

## 输入稳定性修复（2026-11-03）

旧版每 50 ms 在地图同一端口请求输入，HTTP 请求超过 500 ms 就错误地标记 disconnected。地图高精度资源下载、页面处理迟滞都可能触发“断开/重连”提示，不能据此认定 USB 实际断线。

现改为独立本机 SSE 推送：游戏端口 + 2（默认 localhost:4175/stream）。输入无需与 4173 的模型请求争用浏览器连接。使用浏览器单调时钟计算样本年龄，不再直接比较前后端绝对时间。单次传输错误不刷新旧样本、不立即伪造串口移除。

无新输入仍在 600 ms 后悬停，Python 的 400 ms 遥测看门狗保留。状态区分“输入延迟”和“输入离线”，传输中断持续 2 秒才确认通道离线。串口开关提示只基于新鲜后端的 serialOpen 证据，延迟、丢失 SSE 消息或浏览器卡帧不会生成假的 USB 拔插提示。

设置可查看独立输入通道、最近数据年龄、通道异常次数和 CRC 异常次数。服务需要重启以启用 4175 端口；重启后生效。所有服务仍仅监听 127.0.0.1。


## 学院标志与实体投递键更新

页面名称为“中大校园 AED 投递训练”，使用用户提供的中山大学智能工程学院白色标志。原文件保持不变，项目副本位于 public/brand/white-logo.png。文件夹名称保留 F:\AED-SkyRescue 以兼容已有启动入口。

通过额外的 06/27 请求解析 58 字节实体按键包，默认按键编号：0 拍照键（投递）、1 Fn（暂停）、2 照片/视频切换键、3 返航键。原先未验证的云台拨轮按钮模拟已取消。拍照键与 Fn 均已在本机 COM4 上捕获到真实状态变化。

投递按键采用按下边沿触发，按住不重复触发；E 只在键盘模式生效，与实体输入隔离。投递与暂停不允许设置为同一按键。原版按钮配置一次迁移到拍照键 / Fn。

灰色表示尚不可投递；橙色表示进入中心半径 7 m 内但高度或速度尚不满足；亮绿色表示距平台 2–10 m、速度小于 2.5 m/s，可以投递。按一次后自动保持位置与航向约 2.5 秒；中途暂停或输入中断会取消本次投递，恢复后需重新发起。倒计时与电量持续变化。

## 起点与随机任务

默认起点为 WGS84 经度 113.943480°、纬度 22.800142°。旧起点设置会在首次打开新版时迁移到此处，后续仍可在设置中自定义。打开“遥控器 / 设置 → 起始点经纬度”，输入十进制度后点“应用起点并重新载入”；高度自动采样实景表面。坐标须在模型中心 850 m 内。恢复默认起点也恢复上述坐标。

候选点、距离和坐标体系说明见 [地图与任务点说明.md](地图与任务点说明.md)。四个指定点始终参与抽取；表面采样失败或超出训练高度时，保留该点并显示备用训练平台。

## 相机俯仰与拨轮

DJI 串口遥控器的云台拨轮（第五路原始数据）现在作为独立 dial 通道传入游戏，不占用投递或暂停按键。拨轮按偏转量控制俯仰速度，回中保持当前角度，死区为 8%，范围为 -90°（正下方）至 0°（水平）。断线或设置/结算对话框打开时停止调节。设置中可以调整拨轮方向、速度（5–90°/秒，默认 40）和 HID 拨轮轴编号（默认 4，DJI 串口不受此编号影响）。

适用于 M3E 等机型的游戏相机：第三人称、俯视和机头视角均可调节，并分别保持角度。按 V 切换视角，机头视角最接近机载摄像头。默认角度分别为 -38°、-88°、-10°，可在设置中点击“恢复默认相机角度”。键盘模式使用 PageUp / PageDown 调节。

如已开着旧服务，请停止后重新执行 npm start，并刷新页面，让新增拨轮字段随 Python 桥接一同生效。

## 投递距离与高度大字引导

画面右下角设置紧凑的独立引导区，距离和高度分行显示，数字保持约 34–40 px 大字号，不再只依赖雷达角落与投递按钮旁的小字。距离为到当前投递点的水平距离；高度为相对目标投递平台的高度，与底部“相对起点高度”含义不同。显示目标半径 7 米、平台上方 2–10 米，并用上/下箭头提示偏低、偏高。距离和高度各自达标时对应数字变绿；全部投递条件满足时引导边框和“可以投递”状态一同变绿。

## 操作手册界面与存档

左栏改为遥控器操作手册：左杆升降/偏航，右杆前后/左右移动，左后拨轮调整相机俯仰，右后拍照键发起一次 AED 投递。双杆向内下方保持 1 秒后回中开始，Fn 暂停/继续。当前目标名称只显示在左侧中部；右下距离/高度卡片和地图信标使用通用标题。最佳成绩移入设置页，结算页面仍显示本局得分。

界面精简前的本地 Git 存档：`6998932`，提交说明“可以用的版本”。大体积模型目录 public/assets/ 保留在本地、未纳入 Git。该提交属于原项目本地历史；本次发布独立生成代码提交，不包含该历史中的引擎和品牌素材。
