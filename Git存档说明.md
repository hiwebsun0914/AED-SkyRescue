# 本地版本存档

“可以用的版本”保存了当前可运行的游戏代码、启动脚本、测试、文档、品牌资源和 Cesium 引擎。界面精简改动从这个存档之后开始。

地图和无人机模型位于 `public/assets/`，约 3 GB，保留在本地，不纳入 Git。回退代码时保持该目录原样即可。复制整个游戏到其他位置时，需要一并复制该目录。

原始模型来源：`D:\科研与成长\实验室项目\UAMplantform\uam-skytwin-platform\src\assets\Drone` 和 `src\assets\models`。

在本项目目录使用 `git log --oneline` 查看存档。`git diff` 可查看相对最近存档的未提交修改。


## 2026-12-09 技术同步

当前开发分支为 main，基于 GitHub 已有 main 继续提交。原本地 6998932 存档仍保存在 master 分支，不改写 GitHub 历史。当前版本同步 Travel2SYSU 的清晰度、加载调度、透明操作教程、机身姿态修正与地球底图；保留救援任务与原起点。

当前 Git 跟踪源码和资源路径清单，排除 public/assets/、public/Cesium/、public/brand/ 与 .browser-profile/；这些目录继续保留在本地。恢复运行资源参照 README.md。
