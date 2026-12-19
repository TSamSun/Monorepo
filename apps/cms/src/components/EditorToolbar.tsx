'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'

export type BlockStyle = 'paragraph' | 'h1' | 'h2' | 'h3'

export interface EditorToolbarState {
  blockStyle: BlockStyle
  bold?: boolean
  italic?: boolean
  code?: boolean
  link?: boolean
  quote?: boolean
  bulletList?: boolean
  orderedList?: boolean
  underline?: boolean
  strikethrough?: boolean
  subscript?: boolean
  superscript?: boolean
  checklist?: boolean
}

export interface ExtraMenuItem {
  key: string
  label: string
  hint?: string
  icon?: React.ReactNode
  active?: boolean
  disabled?: boolean
  onSelect: () => void
}

export interface SelectionRect {
  top: number
  bottom: number
  left: number
  right: number
  width: number
  height: number
}

interface IconProps {
  size?: number
}

const svgProps = (size = 16) => ({
  width: size,
  height: size,
  viewBox: '0 0 20 20',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
})

export const BoldIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M6 4.5h4.4a2.7 2.7 0 0 1 0 5.4H6z" />
    <path d="M6 9.9h5.2a2.8 2.8 0 0 1 0 5.6H6z" />
  </svg>
)
export const ItalicIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M9 4.5h5M6 15.5h5M11.5 4.5l-3 11" />
  </svg>
)
export const LinkIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M8.4 11.6 11.6 8.4" />
    <path d="M9.6 6.6 11 5.2a3 3 0 0 1 4.2 4.2l-1.4 1.4" />
    <path d="M10.4 13.4 9 14.8a3 3 0 0 1-4.2-4.2l1.4-1.4" />
  </svg>
)
export const QuoteIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M4.5 5.5h4v4.8H6.2c0 1.6-.7 2.8-2 3.7" />
    <path d="M11.5 5.5h4v4.8h-2.3c0 1.6-.7 2.8-2 3.7" />
  </svg>
)
export const CodeIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="m7 6-4 4 4 4M13 6l4 4-4 4" />
  </svg>
)
export const BulletListIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M8 5h8.5M8 10h8.5M8 15h8.5" />
    <circle cx="4" cy="5" r="1.15" fill="currentColor" stroke="none" />
    <circle cx="4" cy="10" r="1.15" fill="currentColor" stroke="none" />
    <circle cx="4" cy="15" r="1.15" fill="currentColor" stroke="none" />
  </svg>
)
export const OrderedListIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M8 5h8.5M8 10h8.5M8 15h8.5" />
    <path d="M3.2 4.2h1v3.2M3.1 7.4h1.8M3 10.1c.1-.6.6-1 1.2-1 .7 0 1.2.5 1.2 1.1 0 .5-.3.9-.9 1.4L3 13h2.4M3.1 14.5h1.5c.6 0 1 .4 1 .8s-.4.8-1 .8H3.1M3.1 16.1h1.7" />
  </svg>
)
export const PlusIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M10 4.5v11M4.5 10h11" />
  </svg>
)
export const MoreIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <circle cx="4.5" cy="10" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="10" cy="10" r="1.4" fill="currentColor" stroke="none" />
    <circle cx="15.5" cy="10" r="1.4" fill="currentColor" stroke="none" />
  </svg>
)
export const ImageIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <rect x="3" y="4" width="14" height="12" rx="2" />
    <circle cx="7.4" cy="8.4" r="1.3" />
    <path d="m4 14 3.8-3 2.8 2 1.9-1.4 3.5 2.4" />
  </svg>
)
export const SvgIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <rect x="3" y="4" width="14" height="12" rx="2" />
    <path d="m8 8-2 2 2 2M12 8l2 2-2 2" />
  </svg>
)
export const ImportIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M10 3.5v8.5M6.8 8.8 10 12l3.2-3.2" />
    <path d="M4 13.5v2a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-2" />
  </svg>
)
export const TableIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <rect x="3" y="4" width="14" height="12" rx="2" />
    <path d="M3 8h14M3 12h14M8 4v12M13 4v12" />
  </svg>
)
export const SparklesIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="m9.5 3.5 1.3 3.4 3.4 1.3-3.4 1.3-1.3 3.4-1.3-3.4L4.8 8.2l3.4-1.3z" />
    <path d="m15.2 12 .8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
  </svg>
)
export const EyeIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M2.5 10s2.8-4.5 7.5-4.5S17.5 10 17.5 10s-2.8 4.5-7.5 4.5S2.5 10 2.5 10z" />
    <circle cx="10" cy="10" r="2.2" />
  </svg>
)
export const CodeBlockIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <rect x="3" y="4" width="14" height="12" rx="2" />
    <path d="m6.5 8 2.5 2-2.5 2M11 12.5h3" />
  </svg>
)
export const FormatIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M4 5.5h12M4 10h8.5M4 14.5h10" />
  </svg>
)
export const UnderlineIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M6 4.5v5a4 4 0 0 0 8 0v-5M5 16h10" />
  </svg>
)
export const StrikethroughIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M4.5 10h11M7 6.5c.4-1.2 1.6-2 3-2 1.8 0 3.1.9 3.4 2.3M7.2 13.2c.4 1.2 1.6 2 3.1 2 1.8 0 3.2-1 3.2-2.3 0-.8-.5-1.4-1.4-1.9" />
  </svg>
)
export const CheckListIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M8 5h8.5M8 10h8.5M8 15h8.5M3 5.2l1.2 1.2L6.4 4M3 10.2l1.2 1.2L6.4 9M3 15.2l1.2 1.2L6.4 14" />
  </svg>
)
export const SuperscriptIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="m3.5 7 5 7M8.5 7l-5 7" />
    <path d="M12 6.2c.2-.8.8-1.2 1.6-1.2.9 0 1.5.5 1.5 1.2 0 .5-.3.9-1 1.4l-2.1 1.5h3.2" />
  </svg>
)
export const SubscriptIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="m3.5 4.5 5 7M8.5 4.5l-5 7" />
    <path d="M12 13.8c.2-.8.8-1.2 1.6-1.2.9 0 1.5.5 1.5 1.2 0 .5-.3.9-1 1.4l-2.1 1.5h3.2" />
  </svg>
)
export const HorizontalRuleIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M3.5 10h13" />
    <path d="M5 5.5h10M5 14.5h10" opacity="0.45" />
  </svg>
)
export const AlignLeftIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M3.5 5.5h13M3.5 10h8.5M3.5 14.5h11" />
  </svg>
)
export const AlignCenterIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M3.5 5.5h13M6 10h8M4.5 14.5h11" />
  </svg>
)
export const AlignRightIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M3.5 5.5h13M8 10h8.5M5.5 14.5h11" />
  </svg>
)
export const OutdentIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M3 5.5h14M3 10h14M3 14.5h14" opacity="0.4" />
    <path d="M8.5 7.2 6 10l2.5 2.8" />
  </svg>
)
export const IndentIcon: React.FC<IconProps> = ({ size }) => (
  <svg {...svgProps(size)}>
    <path d="M3 5.5h14M3 10h14M3 14.5h14" opacity="0.4" />
    <path d="M6 7.2 8.5 10 6 12.8" />
  </svg>
)

interface ToolbarButtonProps {
  label: string
  title?: string
  active?: boolean
  disabled?: boolean
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void
  children: React.ReactNode
  className?: string
}

const ToolbarButton: React.FC<ToolbarButtonProps> = ({
  label,
  title,
  active,
  disabled,
  onClick,
  children,
  className,
}) => (
  <button
    type="button"
    className={`editor-toolbar__btn${active ? ' is-active' : ''}${className ? ` ${className}` : ''}`}
    aria-label={label}
    aria-pressed={active === undefined ? undefined : active}
    title={title || label}
    disabled={disabled}
    onMouseDown={(event) => event.preventDefault()}
    onClick={onClick}
  >
    {children}
  </button>
)

interface MenuItemProps {
  icon?: React.ReactNode
  label: string
  hint?: string
  active?: boolean
  disabled?: boolean
  onSelect: (event: React.MouseEvent<HTMLButtonElement>) => void
}

const MenuItem: React.FC<MenuItemProps> = ({ icon, label, hint, active, disabled, onSelect }) => (
  <button
    type="button"
    role="menuitem"
    className={`editor-toolbar__menu-item${active ? ' is-active' : ''}`}
    disabled={disabled}
    onMouseDown={(event) => event.preventDefault()}
    onClick={(event) => {
      if (!disabled) onSelect(event)
    }}
  >
    {icon && <span className="editor-toolbar__menu-icon">{icon}</span>}
    <span className="editor-toolbar__menu-label">{label}</span>
    {hint && <small>{hint}</small>}
  </button>
)

export interface EditorToolbarProps {
  variant: 'markdown' | 'lexical'
  state: EditorToolbarState
  onBlockStyle: (style: BlockStyle) => void
  onBold: () => void
  onItalic: () => void
  onLink: () => void
  onQuote: () => void
  onInlineCode: () => void
  onBulletList: () => void
  onOrderedList: () => void
  onInsertImage: () => void
  onImportMarkdown?: () => void
  onInsertSvg: () => void
  onInsertTable?: () => void
  tableDisabledHint?: string
  onAiFigure: (anchorRect: DOMRect) => void
  aiFigureDisabled?: boolean
  aiFigureTitle?: string
  onCodeBlock?: () => void
  onPreview: () => void
  previewLabel?: string
  previewActive?: boolean
  previewLoading?: boolean
  moreExtraItems?: ExtraMenuItem[]
}

export const EditorToolbar: React.FC<EditorToolbarProps> = ({
  variant,
  state,
  onBlockStyle,
  onBold,
  onItalic,
  onLink,
  onQuote,
  onInlineCode,
  onBulletList,
  onOrderedList,
  onInsertImage,
  onImportMarkdown,
  onInsertSvg,
  onInsertTable,
  tableDisabledHint,
  onAiFigure,
  aiFigureDisabled,
  aiFigureTitle,
  onCodeBlock,
  onPreview,
  previewLabel,
  previewActive,
  previewLoading,
  moreExtraItems = [],
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [insertOpen, setInsertOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [formatOpen, setFormatOpen] = useState(false)
  const anyMenuOpen = insertOpen || moreOpen || formatOpen

  const closeMenus = () => {
    setInsertOpen(false)
    setMoreOpen(false)
    setFormatOpen(false)
  }

  useEffect(() => {
    if (!anyMenuOpen) return
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (target && rootRef.current?.contains(target)) return
      closeMenus()
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenus()
    }
    document.addEventListener('mousedown', handleMouseDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleMouseDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [anyMenuOpen])

  const run = (action: () => void) => {
    closeMenus()
    action()
  }

  const blockSelect = (className?: string) => (
    <select
      className={`editor-toolbar__select${className ? ` ${className}` : ''}`}
      aria-label="段落样式"
      title="段落样式"
      value={state.blockStyle}
      onChange={(event) => {
        const next = event.target.value as BlockStyle
        closeMenus()
        onBlockStyle(next)
      }}
    >
      <option value="paragraph">正文</option>
      <option value="h1">H1</option>
      <option value="h2">H2</option>
      <option value="h3">H3</option>
    </select>
  )

  const formatButtons = (withLabels = false) => (
    <>
      <ToolbarButton label="粗体" title="粗体" active={state.bold} onClick={onBold}>
        <BoldIcon />
        {withLabels && <span className="editor-toolbar__menu-btn-label">粗体</span>}
      </ToolbarButton>
      <ToolbarButton label="斜体" title="斜体" active={state.italic} onClick={onItalic}>
        <ItalicIcon />
        {withLabels && <span className="editor-toolbar__menu-btn-label">斜体</span>}
      </ToolbarButton>
      <ToolbarButton label="链接" title="插入链接" active={state.link} onClick={onLink}>
        <LinkIcon />
        {withLabels && <span className="editor-toolbar__menu-btn-label">链接</span>}
      </ToolbarButton>
      <ToolbarButton label="引用" title="引用块" active={state.quote} onClick={onQuote}>
        <QuoteIcon />
        {withLabels && <span className="editor-toolbar__menu-btn-label">引用</span>}
      </ToolbarButton>
      <ToolbarButton label="行内代码" title="行内代码" active={state.code} onClick={onInlineCode}>
        <CodeIcon />
        {withLabels && <span className="editor-toolbar__menu-btn-label">行内代码</span>}
      </ToolbarButton>
      <ToolbarButton
        label="无序列表"
        title="无序列表"
        active={state.bulletList}
        onClick={onBulletList}
      >
        <BulletListIcon />
        {withLabels && <span className="editor-toolbar__menu-btn-label">无序列表</span>}
      </ToolbarButton>
      <ToolbarButton
        label="有序列表"
        title="有序列表"
        active={state.orderedList}
        onClick={onOrderedList}
      >
        <OrderedListIcon />
        {withLabels && <span className="editor-toolbar__menu-btn-label">有序列表</span>}
      </ToolbarButton>
    </>
  )

  return (
    <div
      ref={rootRef}
      className={`editor-toolbar is-${variant}`}
      role="toolbar"
      aria-label={variant === 'markdown' ? 'Markdown 工具栏' : 'Lexical 工具栏'}
    >
      <div className="editor-toolbar__desktop-format">
        {blockSelect()}
        <span className="editor-toolbar__divider" aria-hidden="true" />
        <div className="editor-toolbar__group">
          <ToolbarButton label="粗体" title="粗体" active={state.bold} onClick={onBold}>
            <BoldIcon />
          </ToolbarButton>
          <ToolbarButton label="斜体" title="斜体" active={state.italic} onClick={onItalic}>
            <ItalicIcon />
          </ToolbarButton>
          <ToolbarButton label="链接" title="插入链接" active={state.link} onClick={onLink}>
            <LinkIcon />
          </ToolbarButton>
          <ToolbarButton
            label="行内代码"
            title="行内代码"
            active={state.code}
            onClick={onInlineCode}
          >
            <CodeIcon />
          </ToolbarButton>
        </div>
        <span className="editor-toolbar__divider" aria-hidden="true" />
        <div className="editor-toolbar__group">
          <ToolbarButton label="引用" title="引用块" active={state.quote} onClick={onQuote}>
            <QuoteIcon />
          </ToolbarButton>
          <ToolbarButton
            label="无序列表"
            title="无序列表"
            active={state.bulletList}
            onClick={onBulletList}
          >
            <BulletListIcon />
          </ToolbarButton>
          <ToolbarButton
            label="有序列表"
            title="有序列表"
            active={state.orderedList}
            onClick={onOrderedList}
          >
            <OrderedListIcon />
          </ToolbarButton>
        </div>
      </div>

      <div className="editor-toolbar__menu-wrap editor-toolbar__mobile-format-wrap">
        <ToolbarButton
          label="格式"
          title="格式"
          className="editor-toolbar__mobile-trigger"
          active={formatOpen}
          onClick={() => {
            setInsertOpen(false)
            setMoreOpen(false)
            setFormatOpen((value) => !value)
          }}
        >
          <FormatIcon />
          <span className="editor-toolbar__label-mobile">格式</span>
        </ToolbarButton>
        {formatOpen && (
          <div className="editor-toolbar__menu editor-toolbar__format-menu" role="menu" aria-label="格式">
            <label className="editor-toolbar__format-select-row">
              <span>段落样式</span>
              {blockSelect()}
            </label>
            <div className="editor-toolbar__format-grid">{formatButtons(true)}</div>
          </div>
        )}
      </div>

      <span className="editor-toolbar__spacer" />

      <div className="editor-toolbar__menu-wrap">
        <ToolbarButton
          label="插入"
          title="插入"
          active={insertOpen}
          onClick={() => {
            setMoreOpen(false)
            setFormatOpen(false)
            setInsertOpen((value) => !value)
          }}
        >
          <PlusIcon />
          <span className="editor-toolbar__label-mobile">插入</span>
        </ToolbarButton>
        {insertOpen && (
          <div className="editor-toolbar__menu" role="menu" aria-label="插入">
            <MenuItem
              icon={<ImageIcon />}
              label="插入图片"
              hint="媒体库 / 图库"
              onSelect={() => run(onInsertImage)}
            />
            {onImportMarkdown && (
              <MenuItem
                icon={<ImportIcon />}
                label="导入 Markdown"
                hint=".md / 文件夹 / ZIP"
                onSelect={() => run(onImportMarkdown)}
              />
            )}
            <MenuItem
              icon={<SvgIcon />}
              label="SVG 转 PNG"
              hint="清洗并转换"
              onSelect={() => run(onInsertSvg)}
            />
            <MenuItem
              icon={<TableIcon />}
              label="表格"
              hint={onInsertTable ? '3×3' : tableDisabledHint || '当前编辑器不支持'}
              disabled={!onInsertTable}
              onSelect={() => {
                if (onInsertTable) run(onInsertTable)
              }}
            />
            <MenuItem
              icon={<SparklesIcon />}
              label="AI 配图"
              hint={aiFigureDisabled ? '先选中文字' : '根据选中文字生成'}
              disabled={aiFigureDisabled}
              onSelect={(event) => {
                if (aiFigureDisabled) return
                const rect = event.currentTarget.getBoundingClientRect()
                run(() => onAiFigure(rect))
              }}
            />
          </div>
        )}
      </div>

      <div className="editor-toolbar__menu-wrap">
        <ToolbarButton
          label="更多"
          title="更多"
          active={moreOpen}
          onClick={() => {
            setInsertOpen(false)
            setFormatOpen(false)
            setMoreOpen((value) => !value)
          }}
        >
          <MoreIcon />
          <span className="editor-toolbar__label-mobile">更多</span>
        </ToolbarButton>
        {moreOpen && (
          <div className="editor-toolbar__menu is-right" role="menu" aria-label="更多">
            {onCodeBlock && (
              <MenuItem
                icon={<CodeBlockIcon />}
                label="代码块"
                onSelect={() => run(onCodeBlock)}
              />
            )}
            {moreExtraItems.map((item) => (
              <MenuItem
                key={item.key}
                icon={item.icon}
                label={item.label}
                hint={item.hint}
                active={item.active}
                disabled={item.disabled}
                onSelect={() => run(item.onSelect)}
              />
            ))}
            <div className="editor-toolbar__menu-divider" aria-hidden="true" />
            <MenuItem
              icon={<EyeIcon />}
              label={previewLabel || '预览'}
              hint={previewActive ? '点击关闭' : undefined}
              active={previewActive}
              disabled={previewLoading}
              onSelect={() => run(onPreview)}
            />
          </div>
        )}
      </div>
    </div>
  )
}

export interface EditorSelectionToolbarProps {
  rect: SelectionRect
  state: {
    bold?: boolean
    italic?: boolean
    code?: boolean
    link?: boolean
  }
  onBold: () => void
  onItalic: () => void
  onCode: () => void
  onLink: () => void
  onAiFigure: (anchorRect: DOMRect) => void
  aiFigureDisabled?: boolean
  aiFigureTitle?: string
}

export const EditorSelectionToolbar: React.FC<EditorSelectionToolbarProps> = ({
  rect,
  state,
  onBold,
  onItalic,
  onCode,
  onLink,
  onAiFigure,
  aiFigureDisabled,
  aiFigureTitle,
}) => {
  const style = useMemo<React.CSSProperties>(() => {
    if (typeof window === 'undefined') return { position: 'fixed', top: 0, left: 0 }
    const width = 178
    const height = 38
    const gap = 10
    const above = rect.top - height - gap
    const top = above >= 8 ? above : Math.min(rect.bottom + gap, window.innerHeight - height - 8)
    const left = Math.min(
      Math.max(8, rect.left + rect.width / 2 - width / 2),
      Math.max(8, window.innerWidth - width - 8),
    )
    return { position: 'fixed', top, left, width }
  }, [rect])

  return (
    <div
      className="editor-selection-toolbar"
      style={style}
      role="toolbar"
      aria-label="选中文字工具条"
      onMouseDown={(event) => event.preventDefault()}
    >
      <ToolbarButton label="粗体" title="粗体" active={state.bold} onClick={onBold}>
        <BoldIcon size={15} />
      </ToolbarButton>
      <ToolbarButton label="斜体" title="斜体" active={state.italic} onClick={onItalic}>
        <ItalicIcon size={15} />
      </ToolbarButton>
      <ToolbarButton label="行内代码" title="行内代码" active={state.code} onClick={onCode}>
        <CodeIcon size={15} />
      </ToolbarButton>
      <ToolbarButton label="链接" title="插入链接" active={state.link} onClick={onLink}>
        <LinkIcon size={15} />
      </ToolbarButton>
      <span className="editor-selection-toolbar__divider" aria-hidden="true" />
      <ToolbarButton
        label="AI 配图"
        title={aiFigureDisabled ? aiFigureTitle || '请先选中文字' : aiFigureTitle || 'AI 配图'}
        className="is-ai"
        disabled={aiFigureDisabled}
        onClick={(event) => onAiFigure(event.currentTarget.getBoundingClientRect())}
      >
        <SparklesIcon size={15} />
      </ToolbarButton>
    </div>
  )
}
