/**
 * 未保存离开拦截（FEAT-005 T-008 / AC-004）跨组件协调总线。
 *
 * 编辑页由 `UnsavedLeaveGuard`（注册在 `admin.components.edit.beforeDocumentControls`）统一承担：
 * - 站内 admin 锚点点击捕获 + `beforeunload` + 确认弹窗（继续编辑 / 保存草稿并离开 / 放弃更改并离开）；
 * - 文章沉浸写作（`ImmersiveWriting`）与守卫为兄弟组件，通过本模块：
 *   1) `registerLeaveSaveDraftHandler`：沉浸写作注册「保存草稿」既有实现，守卫「保存草稿并离开」优先复用；
 *   2) `registerLeaveRequestHandler` / `requestGuardedLeave`：沉浸写作 topbar「返回」按钮等程序化退出路径
 *      交给守卫按 dirty 状态弹窗；
 *   3) `setLeavePromptOpen` / `isLeavePromptOpen` / `subscribeLeavePrompt`：弹窗打开期间暂停沉浸写作自动保存，
 *      确保「放弃更改并离开」真正不落库，关闭弹窗后恢复自动保存。
 */

export type LeaveSaveDraftHandler = () => Promise<boolean>
export type LeaveRequestHandler = (targetHref: string) => boolean

let leaveSaveDraftHandler: LeaveSaveDraftHandler | null = null

export function registerLeaveSaveDraftHandler(handler: LeaveSaveDraftHandler): () => void {
  leaveSaveDraftHandler = handler
  return () => {
    if (leaveSaveDraftHandler === handler) leaveSaveDraftHandler = null
  }
}

export function getLeaveSaveDraftHandler(): LeaveSaveDraftHandler | null {
  return leaveSaveDraftHandler
}

let leaveRequestHandler: LeaveRequestHandler | null = null

export function registerLeaveRequestHandler(handler: LeaveRequestHandler): () => void {
  leaveRequestHandler = handler
  return () => {
    if (leaveRequestHandler === handler) leaveRequestHandler = null
  }
}

/**
 * 请求守卫拦截一次程序化离开（如沉浸写作「返回」）。
 * @returns true 表示守卫已接管（已弹窗或已导航）；false 表示当前无脏数据或守卫不可用，调用方按原逻辑继续。
 */
export function requestGuardedLeave(targetHref: string): boolean {
  if (!leaveRequestHandler) return false
  try {
    return leaveRequestHandler(targetHref)
  } catch {
    return false
  }
}

let leavePromptOpen = false
const promptListeners = new Set<(open: boolean) => void>()

export function isLeavePromptOpen(): boolean {
  return leavePromptOpen
}

export function setLeavePromptOpen(open: boolean): void {
  if (leavePromptOpen === open) return
  leavePromptOpen = open
  for (const listener of Array.from(promptListeners)) {
    try {
      listener(open)
    } catch {
      // 忽略监听方异常，避免影响守卫状态
    }
  }
}

export function subscribeLeavePrompt(listener: (open: boolean) => void): () => void {
  promptListeners.add(listener)
  return () => {
    promptListeners.delete(listener)
  }
}
