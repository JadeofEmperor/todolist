import { useState, useEffect, useRef, useCallback } from 'react'
import './App.css'

const DEFAULT_PROJECT = { id: 'all', name: '所有任务', icon: '📋', color: '#8b5cf6', builtin: true }
const UNASSIGNED_KEY = '__unassigned__'

const PRIORITIES = {
  high: { label: '高', color: '#ef4444', icon: '🔴', weight: 0 },
  medium: { label: '中', color: '#f59e0b', icon: '🟡', weight: 1 },
  low: { label: '低', color: '#10b981', icon: '🟢', weight: 2 },
}

function normalizeTodos(arr) {
  if (!Array.isArray(arr)) return []
  return arr
    .map((t, idx) => ({
      id: t?.id ?? `${Date.now()}-${idx}`,
      title: String(t?.title ?? t?.text ?? '').trim(),
      description: typeof t?.description === 'string' ? t.description : '',
      completed: Boolean(t?.completed),
      pinned: Boolean(t?.pinned),
      createdAt: t?.createdAt || new Date().toISOString(),
      updatedAt: t?.updatedAt || null,
      projectId: t?.projectId && t.projectId !== 'all' ? String(t.projectId) : null,
      dueDate: t?.dueDate || null,
      priority: PRIORITIES[t?.priority] ? t.priority : 'medium',
    }))
    .filter(t => t.title)
}

function migrateTodos(raw) {
  if (!raw) return []
  try {
    return normalizeTodos(JSON.parse(raw))
  } catch {
    return []
  }
}

function normalizeProjects(raw) {
  if (!Array.isArray(raw)) return [DEFAULT_PROJECT]
  const custom = raw
    .filter(p => p && p.id && p.id !== 'all')
    .map(p => ({
      id: String(p.id),
      name: String(p.name || '未命名项目'),
      icon: p.icon || '📁',
      color: p.color || '#8b5cf6',
      builtin: false,
    }))
  return [DEFAULT_PROJECT, ...custom]
}

function startOfToday() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

function parseDate(str) {
  if (!str) return null
  const [y, m, d] = str.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function daysBetween(dateStr) {
  const target = parseDate(dateStr)
  if (!target) return null
  target.setHours(0, 0, 0, 0)
  const today = startOfToday()
  return Math.round((target - today) / 86400000)
}

function App() {
  const [todos, setTodos] = useState(() => {
    const saved = localStorage.getItem('todolist_v3')
    if (saved) {
      try { return normalizeTodos(JSON.parse(saved)) } catch { /* fallthrough */ }
    }
    return migrateTodos(localStorage.getItem('todolist_v2'))
  })
  const [projects, setProjects] = useState(() => {
    const saved = localStorage.getItem('todolist_projects')
    if (saved) {
      try { return normalizeProjects(JSON.parse(saved)) } catch { /* fallthrough */ }
    }
    return [DEFAULT_PROJECT]
  })
  const [currentProject, setCurrentProject] = useState('all')
  const [hiddenProjectsInAll, setHiddenProjectsInAll] = useState(() => {
    const saved = localStorage.getItem('todolist_hidden_in_all')
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        return Array.isArray(parsed) ? parsed : []
      } catch { /* fallthrough */ }
    }
    return []
  })

  const [input, setInput] = useState('')
  const [inputDescription, setInputDescription] = useState('')
  const [inputDueDate, setInputDueDate] = useState('')
  const [inputPriority, setInputPriority] = useState('medium')
  const [inputProjectId, setInputProjectId] = useState('')
  const [showInputOptions, setShowInputOptions] = useState(false)

  const [filter, setFilter] = useState('all')
  const [sortBy, setSortBy] = useState('created')
  const [expandedDescriptions, setExpandedDescriptions] = useState({})

  const [editingId, setEditingId] = useState(null)
  const [editingTitle, setEditingTitle] = useState('')
  const [editingDescription, setEditingDescription] = useState('')
  const [editingDueDate, setEditingDueDate] = useState('')
  const [editingPriority, setEditingPriority] = useState('medium')
  const [editingTodoProjectId, setEditingTodoProjectId] = useState('')

  const [showNewProject, setShowNewProject] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  const [newProjectColor, setNewProjectColor] = useState('#8b5cf6')
  const [editingProjectId, setEditingProjectId] = useState(null)
  const [editingProjectName, setEditingProjectName] = useState('')

  const [theme, setTheme] = useState(() => localStorage.getItem('todolist_theme') || 'auto')
  const [now, setNow] = useState(Date.now())
  const [syncStatus, setSyncStatus] = useState('connecting') // 'connecting' | 'connected' | 'offline'

  const [showAiModal, setShowAiModal] = useState(false)
  const [aiJsonInput, setAiJsonInput] = useState('')
  const [aiImportMode, setAiImportMode] = useState('merge') // 'merge' | 'replace'
  const [aiImportError, setAiImportError] = useState('')

  const fileInputRef = useRef(null)
  const hydratedRef = useRef(false)
  const skipNextSaveRef = useRef(false)
  const isSavingRef = useRef(false)
  const lastFileMtimeRef = useRef(null)
  const todosRef = useRef(todos)
  const projectsRef = useRef(projects)

  useEffect(() => {
    todosRef.current = todos
  }, [todos])

  useEffect(() => {
    projectsRef.current = projects
  }, [projects])

  const savePlanToServer = useCallback(async (nextProjects, nextTodos) => {
    isSavingRef.current = true
    try {
      const res = await fetch('/api/plan', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ projects: nextProjects, todos: nextTodos }),
      })
      if (!res.ok) throw new Error('Failed to save')
      const data = await res.json()
      lastFileMtimeRef.current = data.fileMtime ?? null
      setSyncStatus('connected')
    } catch {
      setSyncStatus('offline')
    } finally {
      isSavingRef.current = false
    }
  }, [])

  const fetchPlanFromServer = useCallback(async (isInitial = false) => {
    if (isSavingRef.current) return
    try {
      const res = await fetch('/api/plan', { cache: 'no-store' })
      if (!res.ok) throw new Error('API unavailable')
      const data = await res.json()
      setSyncStatus('connected')

      if (isInitial) {
        const serverHasData = (data.todos?.length || 0) > 0 || (data.projects?.length || 0) > 1
        const localHasData = todosRef.current.length > 0 || projectsRef.current.length > 1

        if (!serverHasData && localHasData) {
          await savePlanToServer(projectsRef.current, todosRef.current)
          hydratedRef.current = true
          return
        }
      }

      if (data.fileMtime !== lastFileMtimeRef.current) {
        lastFileMtimeRef.current = data.fileMtime ?? null
        skipNextSaveRef.current = true
        setProjects(normalizeProjects(data.projects))
        setTodos(normalizeTodos(data.todos))
      }
      hydratedRef.current = true
    } catch {
      setSyncStatus('offline')
      hydratedRef.current = true
    }
  }, [savePlanToServer])

  useEffect(() => {
    fetchPlanFromServer(true)
    const poll = setInterval(() => fetchPlanFromServer(false), 2500)
    const onFocus = () => fetchPlanFromServer(false)
    window.addEventListener('focus', onFocus)
    return () => {
      clearInterval(poll)
      window.removeEventListener('focus', onFocus)
    }
  }, [fetchPlanFromServer])

  useEffect(() => {
    localStorage.setItem('todolist_v3', JSON.stringify(todos))
    localStorage.setItem('todolist_projects', JSON.stringify(projects))

    if (!hydratedRef.current) return
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false
      return
    }

    const timer = setTimeout(() => {
      savePlanToServer(projects, todos)
    }, 300)
    return () => clearTimeout(timer)
  }, [todos, projects, savePlanToServer])

  useEffect(() => {
    localStorage.setItem('todolist_hidden_in_all', JSON.stringify(hiddenProjectsInAll))
  }, [hiddenProjectsInAll])

  useEffect(() => {
    localStorage.setItem('todolist_theme', theme)
    const root = document.documentElement
    if (theme === 'auto') {
      root.removeAttribute('data-theme')
    } else {
      root.setAttribute('data-theme', theme)
    }
  }, [theme])

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])

  const addTodo = () => {
    const trimmed = input.trim()
    if (!trimmed) return
    const targetProjectId = currentProject === 'all'
      ? (inputProjectId || null)
      : currentProject
    setTodos([
      ...todos,
      {
        id: Date.now(),
        title: trimmed,
        description: inputDescription.trim(),
        completed: false,
        pinned: false,
        createdAt: new Date().toISOString(),
        updatedAt: null,
        projectId: targetProjectId,
        dueDate: inputDueDate || null,
        priority: inputPriority,
      },
    ])
    setInput('')
    setInputDescription('')
    setInputDueDate('')
    setInputPriority('medium')
    setInputProjectId('')
    setShowInputOptions(false)
  }

  const toggleTodo = (id) => {
    setTodos(todos.map(t => t.id === id ? { ...t, completed: !t.completed, updatedAt: new Date().toISOString() } : t))
  }

  const togglePin = (id) => {
    setTodos(todos.map(t => t.id === id ? { ...t, pinned: !t.pinned, updatedAt: new Date().toISOString() } : t))
  }

  const deleteTodo = (id) => {
    setTodos(todos.filter(t => t.id !== id))
  }

  const startEditing = (todo) => {
    setEditingId(todo.id)
    setEditingTitle(todo.title)
    setEditingDescription(todo.description || '')
    setEditingDueDate(todo.dueDate || '')
    setEditingPriority(todo.priority || 'medium')
    setEditingTodoProjectId(todo.projectId || '')
  }

  const saveEdit = () => {
    const trimmed = editingTitle.trim()
    if (!trimmed) {
      setEditingId(null)
      return
    }
    setTodos(todos.map(t => t.id === editingId ? {
      ...t,
      title: trimmed,
      description: editingDescription.trim(),
      dueDate: editingDueDate || null,
      priority: editingPriority,
      projectId: editingTodoProjectId || null,
      updatedAt: new Date().toISOString(),
    } : t))
    setEditingId(null)
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditingTitle('')
    setEditingDescription('')
  }

  const clearCompleted = () => {
    setTodos(todos.filter(t => !t.completed))
  }

  const addProject = () => {
    const trimmed = newProjectName.trim()
    if (!trimmed) return
    setProjects([
      ...projects,
      { id: Date.now().toString(), name: trimmed, color: newProjectColor, icon: '📁', builtin: false },
    ])
    setNewProjectName('')
    setShowNewProject(false)
  }

  const deleteProject = (id) => {
    setProjects(projects.filter(p => p.id !== id))
    setTodos(todos.map(t => t.projectId === id ? { ...t, projectId: null } : t))
    setHiddenProjectsInAll(prev => prev.filter(pid => pid !== id))
    if (currentProject === id) setCurrentProject('all')
  }

  const startEditProject = (project) => {
    setEditingProjectId(project.id)
    setEditingProjectName(project.name)
  }

  const saveEditProject = () => {
    const trimmed = editingProjectName.trim()
    if (!trimmed) {
      setEditingProjectId(null)
      return
    }
    setProjects(projects.map(p => p.id === editingProjectId ? { ...p, name: trimmed } : p))
    setEditingProjectId(null)
  }

  const toggleProjectVisibilityInAll = (key) => {
    setHiddenProjectsInAll(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    )
  }

  const toggleDescriptionExpand = (id) => {
    setExpandedDescriptions(prev => ({ ...prev, [id]: !prev[id] }))
  }

  const formatTime = (isoStr) => {
    if (!isoStr) return ''
    const d = new Date(isoStr)
    const diffMs = now - d.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)
    if (diffMins < 1) return '刚刚'
    if (diffMins < 60) return `${diffMins}分钟前`
    if (diffHours < 24) return `${diffHours}小时前`
    if (diffDays < 7) return `${diffDays}天前`
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }

  const formatDueDate = (dateStr) => {
    if (!dateStr) return null
    const d = parseDate(dateStr)
    return `${d.getMonth() + 1}/${d.getDate()}`
  }

  const getDueInfo = (todo) => {
    if (!todo.dueDate || todo.completed) return null
    const days = daysBetween(todo.dueDate)
    if (days === null) return null
    if (days < 0) return { text: `已逾期${-days}天`, tone: 'overdue', icon: '🚨' }
    if (days === 0) return { text: '今天到期', tone: 'today', icon: '⏰' }
    if (days === 1) return { text: '明天到期', tone: 'soon', icon: '⏳' }
    if (days <= 3) return { text: `还剩${days}天`, tone: 'soon', icon: '⏳' }
    if (days <= 7) return { text: `还剩${days}天`, tone: 'normal', icon: '📅' }
    return { text: `还剩${days}天`, tone: 'far', icon: '📅' }
  }

  const exportData = () => {
    const data = { version: 1, todos, projects, exportedAt: new Date().toISOString() }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `todolist-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const importData = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result)
        if (data.todos) setTodos(normalizeTodos(data.todos))
        if (data.projects && Array.isArray(data.projects)) setProjects(normalizeProjects(data.projects))
        alert('导入成功！')
      } catch {
        alert('导入失败：文件格式不正确')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const applyAiJsonImport = () => {
    setAiImportError('')
    try {
      const parsed = JSON.parse(aiJsonInput)
      const incomingTodos = Array.isArray(parsed) ? parsed : (parsed.todos || [])
      const incomingProjects = Array.isArray(parsed?.projects) ? parsed.projects : []
      const normalizedTodos = normalizeTodos(incomingTodos)

      if (aiImportMode === 'replace') {
        if (incomingProjects.length > 0) setProjects(normalizeProjects(incomingProjects))
        setTodos(normalizedTodos)
      } else {
        if (incomingProjects.length > 0) {
          setProjects(prev => {
            const map = new Map(prev.map(p => [p.id, p]))
            normalizeProjects(incomingProjects).forEach(p => map.set(p.id, p))
            return normalizeProjects(Array.from(map.values()))
          })
        }
        setTodos(prev => {
          const map = new Map(prev.map(t => [String(t.id), t]))
          normalizedTodos.forEach(t => map.set(String(t.id), t))
          return Array.from(map.values())
        })
      }
      setAiJsonInput('')
      setShowAiModal(false)
    } catch (err) {
      setAiImportError('JSON 解析失败：' + (err.message || '请检查格式'))
    }
  }

  const isToday = (dateStr) => dateStr && daysBetween(dateStr) === 0
  const isOverdue = (todo) => !todo.completed && todo.dueDate && daysBetween(todo.dueDate) < 0
  const isThisWeek = (dateStr) => {
    if (!dateStr) return false
    const days = daysBetween(dateStr)
    return days >= 0 && days <= 7
  }

  const isVisibleInAll = (todo) => {
    const hasValidProject = todo.projectId && projects.some(p => p.id === todo.projectId && !p.builtin)
    const key = hasValidProject ? todo.projectId : UNASSIGNED_KEY
    return !hiddenProjectsInAll.includes(key)
  }

  const scopeTodos = todos.filter(t => {
    if (currentProject !== 'all') return t.projectId === currentProject
    return isVisibleInAll(t)
  })

  const filtered = scopeTodos
    .filter(t => {
      if (filter === 'active') return !t.completed
      if (filter === 'completed') return t.completed
      if (filter === 'today') return !t.completed && isToday(t.dueDate)
      if (filter === 'overdue') return isOverdue(t)
      if (filter === 'week') return !t.completed && isThisWeek(t.dueDate)
      return true
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      if (sortBy === 'due') {
        const ad = a.dueDate ? parseDate(a.dueDate).getTime() : Infinity
        const bd = b.dueDate ? parseDate(b.dueDate).getTime() : Infinity
        if (ad !== bd) return ad - bd
      } else if (sortBy === 'priority') {
        const aw = PRIORITIES[a.priority]?.weight ?? 1
        const bw = PRIORITIES[b.priority]?.weight ?? 1
        if (aw !== bw) return aw - bw
      }
      return new Date(b.createdAt) - new Date(a.createdAt)
    })

  const currentProjectData = projects.find(p => p.id === currentProject) || DEFAULT_PROJECT
  const activeCount = filtered.filter(t => !t.completed).length
  const completedCount = filtered.filter(t => t.completed).length

  const projectCounts = projects.map(p => {
    const list = p.id === 'all' ? todos : todos.filter(t => t.projectId === p.id)
    return {
      ...p,
      totalCount: list.length,
      activeCount: list.filter(t => !t.completed).length,
    }
  })

  const customProjects = projects.filter(p => !p.builtin)
  const todayCount = scopeTodos.filter(t => !t.completed && isToday(t.dueDate)).length
  const overdueCount = scopeTodos.filter(t => isOverdue(t)).length
  const todayStr = new Date().toISOString().slice(0, 10)

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          <h2>📝 Todo List</h2>
        </div>

        <div className="sidebar-section">
          <div className="sidebar-section-title">项目（未完成 / 总数）</div>
          <ul className="project-list">
            {projectCounts.map(project => (
              <li key={project.id}>
                <div
                  className={`project-item ${currentProject === project.id ? 'active' : ''}`}
                  onClick={() => setCurrentProject(project.id)}
                >
                  <span className="project-icon" style={{ color: project.color }}>{project.icon}</span>
                  {editingProjectId === project.id ? (
                    <input
                      className="project-edit-input"
                      value={editingProjectName}
                      onChange={(e) => setEditingProjectName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveEditProject()
                        if (e.key === 'Escape') setEditingProjectId(null)
                      }}
                      onBlur={saveEditProject}
                      autoFocus
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : (
                    <span className="project-name">{project.name}</span>
                  )}
                  <span
                    className="project-count"
                    title={`未完成 ${project.activeCount} / 共 ${project.totalCount} 项`}
                  >
                    <span className="count-active">{project.activeCount}</span>/{project.totalCount}
                  </span>
                  {!project.builtin && editingProjectId !== project.id && (
                    <div className="project-actions" onClick={(e) => e.stopPropagation()}>
                      <button className="mini-btn" title="重命名" onClick={() => startEditProject(project)}>✏️</button>
                      <button className="mini-btn danger" title="删除项目" onClick={() => deleteProject(project.id)}>🗑️</button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>

          {showNewProject ? (
            <div className="new-project-form">
              <input
                className="new-project-input"
                placeholder="项目名称"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addProject()
                  if (e.key === 'Escape') { setShowNewProject(false); setNewProjectName('') }
                }}
                autoFocus
              />
              <div className="color-picker">
                {['#8b5cf6', '#ef4444', '#10b981', '#f59e0b', '#3b82f6', '#ec4899'].map(c => (
                  <button
                    key={c}
                    className={`color-dot ${newProjectColor === c ? 'selected' : ''}`}
                    style={{ background: c }}
                    onClick={() => setNewProjectColor(c)}
                  />
                ))}
              </div>
              <div className="new-project-actions">
                <button className="btn-confirm" onClick={addProject}>确定</button>
                <button className="btn-cancel" onClick={() => { setShowNewProject(false); setNewProjectName('') }}>取消</button>
              </div>
            </div>
          ) : (
            <button className="add-project-btn" onClick={() => setShowNewProject(true)}>
              ＋ 新建项目
            </button>
          )}
        </div>

        <div className="sidebar-footer">
          <div className="sidebar-section-title">数据与 AI 同步</div>
          <div className="sync-status-row">
            <span className={`sync-pill ${syncStatus}`}>
              {syncStatus === 'connected' ? '🟢 已同步 data/plan.json' : syncStatus === 'connecting' ? '⏳ 连接中...' : '🟡 仅浏览器存储'}
            </span>
            {syncStatus === 'connected' && (
              <button className="mini-btn" title="立即从文件同步" onClick={() => fetchPlanFromServer(false)}>🔄</button>
            )}
          </div>
          <div className="data-actions">
            <button className="data-btn" onClick={() => setShowAiModal(true)}>🤖 AI 计划粘贴导入</button>
            <button className="data-btn" onClick={exportData}>📤 导出备份</button>
            <button className="data-btn" onClick={() => fileInputRef.current?.click()}>📥 导入备份</button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={importData}
            />
          </div>
          <div className="sidebar-section-title" style={{ marginTop: 12 }}>主题</div>
          <div className="theme-switcher">
            {[
              { v: 'auto', label: '跟随系统', icon: '💻' },
              { v: 'light', label: '浅色', icon: '☀️' },
              { v: 'dark', label: '深色', icon: '🌙' },
            ].map(t => (
              <button
                key={t.v}
                className={`theme-btn ${theme === t.v ? 'active' : ''}`}
                onClick={() => setTheme(t.v)}
                title={t.label}
              >
                {t.icon}
              </button>
            ))}
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="header" style={{ borderLeft: `3px solid ${currentProjectData.color}` }}>
          <h1>{currentProjectData.icon} {currentProjectData.name}</h1>
          <p className="subtitle">{activeCount} 待办 · {completedCount} 已完成</p>
          {(todayCount > 0 || overdueCount > 0) && (
            <div className="stat-chips">
              {todayCount > 0 && (
                <span className="stat-chip today" onClick={() => setFilter('today')}>⏰ 今日到期 {todayCount}</span>
              )}
              {overdueCount > 0 && (
                <span className="stat-chip overdue" onClick={() => setFilter('overdue')}>🚨 已逾期 {overdueCount}</span>
              )}
            </div>
          )}
        </header>

        <div className="input-section">
          <input
            type="text"
            className="todo-input"
            placeholder="添加新任务标题..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addTodo()}
            onFocus={() => setShowInputOptions(true)}
          />
          <button
            className="options-toggle"
            onClick={() => setShowInputOptions(v => !v)}
            title="详细说明 / 截止日期 / 优先级"
          >
            ⚙️
          </button>
          <button className="add-btn" style={{ background: currentProjectData.color }} onClick={addTodo}>添加</button>
        </div>

        {showInputOptions && (
          <div className="input-options-panel">
            <textarea
              className="desc-input"
              rows={2}
              placeholder="详细说明（可选，支持多行；按 Ctrl+Enter 快速添加）"
              value={inputDescription}
              onChange={(e) => setInputDescription(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) addTodo()
              }}
            />
            <div className="input-options">
              {currentProject === 'all' && customProjects.length > 0 && (
                <label className="option-field">
                  <span>📁 项目</span>
                  <select
                    className="project-select"
                    value={inputProjectId}
                    onChange={(e) => setInputProjectId(e.target.value)}
                  >
                    <option value="">未归类</option>
                    {customProjects.map(p => (
                      <option key={p.id} value={p.id}>{p.icon} {p.name}</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="option-field">
                <span>📅 截止日期</span>
                <input
                  type="date"
                  value={inputDueDate}
                  min={todayStr}
                  onChange={(e) => setInputDueDate(e.target.value)}
                />
                {inputDueDate && (
                  <button className="clear-small" onClick={() => setInputDueDate('')} title="清除">×</button>
                )}
              </label>
              <div className="option-field">
                <span>优先级</span>
                <div className="priority-picker">
                  {Object.entries(PRIORITIES).map(([key, p]) => (
                    <button
                      key={key}
                      className={`pri-btn ${inputPriority === key ? 'active' : ''}`}
                      style={{ borderColor: inputPriority === key ? p.color : 'var(--border)', color: inputPriority === key ? p.color : 'var(--text)' }}
                      onClick={() => setInputPriority(key)}
                    >
                      {p.icon} {p.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {currentProject === 'all' && customProjects.length > 0 && (
          <div className="project-visibility-bar">
            <span className="visibility-label">可见项目</span>
            <div className="visibility-chips">
              <button
                className={`vis-chip ${!hiddenProjectsInAll.includes(UNASSIGNED_KEY) ? 'visible' : ''}`}
                onClick={() => toggleProjectVisibilityInAll(UNASSIGNED_KEY)}
              >
                {!hiddenProjectsInAll.includes(UNASSIGNED_KEY) ? '✓ ' : ''}未归类
              </button>
              {customProjects.map(p => {
                const isVis = !hiddenProjectsInAll.includes(p.id)
                return (
                  <button
                    key={p.id}
                    className={`vis-chip ${isVis ? 'visible' : ''}`}
                    style={isVis ? { borderColor: p.color, color: p.color, background: p.color + '18' } : undefined}
                    onClick={() => toggleProjectVisibilityInAll(p.id)}
                  >
                    {isVis ? '✓ ' : ''}{p.icon} {p.name}
                  </button>
                )
              })}
              {hiddenProjectsInAll.length > 0 && (
                <button className="vis-reset-btn" onClick={() => setHiddenProjectsInAll([])}>
                  全部显示
                </button>
              )}
            </div>
          </div>
        )}

        <div className="filter-bar">
          <button className={`filter-btn ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>全部</button>
          <button className={`filter-btn ${filter === 'active' ? 'active' : ''}`} onClick={() => setFilter('active')}>进行中</button>
          <button className={`filter-btn ${filter === 'today' ? 'active' : ''}`} onClick={() => setFilter('today')}>今日到期</button>
          <button className={`filter-btn ${filter === 'overdue' ? 'active' : ''}`} onClick={() => setFilter('overdue')}>已逾期</button>
          <button className={`filter-btn ${filter === 'week' ? 'active' : ''}`} onClick={() => setFilter('week')}>本周</button>
          <button className={`filter-btn ${filter === 'completed' ? 'active' : ''}`} onClick={() => setFilter('completed')}>已完成</button>
          <div className="sort-group">
            <span className="sort-label">排序</span>
            <select className="sort-select" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
              <option value="created">创建时间</option>
              <option value="due">截止日期</option>
              <option value="priority">优先级</option>
            </select>
          </div>
          {completedCount > 0 && (
            <button className="clear-btn" onClick={clearCompleted}>清除已完成</button>
          )}
        </div>

        <ul className="todo-list">
          {filtered.length === 0 ? (
            <li className="empty-state">
              <div className="empty-icon">🎉</div>
              <div>{filter === 'today' ? '今天没有到期任务' : filter === 'overdue' ? '没有逾期任务，太棒了！' : filter === 'week' ? '本周没有待办任务' : '暂无任务，添加一个吧！'}</div>
            </li>
          ) : (
            filtered.map(todo => {
              const project = projects.find(p => p.id === todo.projectId && !p.builtin)
              const dueInfo = getDueInfo(todo)
              const pri = PRIORITIES[todo.priority] || PRIORITIES.medium
              const isEditing = editingId === todo.id
              const isLongDesc = (todo.description || '').length > 140 || (todo.description || '').split('\n').length > 3
              const isDescExpanded = Boolean(expandedDescriptions[todo.id])
              return (
                <li
                  key={todo.id}
                  className={`todo-item ${todo.completed ? 'completed' : ''} ${todo.pinned ? 'pinned' : ''} ${dueInfo?.tone === 'overdue' ? 'overdue' : ''}`}
                  style={{ borderLeftColor: todo.pinned ? '#f59e0b' : pri.color }}
                >
                  <span className="priority-bar" style={{ background: pri.color }} />
                  <input
                    type="checkbox"
                    className="todo-checkbox"
                    checked={todo.completed}
                    onChange={() => toggleTodo(todo.id)}
                  />
                  <div className="todo-main">
                    {isEditing ? (
                      <div className="edit-card">
                        <input
                          className="edit-input"
                          placeholder="任务标题"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEdit()
                            if (e.key === 'Escape') cancelEdit()
                          }}
                          autoFocus
                        />
                        <textarea
                          className="edit-desc-input"
                          rows={3}
                          placeholder="详细说明（可选，Ctrl+Enter 保存）"
                          value={editingDescription}
                          onChange={(e) => setEditingDescription(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) saveEdit()
                            if (e.key === 'Escape') cancelEdit()
                          }}
                        />
                        <div className="edit-card-options">
                          {customProjects.length > 0 && (
                            <label className="option-field small">
                              <span>📁</span>
                              <select
                                className="project-select"
                                value={editingTodoProjectId}
                                onChange={(e) => setEditingTodoProjectId(e.target.value)}
                              >
                                <option value="">未归类</option>
                                {customProjects.map(p => (
                                  <option key={p.id} value={p.id}>{p.icon} {p.name}</option>
                                ))}
                              </select>
                            </label>
                          )}
                          <label className="option-field small">
                            <span>📅 截止</span>
                            <input
                              type="date"
                              value={editingDueDate}
                              onChange={(e) => setEditingDueDate(e.target.value)}
                            />
                            {editingDueDate && (
                              <button className="clear-small" onClick={() => setEditingDueDate('')}>×</button>
                            )}
                          </label>
                          <div className="option-field small">
                            <span>优先级</span>
                            <div className="priority-picker">
                              {Object.entries(PRIORITIES).map(([key, p]) => (
                                <button
                                  key={key}
                                  className={`pri-btn ${editingPriority === key ? 'active' : ''}`}
                                  style={{ borderColor: editingPriority === key ? p.color : 'var(--border)', color: editingPriority === key ? p.color : 'var(--text)' }}
                                  onClick={() => setEditingPriority(key)}
                                >
                                  {p.icon} {p.label}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="edit-card-actions">
                            <button className="btn-confirm" onClick={saveEdit}>保存</button>
                            <button className="btn-cancel" onClick={cancelEdit}>取消</button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="todo-text" onDoubleClick={() => startEditing(todo)}>
                          {todo.pinned && <span className="pin-icon">📌</span>}
                          <span>{todo.title}</span>
                        </div>
                        {todo.description && (
                          <div className="todo-desc-wrap">
                            <div
                              className={`todo-description ${isLongDesc && !isDescExpanded ? 'clamped' : ''}`}
                              onDoubleClick={() => startEditing(todo)}
                            >
                              {todo.description}
                            </div>
                            {isLongDesc && (
                              <button
                                className="desc-toggle-btn"
                                onClick={() => toggleDescriptionExpand(todo.id)}
                              >
                                {isDescExpanded ? '收起说明' : '展开全部'}
                              </button>
                            )}
                          </div>
                        )}
                        <div className="todo-meta">
                          <span className="tag priority-tag" style={{ background: pri.color + '20', color: pri.color }}>
                            {pri.icon} {pri.label}
                          </span>
                          {project && (
                            <span className="tag" style={{ background: project.color + '20', color: project.color }}>
                              {project.icon} {project.name}
                            </span>
                          )}
                          <span className="time-badge">🕐 {formatTime(todo.createdAt)}</span>
                          {dueInfo && (
                            <span className={`due-badge tone-${dueInfo.tone}`}>
                              {dueInfo.icon} {formatDueDate(todo.dueDate)} · {dueInfo.text}
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                  {!isEditing && (
                    <div className="todo-actions">
                      <button
                        className={`icon-btn ${todo.pinned ? 'pinned' : ''}`}
                        onClick={() => togglePin(todo.id)}
                        title={todo.pinned ? '取消置顶' : '置顶'}
                      >
                        {todo.pinned ? '📌' : '📍'}
                      </button>
                      <button className="icon-btn edit-btn" onClick={() => startEditing(todo)} title="编辑">✏️</button>
                      <button className="icon-btn delete-btn" onClick={() => deleteTodo(todo.id)} title="删除">🗑️</button>
                    </div>
                  )}
                </li>
              )
            })
          )}
        </ul>

        <footer className="footer">
          <span>{activeCount} 项待办</span>
          <span className="footer-dot">·</span>
          <span>{completedCount} 项已完成</span>
        </footer>
      </main>

      {showAiModal && (
        <div className="modal-backdrop" onClick={() => setShowAiModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>🤖 导入 / 更新 AI 计划</h3>
              <button className="clear-small" onClick={() => setShowAiModal(false)}>×</button>
            </div>
            <p className="modal-hint">
              支持粘贴 <code>{`{ "projects": [...], "todos": [...] }`}</code> 或任务数组 <code>[{`{ "title": "...", "description": "..." }`}]</code>。
              若由本机 AI 工具直接编辑 <code>data/plan.json</code>，页面会自动同步。
            </p>
            <div className="modal-mode-row">
              <label>
                <input
                  type="radio"
                  name="aiMode"
                  checked={aiImportMode === 'merge'}
                  onChange={() => setAiImportMode('merge')}
                /> 合并 / 按 ID 更新
              </label>
              <label>
                <input
                  type="radio"
                  name="aiMode"
                  checked={aiImportMode === 'replace'}
                  onChange={() => setAiImportMode('replace')}
                /> 覆盖当前计划
              </label>
            </div>
            <textarea
              className="modal-textarea"
              rows={8}
              placeholder='{"todos":[{"id":"t1","title":"完成接口联调","description":"1. 核对字段\n2. 跑通测试","priority":"high"}]}'
              value={aiJsonInput}
              onChange={(e) => setAiJsonInput(e.target.value)}
            />
            {aiImportError && <div className="modal-error">{aiImportError}</div>}
            <div className="modal-actions">
              <button className="btn-cancel" onClick={() => setShowAiModal(false)}>取消</button>
              <button className="btn-confirm" onClick={applyAiJsonImport}>应用计划</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
