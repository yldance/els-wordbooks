# 社区词库贡献指南（Contributing Wordbooks）

欢迎向 **English Listening Studio 词库广场** 贡献新的词库（如美剧高频、技术播客、专业行业词汇、细分考试词单等）！

## 添加一本新词库只需 3 步

### 1. 在 `packs/` 下新建词书 JSON
文件命名使用小写连字符，例如 `packs/friends-spoken.json`：

```json
{
  "id": "friends-spoken",
  "version": "1.0.0",
  "words": [
    {
      "term": "figure out",
      "phoneticUs": "/ˈfɪɡjər aʊt/",
      "phoneticUk": "/ˈfɪɡər aʊt/",
      "partOfSpeech": "phr.",
      "meaningZh": "弄清楚；想明白",
      "meaningEn": "to understand or solve something",
      "exampleEn": "Give me a minute to figure this out.",
      "exampleZh": "给我一分钟把这件事弄明白。",
      "pronunciationTip": "figure 与 out 连读",
      "tags": ["美剧", "口语"]
    }
  ]
}
```

必填字段：`term`、`meaningZh`。强烈建议补充 `phoneticUs`、`exampleEn`、`exampleZh` 以获得最佳听力体验。

### 2. 在 `catalog.json` 的 `packs` 数组中登记元信息
确保 `id`、`wordCount`、`sizeBytes`、`file` 与实际文件一致。

### 3. 本地校验并提交 PR

```bash
node scripts/validate-catalog.mjs
```

校验输出 `Catalog valid!` 即可发起 Pull Request，CI 通过并合并后，所有 ELS 用户刷新「词库广场」即可立刻看到并下载你的词书！
