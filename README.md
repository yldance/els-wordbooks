# ELS Wordbooks — English Listening Studio 开源词库广场

本仓库为 [English Listening Studio (ELS)](https://github.com/yldance/english-listening-studio) 提供轻量、可扩展的在线开源词库索引（`catalog.json`）与标准化词书 JSON（`packs/*.json`）。

* 主程序安装包保持极简轻量，用户在 App 内「词库广场」点击即可一键下载词书到本地 SQLite 离线磨耳朵。
* 欢迎社区通过 PR 贡献更多高质量词库（美剧/播客/专业领域/考试专项等）！

## 目录结构

```text
els-wordbooks/
├── catalog.json                  # 词库广场主索引（供 ELS App 拉取展示）
├── packs/                        # 各词书 JSON 数据包
│   ├── ielts-core.json
│   ├── cet4-core.json
│   ├── cet6-core.json
│   ├── kaoyan-core.json
│   ├── toefl-core.json
│   ├── bec-workplace.json
│   ├── it-tech-english.json
│   └── oxford-3000-daily.json
├── scripts/
│   ├── validate-catalog.mjs      # PR 自动校验脚本
│   └── build-from-sources.mjs    # 开源词书标准化生成脚本
└── CONTRIBUTING.md               # 社区词书 PR 贡献指南
```

## 开源数据致谢

本仓库首批词书基于以下优秀开源词库项目整理、去重与格式标准化：
* [kajweb/dict](https://github.com/kajweb/dict)
* [RealKai42/qwerty-learner](https://github.com/RealKai42/qwerty-learner)

## 贡献新词库

详见 [CONTRIBUTING.md](CONTRIBUTING.md)。提交 PR 时 GitHub Actions 会自动运行 `node scripts/validate-catalog.mjs` 校验格式、去重、词数与文件体积。
