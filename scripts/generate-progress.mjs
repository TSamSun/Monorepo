#!/usr/bin/env node
// 生成项目进度总览与交互看板数据块。仅依赖 Node.js 内置模块（Node 20+）。

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, '..')

const DATA_FILE = path.join(ROOT, 'progress', 'progress-data.json')
const HTML_FILE = path.join(ROOT, 'progress', 'index.html')
const CONFIG_FILE = path.join(ROOT, 'progress', 'dashboard.config.json')
const MARKDOWN_FILE = path.join(ROOT, 'PROGRESS.md')

const ALLOWED_STATUS = ['done', 'in_progress', 'todo', 'blocked']
const STATUS_LABEL = {
  done: '已完成',
  in_progress: '进行中',
  todo: '待办',
  blocked: '阻塞',
}
const ALLOWED_PRIORITY = ['P0', 'P1', 'P2']

const HTML_DATA_START = '<script id="progress-data" type="application/json">'
const HTML_DATA_END = '</script>'

const checkMode = process.argv.includes('--check')

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isString(value) {
  return typeof value === 'string' && value.trim() !== ''
}

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function validateProgressData(data) {
  const errors = []

  if (!isObject(data)) {
    return ['顶层数据必须是 JSON 对象']
  }

  for (const field of ['project', 'generatedAt', 'productionUrl']) {
    if (!isString(data[field])) errors.push(`缺少或无效的必填字段 "${field}"`)
  }
  if (isString(data.generatedAt) && Number.isNaN(Date.parse(data.generatedAt))) {
    errors.push(`generatedAt 不是合法的 ISO 日期时间："${data.generatedAt}"`)
  }

  for (const field of ['milestones', 'items', 'risks', 'decisions', 'nextSteps']) {
    if (!Array.isArray(data[field])) errors.push(`缺少或无效的数组字段 "${field}"`)
  }

  const milestoneIds = new Set()
  if (Array.isArray(data.milestones)) {
    data.milestones.forEach((milestone, index) => {
      const label = `milestones[${index}]${isObject(milestone) && isString(milestone.id) ? ` (${milestone.id})` : ''}`
      if (!isObject(milestone)) {
        errors.push(`${label}: 必须是对象`)
        return
      }
      for (const field of ['id', 'title', 'status', 'summary']) {
        if (!isString(milestone[field])) errors.push(`${label}: 缺少必填字段 "${field}"`)
      }
      if (isString(milestone.status) && !ALLOWED_STATUS.includes(milestone.status)) {
        errors.push(`${label}: status 无效 "${milestone.status}"（允许：${ALLOWED_STATUS.join('/')}）`)
      }
      if (isString(milestone.id)) {
        if (milestoneIds.has(milestone.id)) errors.push(`${label}: 里程碑 id 重复 "${milestone.id}"`)
        milestoneIds.add(milestone.id)
      }
    })
  }

  const itemIds = new Set()
  if (Array.isArray(data.items)) {
    data.items.forEach((item, index) => {
      const label = `items[${index}]${isObject(item) && isString(item.id) ? ` (${item.id})` : ''}`
      if (!isObject(item)) {
        errors.push(`${label}: 必须是对象`)
        return
      }
      for (const field of [
        'id',
        'title',
        'description',
        'status',
        'category',
        'milestone',
        'priority',
        'owner',
      ]) {
        if (!isString(item[field])) errors.push(`${label}: 缺少必填字段 "${field}"`)
      }
      if (!('evidence' in item) || !isStringArray(item.evidence)) {
        errors.push(`${label}: 缺少必填字段 "evidence"（必须是字符串数组）`)
      }
      if (!('dependencies' in item) || !isStringArray(item.dependencies)) {
        errors.push(`${label}: 缺少必填字段 "dependencies"（必须是字符串数组）`)
      }
      if (isString(item.status) && !ALLOWED_STATUS.includes(item.status)) {
        errors.push(`${label}: status 无效 "${item.status}"（允许：${ALLOWED_STATUS.join('/')}）`)
      }
      if (isString(item.priority) && !ALLOWED_PRIORITY.includes(item.priority)) {
        errors.push(`${label}: priority 无效 "${item.priority}"（允许：${ALLOWED_PRIORITY.join('/')}）`)
      }
      if (isString(item.milestone) && !milestoneIds.has(item.milestone)) {
        errors.push(`${label}: milestone 引用了不存在的里程碑 "${item.milestone}"`)
      }
      if (isString(item.id)) {
        if (itemIds.has(item.id)) errors.push(`${label}: 工作项 id 重复 "${item.id}"`)
        itemIds.add(item.id)
      }
    })

    data.items.forEach((item, index) => {
      if (!isObject(item) || !Array.isArray(item.dependencies)) return
      const label = `items[${index}]${isString(item.id) ? ` (${item.id})` : ''}`
      for (const dep of item.dependencies) {
        if (typeof dep === 'string' && !itemIds.has(dep)) {
          errors.push(`${label}: dependencies 引用了不存在的工作项 "${dep}"`)
        }
      }
    })
  }

  if (Array.isArray(data.risks)) {
    data.risks.forEach((risk, index) => {
      const label = `risks[${index}]`
      if (!isObject(risk)) {
        errors.push(`${label}: 必须是对象`)
        return
      }
      for (const field of ['title', 'impact', 'mitigation']) {
        if (!isString(risk[field])) errors.push(`${label}: 缺少必填字段 "${field}"`)
      }
    })
  }

  if (Array.isArray(data.decisions)) {
    data.decisions.forEach((decision, index) => {
      const label = `decisions[${index}]`
      if (!isObject(decision)) {
        errors.push(`${label}: 必须是对象`)
        return
      }
      for (const field of ['title', 'why']) {
        if (!isString(decision[field])) errors.push(`${label}: 缺少必填字段 "${field}"`)
      }
      if (!('options' in decision) || !isStringArray(decision.options)) {
        errors.push(`${label}: 缺少必填字段 "options"（必须是字符串数组）`)
      }
    })
  }

  if (Array.isArray(data.nextSteps)) {
    data.nextSteps.forEach((step, index) => {
      const label = `nextSteps[${index}]`
      if (!isObject(step)) {
        errors.push(`${label}: 必须是对象`)
        return
      }
      for (const field of ['title', 'why', 'owner']) {
        if (!isString(step[field])) errors.push(`${label}: 缺少必填字段 "${field}"`)
      }
      if (isString(step.priority) && !ALLOWED_PRIORITY.includes(step.priority)) {
        errors.push(`${label}: priority 无效 "${step.priority}"（允许：${ALLOWED_PRIORITY.join('/')}）`)
      } else if (!isString(step.priority)) {
        errors.push(`${label}: 缺少必填字段 "priority"`)
      }
    })
  }

  return errors
}

function readDashboardConfig() {
  let raw
  try {
    raw = fs.readFileSync(CONFIG_FILE, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return { boardUrl: null }
    throw new Error(`读取 progress/dashboard.config.json 失败：${error.message}`)
  }

  let config
  try {
    config = JSON.parse(raw)
  } catch (error) {
    throw new Error(`解析 progress/dashboard.config.json 失败：${error.message}`)
  }
  if (!isObject(config)) {
    throw new Error('progress/dashboard.config.json 顶层必须是 JSON 对象')
  }
  if (!isString(config.boardUrl)) return { boardUrl: null }

  let parsed
  try {
    parsed = new URL(config.boardUrl.trim())
  } catch {
    throw new Error(`progress/dashboard.config.json 的 boardUrl 不是合法 URL："${config.boardUrl}"`)
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error(`progress/dashboard.config.json 的 boardUrl 必须使用 http(s)："${config.boardUrl}"`)
  }
  return { boardUrl: parsed.toString() }
}

function boardLinkLabel(boardUrl) {
  try {
    return new URL(boardUrl).host
  } catch {
    return boardUrl
  }
}

function cell(value) {
  return String(value ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/\|/g, '\\|')
    .trim()
}

function formatEvidence(evidence) {
  const raw = String(evidence ?? '').trim()
  if (!raw) return ''
  if (/^commit\s+[0-9a-fA-F]{7,40}$/.test(raw)) return `\`${raw}\``
  return raw.replace(/https?:\/\/[^\s<>()]+/g, (url) => `<${url}>`)
}

function renderEvidenceList(evidence) {
  if (!Array.isArray(evidence) || evidence.length === 0) return '—'
  return evidence
    .slice(0, 2)
    .map((item) => cell(formatEvidence(item)))
    .filter(Boolean)
    .join('<br>')
}

function isDecided(decision) {
  return Array.isArray(decision.options) && decision.options.some((option) => String(option).includes('已选'))
}

function renderItemsTable(items) {
  const lines = [
    '| ID | 工作项 | 状态 | 优先级 | 里程碑 | 负责人 | 证据 |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ]
  for (const item of items) {
    lines.push(
      `| ${cell(item.id)} | ${cell(item.title)} | ${cell(STATUS_LABEL[item.status] || item.status)} | ${cell(
        item.priority,
      )} | ${cell(item.milestone)} | ${cell(item.owner)} | ${renderEvidenceList(item.evidence)} |`,
    )
  }
  return lines.join('\n')
}

function renderRiskTable(risks) {
  const lines = ['| 风险 | 影响 | 缓解 |', '| --- | --- | --- |']
  for (const risk of risks) {
    lines.push(`| ${cell(risk.title)} | ${cell(risk.impact)} | ${cell(risk.mitigation)} |`)
  }
  return lines.join('\n')
}

function renderDecisionTable(decisions) {
  const lines = ['| 决策 | 为什么 | 选项 |', '| --- | --- | --- |']
  for (const decision of decisions) {
    lines.push(
      `| ${cell(decision.title)} | ${cell(decision.why)} | ${cell((decision.options || []).join('；'))} |`,
    )
  }
  return lines.join('\n')
}

function renderNextStepsTable(steps) {
  const lines = ['| 事项 | 为什么 | 负责人 |', '| --- | --- | --- |']
  for (const step of steps) {
    lines.push(`| ${cell(step.title)} | ${cell(step.why)} | ${cell(step.owner)} |`)
  }
  return lines.join('\n')
}

function renderProgressMarkdown(data, config = { boardUrl: null }) {
  const items = data.items
  const milestones = data.milestones
  const risks = data.risks
  const decisions = data.decisions
  const nextSteps = data.nextSteps

  const counts = {
    done: items.filter((item) => item.status === 'done').length,
    in_progress: items.filter((item) => item.status === 'in_progress').length,
    todo: items.filter((item) => item.status === 'todo').length,
    blocked: items.filter((item) => item.status === 'blocked').length,
  }
  const total = items.length
  const rate = total === 0 ? '0%' : `${((counts.done / total) * 100).toFixed(1).replace(/\.0$/, '')}%`
  const pendingDecisions = decisions.filter((decision) => !isDecided(decision))
  const decidedDecisions = decisions.filter((decision) => isDecided(decision))

  const inProgressItems = items.filter((item) => item.status === 'in_progress')
  const todoItems = items.filter((item) => item.status === 'todo')
  const blockedItems = items.filter((item) => item.status === 'blocked')
  const doneItems = items.filter((item) => item.status === 'done')

  const stageMilestone =
    milestones.find((milestone) =>
      items.some((item) => item.milestone === milestone.id && item.status === 'in_progress'),
    ) ||
    milestones.find((milestone) =>
      items.some((item) => item.milestone === milestone.id && item.status === 'todo'),
    ) ||
    null
  const stageInProgressCount = stageMilestone
    ? items.filter((item) => item.milestone === stageMilestone.id && item.status === 'in_progress').length
    : 0

  const p0Steps = nextSteps.filter((step) => step.priority === 'P0').slice(0, 3)
  const sections = []

  sections.push(`# ${data.project} 项目进度`)
  const headerLines = []
  if (config.boardUrl) {
    headerLines.push(`> 在线看板：[${boardLinkLabel(config.boardUrl)}](${config.boardUrl})`)
  }
  headerLines.push(
    `> 数据最后更新：**${data.generatedAt}**`,
    `> 线上地址：<${data.productionUrl}>`,
    `> 交互看板：[progress/index.html](./progress/index.html)（下载后打开）`,
  )
  sections.push(headerLines.join('\n'))

  sections.push(
    [
      '## 总览',
      '',
      '| 指标 | 数值 |',
      '| --- | --- |',
      `| 总条目 | ${total} |`,
      `| 已完成 | ${counts.done}（完成率 ${rate}） |`,
      `| 进行中 | ${counts.in_progress} |`,
      `| 待办 | ${counts.todo} |`,
      `| 阻塞 | ${counts.blocked} |`,
      `| 风险 | ${risks.length} |`,
      `| 决策总数 | ${decisions.length} |`,
      `| 待决策 | ${pendingDecisions.length}（已选型 ${decidedDecisions.length}） |`,
      `| 下一步 | ${nextSteps.length} |`,
    ].join('\n'),
  )

  sections.push(
    [
      '## 状态分布',
      '',
      '```mermaid',
      'pie showData',
      '    title 工作项状态分布',
      `    "已完成" : ${counts.done}`,
      `    "进行中" : ${counts.in_progress}`,
      `    "待办" : ${counts.todo}`,
      `    "阻塞" : ${counts.blocked}`,
      '```',
    ].join('\n'),
  )

  const milestoneRows = milestones.map((milestone) => {
    const milestoneItems = items.filter((item) => item.milestone === milestone.id)
    const done = milestoneItems.filter((item) => item.status === 'done').length
    return `| ${cell(milestone.title)} | ${cell(
      STATUS_LABEL[milestone.status] || milestone.status,
    )} | ${cell(milestone.date || '—')} | ${done}/${milestoneItems.length} | ${cell(
      milestone.summary,
    )} |`
  })
  sections.push(
    [
      '## 里程碑',
      '',
      '| 里程碑 | 状态 | 日期 | 完成/总数 | 摘要 |',
      '| --- | --- | --- | --- | --- |',
      ...milestoneRows,
    ].join('\n'),
  )

  sections.push(
    [
      '## 当前阶段',
      '',
      stageMilestone
        ? `当前阶段：**${cell(stageMilestone.title)}**（进行中 ${stageInProgressCount} 项）`
        : '当前阶段：暂无明确的进行中/待办里程碑。',
    ].join('\n'),
  )

  sections.push(
    [
      '## 现在最该做',
      '',
      ...(p0Steps.length > 0
        ? p0Steps.map(
            (step, index) =>
              `${index + 1}. **${cell(step.title)}** — ${cell(step.why)}（负责人：${cell(step.owner)}）`,
          )
        : ['暂无 P0 事项。']),
    ].join('\n'),
  )

  const workSections = ['## 工作项', '']
  workSections.push(`### 进行中（${inProgressItems.length}）`, '')
  workSections.push(
    inProgressItems.length > 0 ? renderItemsTable(inProgressItems) : '暂无进行中工作项。',
  )
  workSections.push('', `### 待办（${todoItems.length}）`, '')
  workSections.push(todoItems.length > 0 ? renderItemsTable(todoItems) : '暂无待办工作项。')
  if (blockedItems.length > 0) {
    workSections.push('', `### 阻塞（${blockedItems.length}）`, '')
    workSections.push(renderItemsTable(blockedItems))
  }
  workSections.push('', `### 已完成（${doneItems.length}）`, '')
  workSections.push('<details>')
  workSections.push(`<summary>展开查看已完成工作项（${doneItems.length} 条）</summary>`)
  workSections.push('')
  workSections.push(doneItems.length > 0 ? renderItemsTable(doneItems) : '暂无已完成工作项。')
  workSections.push('')
  workSections.push('</details>')
  sections.push(workSections.join('\n'))

  sections.push(
    [
      '## 风险',
      '',
      risks.length > 0 ? renderRiskTable(risks) : '暂无风险记录。',
    ].join('\n'),
  )

  sections.push(
    [
      '## 决策',
      '',
      `### 待决策（未选型）（${pendingDecisions.length}）`,
      '',
      pendingDecisions.length > 0 ? renderDecisionTable(pendingDecisions) : '暂无待决策事项。',
      '',
      `### 已选型（${decidedDecisions.length}）`,
      '',
      decidedDecisions.length > 0 ? renderDecisionTable(decidedDecisions) : '暂无已选型决策。',
    ].join('\n'),
  )

  const nextSections = ['## 下一步', '']
  for (const priority of ALLOWED_PRIORITY) {
    const steps = nextSteps.filter((step) => step.priority === priority)
    nextSections.push(`### ${priority}（${steps.length}）`, '')
    nextSections.push(steps.length > 0 ? renderNextStepsTable(steps) : '暂无事项。')
    nextSections.push('')
  }
  sections.push(nextSections.join('\n').trim())

  sections.push(
    [
      '## 维护说明',
      '',
      '- 唯一数据源：`progress/progress-data.json`（状态取值：`done` / `in_progress` / `todo` / `blocked`）。',
      '- 修改 JSON 后运行 `pnpm progress:generate`，并提交 `progress/progress-data.json`、`PROGRESS.md`、`progress/index.html`。',
      '- 校验生成物是否最新：`pnpm progress:check`。',
      '- 不要手改 `PROGRESS.md` 与 `progress/index.html` 中的生成内容；交互看板的数据块由脚本替换。',
      '- 在线看板地址配置在 `progress/dashboard.config.json` 的 `boardUrl`；Vercel 已接入 `progress/` 目录，推送后自动部署。',
      '- GitHub Action（`.github/workflows/progress.yml`）每天 09:00（北京时间，UTC 01:00）和数据变更时自动刷新；有差异时由 `github-actions[bot]` 提交 `chore(progress): refresh dashboard [skip ci]`，无差异直接成功；部署流水线忽略进度相关路径。',
    ].join('\n'),
  )

  return `${sections.join('\n\n')}\n`
}

function renderDashboardHtml(html, data) {
  const start = html.indexOf(HTML_DATA_START)
  if (start === -1) {
    throw new Error(`progress/index.html 中未找到数据块：${HTML_DATA_START}`)
  }
  const contentStart = start + HTML_DATA_START.length
  const end = html.indexOf(HTML_DATA_END, contentStart)
  if (end === -1) {
    throw new Error('progress/index.html 中数据块缺少结束标签 </script>')
  }
  if (html.indexOf(HTML_DATA_START, contentStart) !== -1) {
    throw new Error('progress/index.html 中存在多个 progress-data 数据块，要求唯一')
  }
  const jsonText = JSON.stringify(data).replace(/</g, '\\u003c')
  return `${html.slice(0, contentStart)}${jsonText}${html.slice(end)}`
}

function main() {
  let data
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8')
    data = JSON.parse(raw)
  } catch (error) {
    console.error(`读取或解析 ${path.relative(ROOT, DATA_FILE)} 失败：${error.message}`)
    process.exit(1)
  }

  const errors = validateProgressData(data)
  if (errors.length > 0) {
    console.error('progress/progress-data.json 校验失败：')
    for (const error of errors) console.error(` - ${error}`)
    process.exit(1)
  }

  let config
  try {
    config = readDashboardConfig()
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }

  let htmlTemplate
  try {
    htmlTemplate = fs.readFileSync(HTML_FILE, 'utf8')
  } catch (error) {
    console.error(`读取 ${path.relative(ROOT, HTML_FILE)} 失败：${error.message}`)
    process.exit(1)
  }

  let generatedHtml
  try {
    generatedHtml = renderDashboardHtml(htmlTemplate, data)
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }

  const outputs = [
    { file: MARKDOWN_FILE, relative: 'PROGRESS.md', content: renderProgressMarkdown(data, config) },
    { file: HTML_FILE, relative: 'progress/index.html', content: generatedHtml },
  ]

  if (checkMode) {
    const stale = []
    for (const output of outputs) {
      let current = null
      try {
        current = fs.readFileSync(output.file, 'utf8')
      } catch {
        current = null
      }
      if (current !== output.content) stale.push(output.relative)
    }
    if (stale.length > 0) {
      console.error('进度生成物已过期，需要运行 pnpm progress:generate：')
      for (const file of stale) console.error(` - ${file}`)
      process.exit(1)
    }
    console.log('进度生成物已是最新（PROGRESS.md、progress/index.html）。')
    return
  }

  for (const output of outputs) {
    let current = null
    try {
      current = fs.readFileSync(output.file, 'utf8')
    } catch {
      current = null
    }
    if (current === output.content) {
      console.log(`无需更新 ${output.relative}`)
    } else {
      fs.writeFileSync(output.file, output.content, 'utf8')
      console.log(`已生成 ${output.relative}`)
    }
  }
}

main()
