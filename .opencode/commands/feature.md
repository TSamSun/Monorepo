---
description: 立项新功能：创建 00-brief.md 与 STATUS.md，等待用户确认 brief
agent: delivery-lead
---

处理功能立项请求：$ARGUMENTS

按 `delivery-lead` 代理定义中 `/feature` 的要点执行：

1. 从参数解析 `FEAT-ID`（格式 `FEAT-` + 三位数字，如 `FEAT-001`）、标题与原始描述。缺少 FEAT-ID、标题，或描述不足以理解需求时，用 `question` 向用户确认；不要编造。
2. 检查 `docs/features/<FEAT-ID>/` 是否已存在：
   - 已有 `00-brief.md` / `STATUS.md`：读取后向用户说明现状，询问是要查看/更新还是更换 ID；不要静默覆盖已有内容或已批准门禁。
   - 不存在：加载技能 `delivery-workflow`，按 `references/status-template.md` 的格式创建 `00-brief.md` 与 `STATUS.md`。日期使用系统当天日期（`YYYY-MM-DD`）。`00-brief.md` 保留用户原话，只写已知事实、约束与待确认问题；`STATUS.md` 中阶段 0 置为 `awaiting_user`，其余 `pending`，任务表留空，记录事件日志。
3. 用 `read` 校验两个文件已写入且非空。
4. 向用户简报：功能 ID、文件位置、已记录的待确认问题（如有）、下一步命令 `/req <FEAT-ID>`；提醒用户确认 brief 后才会进入需求阶段。
5. 到此停下，等待用户确认 brief。不要启动 `analyst`，不要执行后续阶段。
