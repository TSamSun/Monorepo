# 交付记录模板（`05-delivery/<T-xxx>-delivery.md`）

单人模式直接交付到 `main`，本文件是任务交付记录（不是 PR 描述）。末尾按实际交付结果更新交付记录。

```markdown
# <type>(<FEAT-ID>): <summary> [<T-xxx>]

## 关联

- 功能 ID：`FEAT-xxx`
- 任务 ID：`T-xxx`
- 设计/计划文档：`docs/features/FEAT-xxx/03-design/architecture.md`、`docs/features/FEAT-xxx/04-plan/tasks.md`
- 覆盖的验收标准：`AC-xxx`、`AC-yyy`
- 说明：`docs/features/FEAT-xxx/05-delivery/T-xxx-impl.md`、`T-xxx-qa.md`

## 变更内容

- <3–6 条事实：做了什么、为什么；对应模块/文件>

## 测试与证据

| 命令 | 结果 | 关键输出 |
|---|---|---|
|  |  |  |

- verifier 结论：<PASS / PASS_WITH_NOTES>（见 `05-delivery/T-xxx-qa.md`）
- 未执行的检查与原因：

## 验收标准对照

| AC | 实现位置 | 验证方式 | 结果 |
|---|---|---|---|
| AC-001 |  |  |  |

## 风险、限制与回滚

- 风险/限制：
- 回滚方式：`git revert <commit>` 或还原对应文件

## 门禁

- [x] 用户已在 `docs/features/FEAT-xxx/STATUS.md` 确认 G4
- [ ] push 后 CI `ci` 通过
- [ ] 用户已确认 G5 交付（`main` 已推送且 CI 结果已确认）

---

## 交付记录

- 提交：`<short-hash>` <提交信息>
- 分支：`main`
- 已推送：是/否
- CI 状态：<通过 / 失败（检查名）/ 运行中 / 待查看>
- CI 运行链接：<链接或「待查看」>
- 下一步：<等待 CI / 用户确认 G5 / 回到 /build 修复>
```

> 注意：不要把 `.env`、Token、私钥、内部敏感地址或大段日志写入本文件。
