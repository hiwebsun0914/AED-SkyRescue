# AED-SkyRescue · 校园 AED 急救派送

基于原 AED 急救场景改造，保留本地校园实景、无人机模型、遥控器串口接入、清晰度优化和地球底图。当前流程为紧急任务接单、自动规划及飞行、到达附近悬停、人工接管降落；不使用独立的 AED-Dispatch 平台。

## 启动

本机完整项目位于 `F:\AED-SkyRescue`。双击 `启动游戏.cmd`，或在该目录运行 `npm start`，访问 <http://localhost:4173>。需要 Node.js 18+，使用原装 DJI 遥控器时另需 Python / pyserial。网页、UDP 输入和独立输入流默认端口为 4173 / 4174 / 4175，修改 PORT 时同步调整。独立高性能浏览器入口保留。

## 接单与人工降落

1. 左侧出现紧急任务，显示目标、距离、AED 物资和任务状态。点击“接单并规划航线”，接下当前显示的目标，不会在接单时重新随机换点。
2. 比较直行、左偏及右偏三条候选航路，对沿途离散点采样实景高度，结合航程及巡航高度选路。高度采样不完整时使用更高的演示巡航余量。黄色虚线显示规划路线，绿色线显示实际飞行轨迹。
3. 自动爬升、巡航并下降至目标约 40 米外的接管点；悬停高度为落点上方约 20 米，并参考接管点采样表面高度。自动航段不使用摇杆输入，遥控器离线也可完成演示。
4. 抵达后悬停等待。连接遥控器并双杆回中，点击“确认人工接管”或按拍照键。输入离线、摇杆未回中、暂停或设置打开时不会切入人工模式。
5. 人工模式下右杆向目标移动，左杆缓慢下降；采用较低的移动速度便于落点微调。进入目标水平 6 米内，落点相对高度 0.5–1.8 米、速度低于 0.7 m/s，且曾实际给出下降指令，稳定约 1.2 秒后完成降落交付。
6. 显示交付结果，5 秒后返回下一张待接单任务。R / 左侧取消按钮取消当前任务并返回起降站。

人工模式断连时悬停，恢复新鲜输入后继续。接单后的五分钟计时在规划完成后开始，暂停时停止。Fn / P 暂停，V 切换跟随 / 俯视 / 机头视角，拨轮调整镜头。键盘测试可在设置选择键盘：W/S 升降、A/D 偏航、方向键平移、E 确认接管、PageUp/Down 调整镜头。

原默认起点 113.943480° E、22.800142° N 和四个原任务点保留。随机选择下一张任务，相邻任务尽量不重复。各点高程采样失败时仍使用可见备用演示平台。

本程序中的自动飞行和人工控制均操控场景内的虚拟无人机，不向真实飞控发送航行命令。候选航路的离散表面采样用于演示，不是连续空间避障或真实航线审批系统。

## 操作提示

接管提示位于画面中央，接管成功后收起。左侧可展开遥控器操作说明。人工接管后点击“摇杆与镜头教程”可重播透明居中教程，依次练习左右平转、前后左右飞、镜头抬头与俯视；默认不覆盖自动航段。原本的双杆内八不再隐式接单，紧急任务必须由用户明确接单。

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

## Cesium 地球底图

先加载本地 Natural Earth II 全球底图，再并行连接 Esri World Imagery 卫星影像，不阻塞校园模型。在线影像需要联网，无需 Cesium ion 令牌；不可用时保留本地全球影像。底图状态可在设置中查看，Cesium 版权区域保留影像来源署名。

本地底图已包含在外部 Cesium 目录内：复制 `public/Cesium/Assets/Textures/NaturalEarthII/`，保留 `tilemapresource.xml`、`0/`、`1/`、`2/` 下所有 JPG 文件名和目录层级。恢复整个 `public/Cesium/` 即可，无需额外下载素材。卫星瓦片由浏览器按需请求，不打入代码包。

## 验证与打包

```powershell
npm test
npm run test:serial
node tools/check-assets.mjs
python tools/package-source.py --output ../AED-SkyRescue-source-new.zip
```

自动化覆盖航线候选选择、无遥控器自动飞行、离线及非回中接管拦截、人工下降与稳定降落、任务目标一致性、取消及下一任务、串口与既有加载优化。代码包排除所有素材、Cesium、Logo、浏览器配置与 Git 历史。路线逻辑位于 `src/rescue-autopilot.js`，与 Cesium 高程采样和界面集成分开验证。
