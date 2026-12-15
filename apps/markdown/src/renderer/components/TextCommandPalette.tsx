import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { useI18n } from '../i18n/locale'

export type TextPaletteCommandId =
  | 'save'
  | 'save-as'
  | 'find'
  | 'replace'
  | 'goto'
  | 'word-wrap'
  | 'whitespace'
  | 'minimap'
  | 'settings'
  | 'undo'
  | 'redo'
  | 'select-all'
  | 'add-cursor-above'
  | 'add-cursor-below'
  | 'select-next'
  | 'select-all-matches'
  | 'simplify-selection'
  | 'duplicate-line'
  | 'delete-line'
  | 'move-line-up'
  | 'move-line-down'
  | 'uppercase'
  | 'lowercase'
  | 'sort-asc'
  | 'sort-desc'
  | 'dedupe'
  | 'zoom-in'
  | 'zoom-out'
  | 'zoom-reset'

const ORDER: readonly TextPaletteCommandId[] = [
  'save',
  'save-as',
  'find',
  'replace',
  'goto',
  'undo',
  'redo',
  'select-all',
  'add-cursor-above',
  'add-cursor-below',
  'select-next',
  'select-all-matches',
  'simplify-selection',
  'duplicate-line',
  'delete-line',
  'move-line-up',
  'move-line-down',
  'uppercase',
  'lowercase',
  'sort-asc',
  'sort-desc',
  'dedupe',
  'word-wrap',
  'whitespace',
  'minimap',
  'zoom-in',
  'zoom-out',
  'zoom-reset',
  'settings',
]

const LABELS: Record<'zh' | 'en', Record<TextPaletteCommandId, string>> = {
  zh: {
    save: '保存',
    'save-as': '另存为',
    find: '查找',
    replace: '替换',
    goto: '转到行',
    'word-wrap': '切换自动换行',
    whitespace: '切换空白字符显示',
    minimap: '切换缩略图',
    settings: '编辑器设置',
    undo: '撤销',
    redo: '重做',
    'select-all': '全选',
    'add-cursor-above': '在上方添加光标',
    'add-cursor-below': '在下方添加光标',
    'select-next': '选择下一个匹配项',
    'select-all-matches': '选择所有匹配项',
    'simplify-selection': '收起多光标',
    'duplicate-line': '复制当前行',
    'delete-line': '删除当前行',
    'move-line-up': '上移当前行',
    'move-line-down': '下移当前行',
    uppercase: '转为大写',
    lowercase: '转为小写',
    'sort-asc': '升序排序',
    'sort-desc': '降序排序',
    dedupe: '删除重复行',
    'zoom-in': '增大字号',
    'zoom-out': '减小字号',
    'zoom-reset': '重置字号',
  },
  en: {
    save: 'Save',
    'save-as': 'Save As',
    find: 'Find',
    replace: 'Replace',
    goto: 'Go to Line',
    'word-wrap': 'Toggle Word Wrap',
    whitespace: 'Toggle Whitespace',
    minimap: 'Toggle Minimap',
    settings: 'Editor Settings',
    undo: 'Undo',
    redo: 'Redo',
    'select-all': 'Select All',
    'add-cursor-above': 'Add Cursor Above',
    'add-cursor-below': 'Add Cursor Below',
    'select-next': 'Select Next Occurrence',
    'select-all-matches': 'Select All Occurrences',
    'simplify-selection': 'Collapse Multiple Cursors',
    'duplicate-line': 'Duplicate Line',
    'delete-line': 'Delete Line',
    'move-line-up': 'Move Line Up',
    'move-line-down': 'Move Line Down',
    uppercase: 'Uppercase',
    lowercase: 'Lowercase',
    'sort-asc': 'Sort Lines Ascending',
    'sort-desc': 'Sort Lines Descending',
    dedupe: 'Remove Duplicate Lines',
    'zoom-in': 'Increase Font Size',
    'zoom-out': 'Decrease Font Size',
    'zoom-reset': 'Reset Font Size',
  },
}

const TEXT = {
  zh: { title: '命令面板', placeholder: '输入命令…', empty: '没有匹配的命令' },
  en: { title: 'Command Palette', placeholder: 'Type a command…', empty: 'No matching commands' },
}

function shortcuts(): Partial<Record<TextPaletteCommandId, string>> {
  const mac = navigator.platform.toLowerCase().includes('mac')
  const mod = mac ? '⌘' : 'Ctrl'
  const alt = mac ? '⌥' : 'Alt'
  const shift = mac ? '⇧' : 'Shift'
  const join = (parts: string[]) => parts.join(mac ? '' : '+')
  return {
    save: join([mod, 'S']),
    'save-as': join([shift, mod, 'S']),
    find: join([mod, 'F']),
    replace: mac ? '⌃H' : 'Ctrl+H',
    goto: join([mod, 'G']),
    undo: join([mod, 'Z']),
    redo: join([shift, mod, 'Z']),
    'select-all': join([mod, 'A']),
    'add-cursor-above': join([mod, alt, '↑']),
    'add-cursor-below': join([mod, alt, '↓']),
    'select-next': join([mod, 'D']),
    'select-all-matches': join([shift, mod, 'L']),
    'simplify-selection': 'Esc',
    'duplicate-line': join([shift, mod, 'D']),
    'delete-line': join([shift, mod, 'K']),
    'move-line-up': join([alt, '↑']),
    'move-line-down': join([alt, '↓']),
    'zoom-in': join([mod, '+']),
    'zoom-out': join([mod, '−']),
    'zoom-reset': join([mod, '0']),
  }
}

interface Props {
  commands: Partial<Record<TextPaletteCommandId, () => void>>
  onClose: () => void
}

/** Quick command launcher for the Text tab (Cmd/Ctrl+Shift+P). */
export function TextCommandPalette({ commands, onClose }: Props) {
  const { lang } = useI18n()
  const chinese = lang === 'zh' || lang === 'zh-TW'
  const labels = chinese ? LABELS.zh : LABELS.en
  const text = chinese ? TEXT.zh : TEXT.en
  const keys = useMemo(() => shortcuts(), [])
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const available = useMemo(
    () => ORDER.filter((id) => Boolean(commands[id])),
    [commands],
  )
  const list = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return available
    return available.filter(
      (id) => labels[id].toLowerCase().includes(needle) || id.includes(needle),
    )
  }, [available, labels, query])

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    setActive((index) => Math.min(index, Math.max(0, list.length - 1)))
  }, [list.length])

  const run = (id: TextPaletteCommandId) => {
    commands[id]?.()
    onClose()
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose()
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (list.length > 0) setActive((index) => (index + 1) % list.length)
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (list.length > 0) setActive((index) => (index - 1 + list.length) % list.length)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      const id = list[active]
      if (id) run(id)
    }
  }

  return (
    <div
      className="text-settings-backdrop text-palette-backdrop"
      role="presentation"
      onMouseDown={onClose}
    >
      <div
        className="text-palette"
        role="dialog"
        aria-modal="true"
        aria-label={text.title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <input
          ref={inputRef}
          className="text-palette-input"
          value={query}
          placeholder={text.placeholder}
          aria-label={text.title}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <div className="text-palette-list" role="listbox" aria-label={text.title}>
          {list.length === 0 ? (
            <div className="text-palette-empty">{text.empty}</div>
          ) : (
            list.map((id, index) => (
              <button
                key={id}
                type="button"
                role="option"
                aria-selected={index === active}
                className={`text-palette-item${index === active ? ' active' : ''}`}
                onMouseEnter={() => setActive(index)}
                onClick={() => run(id)}
              >
                <span>{labels[id]}</span>
                {keys[id] && <kbd>{keys[id]}</kbd>}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
