import { useState, useEffect, useRef } from 'react'
import './App.css'

const DEFAULT_PROJECT = { id: 'all', name: '所有任务', icon: '📋', color: '#8b5cf6', builtin: true }
const PRIORITIES = {
  high: { label: '高', color: '#ef4444', icon: '🔴', weight: 0 },
  medium: { label: '中', color: '#f59e0b', icon: '🟡', weight: 1 },
  low: { label: '低', color: '#10b981', icon: '🟢', weight: 2 },
}

function migrateTodos(raw) {
  if (!raw) return []
  try {
    const arr = JSON.parse(raw)
    return arr.map(t => ({
      dueDate: null,
      priority: 'medium',
      ...t,
    }))
  } catch {
    return []
  }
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
      try { return JSON.parse(saved) } catch { /* fallthrough */ }
    }
    return migrateTodos(localStorage.getItem('todolist_v2'))
  })
  const [projects, setProjects] = useState(() => {
    const saved = localStorage.getItem('todolist_projects')
    return saved ? JSON.parse(saved) : [DEFAULT_PROJECT]
  })
  const [currentProject, setCurrentProject] = useState('all')
  const [input, setInput] = useState('')
  const [inputDueDate, setInputDueDate] = useState('')
  const [inputPriority, setInputPriority] = useState('medium')
  const [showInputOptions, setShowInputOptions] = useState(false)
  const [filter, setFilter] = useState('all')
  const [sortBy, setSortBy] = useState('created')
  const [editingId, setEditingId] = useState(null)
  const [editingText, setEditingText] = useState('')
  const [editingDueDate, setEditingDueDate] = useState('')
  const [editingPriority, setEditingPriority] = useState('medium')
  const [showNewProject, setShowNewProject] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  const [newProjectColor, setNewProjectColor] = useState('#8b5cf6')
  const [editingProjectId, setEditingProjectId] = useState(null)
  const [editingProjectName, setEditingProjectName] = useState('')
  const [theme, setTheme] = useState(() => localStorage.getItem('todolist_theme') || 'auto')
  const [now, setNow] = useState(Date.now())
  const fileInputRef = useRef(null)

  useEffect(() => {
    localStorage.setItem('todolist_v3', JSON.stringify(todos))
  }, [todos])

  useEffect(() => {
    localStorage.setItem('todolist_projects', JSON.stringify(projects))
  }, [projects])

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
    setTodos([
      ...todos,
      {
        id: Date.now(),
        text: trimmed,
        completed: false,
        pinned: false,
        createdAt: new Date().toISOString(),
        projectId: currentProject === 'all' ? null : currentProject,
        dueDate: inputDueDate || null,
        priority: inputPriority,
      },
    ])
    setInput('')
    setInputDueDate('')
    setInputPriority('medium')
    setShowInputOptions(false)
  }

  const toggleTodo = (id) => {
    setTodos(todos.map(t => t.id === id ? { ...t, completed: !t.completed } : t))
  }

  const togglePin = (id) => {
    setTodos(todos.map(t => t.id === id ? { ...t, pinned: !t.pinned } : t))
  }

  const deleteTodo = (id) => {
    setTodos(todos.filter(t => t.id !== id))
  }

  const startEditing = (todo) => {
    setEditingId(todo.id)
    setEditingText(todo.text)
    setEditingDueDate(todo.dueDate || '')
    setEditingPriority(todo.priority || 'medium')
  }

  const saveEdit = () => {
    const trimmed = editingText.trim()
    if (!trimmed) {
      setEditingId(null)
      return
    }
    setTodos(todos.map(t => t.id === editingId ? {
      ...t,
      text: trimmed,
      dueDate: editingDueDate || null,
      priority: editingPriority,
      updatedAt: new Date().toISOString(),
    } : t))
    setEditingId(null)
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditingText('')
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
    const data = { todos, projects, exportedAt: new Date().toISOString() }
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
        if (data.todos) setTodos(migrateTodos(JSON.stringify(data.todos)))
        if (data.projects && Array.isArray(data.projects)) setProjects(data.projects)
        alert('导入成功！')
      } catch {
        alert('导入失败：文件格式不正确')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const isToday = (dateStr) => dateStr && daysBetween(dateStr) === 0
  const isOverdue = (todo) => !todo.completed && todo.dueDate && daysBetween(todo.dueDate) < 0
  const isThisWeek = (dateStr) => {
    if (!dateStr) return false
    const days = daysBetween(dateStr)
    return days >= 0 && days <= 7
  }

  const filtered = todos
    .filter(t => {
      if (currentProject !== 'all') {
        if (t.projectId !== currentProject) return false
      } else if (t.projectId) {
        return false
      }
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

  const projectCounts = projects.map(p => ({
    ...p,
    count: p.id === 'all'
      ? todos.filter(t => !t.projectId).length
      : todos.filter(t => t.projectId === p.id).length,
  }))

  const scopeTodos = todos.filter(t => {
    if (currentProject !== 'all') return t.projectId === currentProject
    return !t.projectId
  })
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
          <div className="sidebar-section-title">项目</div>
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
                  <span className="project-count">{project.count}</span>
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
          <div className="sidebar-section-title">数据</div>
          <div className="data-actions">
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
            placeholder="添加新任务..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addTodo()}
            onFocus={() => setShowInputOptions(true)}
          />
          <button
            className="options-toggle"
            onClick={() => setShowInputOptions(v => !v)}
            title="截止日期 / 优先级"
          >
            ⚙️
          </button>
          <button className="add-btn" style={{ background: currentProjectData.color }} onClick={addTodo}>添加</button>
        </div>

        {showInputOptions && (
          <div className="input-options">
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
              const project = projects.find(p => p.id === todo.projectId)
              const dueInfo = getDueInfo(todo)
              const pri = PRIORITIES[todo.priority] || PRIORITIES.medium
              const isEditing = editingId === todo.id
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
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveEdit()
                            if (e.key === 'Escape') cancelEdit()
                          }}
                          autoFocus
                        />
                        <div className="edit-card-options">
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
                        <span className="todo-text" onDoubleClick={() => startEditing(todo)}>
                          {todo.pinned && <span className="pin-icon">📌</span>}
                          {todo.text}
                        </span>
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
    </div>
  )
}

export default App