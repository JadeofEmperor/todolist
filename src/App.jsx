import { useState, useEffect } from 'react'
import './App.css'

const DEFAULT_PROJECT = { id: 'all', name: '所有任务', icon: '📋', color: '#8b5cf6', builtin: true }

function App() {
  const [todos, setTodos] = useState(() => {
    const saved = localStorage.getItem('todolist_v2')
    return saved ? JSON.parse(saved) : []
  })
  const [projects, setProjects] = useState(() => {
    const saved = localStorage.getItem('todolist_projects')
    return saved ? JSON.parse(saved) : [DEFAULT_PROJECT]
  })
  const [currentProject, setCurrentProject] = useState('all')
  const [input, setInput] = useState('')
  const [filter, setFilter] = useState('all')
  const [editingId, setEditingId] = useState(null)
  const [editingText, setEditingText] = useState('')
  const [showNewProject, setShowNewProject] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  const [newProjectColor, setNewProjectColor] = useState('#8b5cf6')
  const [editingProjectId, setEditingProjectId] = useState(null)
  const [editingProjectName, setEditingProjectName] = useState('')

  useEffect(() => {
    localStorage.setItem('todolist_v2', JSON.stringify(todos))
  }, [todos])

  useEffect(() => {
    localStorage.setItem('todolist_projects', JSON.stringify(projects))
  }, [projects])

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
      },
    ])
    setInput('')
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
  }

  const saveEdit = () => {
    const trimmed = editingText.trim()
    if (!trimmed) {
      setEditingId(null)
      return
    }
    setTodos(todos.map(t => t.id === editingId ? { ...t, text: trimmed, updatedAt: new Date().toISOString() } : t))
    setEditingId(null)
    setEditingText('')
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
    const now = new Date()
    const diffMs = now - d
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)
    if (diffMins < 1) return '刚刚'
    if (diffMins < 60) return `${diffMins}分钟前`
    if (diffHours < 24) return `${diffHours}小时前`
    if (diffDays < 7) return `${diffDays}天前`
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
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
      return true
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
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
      </aside>

      <main className="main">
        <header className="header" style={{ borderLeft: `3px solid ${currentProjectData.color}` }}>
          <h1>{currentProjectData.icon} {currentProjectData.name}</h1>
          <p className="subtitle">{activeCount} 待办 · {completedCount} 已完成</p>
        </header>

        <div className="input-section">
          <input
            type="text"
            className="todo-input"
            placeholder="添加新任务..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addTodo()}
          />
          <button className="add-btn" style={{ background: currentProjectData.color }} onClick={addTodo}>添加</button>
        </div>

        <div className="filter-bar">
          <button
            className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            全部
          </button>
          <button
            className={`filter-btn ${filter === 'active' ? 'active' : ''}`}
            onClick={() => setFilter('active')}
          >
            进行中
          </button>
          <button
            className={`filter-btn ${filter === 'completed' ? 'active' : ''}`}
            onClick={() => setFilter('completed')}
          >
            已完成
          </button>
          {completedCount > 0 && (
            <button className="clear-btn" onClick={clearCompleted}>
              清除已完成
            </button>
          )}
        </div>

        <ul className="todo-list">
          {filtered.length === 0 ? (
            <li className="empty-state">
              <div className="empty-icon">🎉</div>
              <div>暂无任务，添加一个吧！</div>
            </li>
          ) : (
            filtered.map(todo => {
              const project = projects.find(p => p.id === todo.projectId)
              return (
                <li key={todo.id} className={`todo-item ${todo.completed ? 'completed' : ''} ${todo.pinned ? 'pinned' : ''}`}>
                  <input
                    type="checkbox"
                    className="todo-checkbox"
                    checked={todo.completed}
                    onChange={() => toggleTodo(todo.id)}
                  />
                  <div className="todo-main">
                    {editingId === todo.id ? (
                      <input
                        className="edit-input"
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveEdit()
                          if (e.key === 'Escape') cancelEdit()
                        }}
                        autoFocus
                        onBlur={saveEdit}
                      />
                    ) : (
                      <span className="todo-text" onDoubleClick={() => startEditing(todo)}>
                        {todo.pinned && <span className="pin-icon">📌</span>}
                        {todo.text}
                      </span>
                    )}
                    <div className="todo-meta">
                      {project && (
                        <span className="tag" style={{ background: project.color + '20', color: project.color }}>
                          {project.icon} {project.name}
                        </span>
                      )}
                      <span className="time-badge">🕐 {formatTime(todo.createdAt)}</span>
                    </div>
                  </div>
                  <div className="todo-actions">
                    {editingId !== todo.id && (
                      <button
                        className={`icon-btn ${todo.pinned ? 'pinned' : ''}`}
                        onClick={() => togglePin(todo.id)}
                        title={todo.pinned ? '取消置顶' : '置顶'}
                      >
                        {todo.pinned ? '📌' : '📍'}
                      </button>
                    )}
                    {editingId !== todo.id && (
                      <button className="icon-btn edit-btn" onClick={() => startEditing(todo.id)} title="编辑">
                        ✏️
                      </button>
                    )}
                    <button className="icon-btn delete-btn" onClick={() => deleteTodo(todo.id)} title="删除">
                      🗑️
                    </button>
                  </div>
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