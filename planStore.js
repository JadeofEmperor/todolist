import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const DATA_DIR = path.join(__dirname, 'data')
export const PLAN_FILE = path.join(DATA_DIR, 'plan.json')

export const DEFAULT_PROJECT = {
  id: 'all',
  name: '所有任务',
  icon: '📋',
  color: '#8b5cf6',
  builtin: true,
}

export function normalizeTodo(raw, index = 0) {
  const title = String(raw?.title ?? raw?.text ?? '').trim()
  const nowIso = new Date().toISOString()
  return {
    id: raw?.id ?? `${Date.now()}-${index}`,
    title,
    description: typeof raw?.description === 'string' ? raw.description : '',
    completed: Boolean(raw?.completed),
    pinned: Boolean(raw?.pinned),
    createdAt: raw?.createdAt || nowIso,
    updatedAt: raw?.updatedAt || null,
    projectId: raw?.projectId && raw.projectId !== 'all' ? String(raw.projectId) : null,
    dueDate: raw?.dueDate || null,
    priority: ['high', 'medium', 'low'].includes(raw?.priority) ? raw.priority : 'medium',
  }
}

export function normalizeProjects(rawProjects) {
  const list = Array.isArray(rawProjects) ? rawProjects : []
  const custom = list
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

export function normalizePlan(raw) {
  const todos = Array.isArray(raw?.todos)
    ? raw.todos.map((t, i) => normalizeTodo(t, i)).filter(t => t.title)
    : []
  const projects = normalizeProjects(raw?.projects)
  return {
    version: 1,
    updatedAt: raw?.updatedAt || new Date().toISOString(),
    projects,
    todos,
  }
}

export function ensurePlanFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true })
  }
  if (!fs.existsSync(PLAN_FILE)) {
    const initial = normalizePlan({ projects: [DEFAULT_PROJECT], todos: [] })
    fs.writeFileSync(PLAN_FILE, JSON.stringify(initial, null, 2), 'utf8')
  }
}

export function readPlan() {
  ensurePlanFile()
  const stat = fs.statSync(PLAN_FILE)
  const rawText = fs.readFileSync(PLAN_FILE, 'utf8')
  const parsed = rawText.trim() ? JSON.parse(rawText) : {}
  const plan = normalizePlan(parsed)
  return { ...plan, fileMtime: stat.mtimeMs }
}

export function writePlan(payload) {
  ensurePlanFile()
  const plan = normalizePlan({
    ...payload,
    updatedAt: new Date().toISOString(),
  })
  fs.writeFileSync(PLAN_FILE, JSON.stringify(plan, null, 2), 'utf8')
  const stat = fs.statSync(PLAN_FILE)
  return { ...plan, fileMtime: stat.mtimeMs }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = ''
    req.on('data', chunk => {
      data += chunk
      if (data.length > 5 * 1024 * 1024) {
        reject(new Error('Payload too large'))
      }
    })
    req.on('end', () => {
      if (!data.trim()) return resolve({})
      try {
        resolve(JSON.parse(data))
      } catch {
        reject(new Error('Invalid JSON'))
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(data))
}

export async function handleApiRequest(req, res) {
  const url = new URL(req.url, 'http://localhost')
  const pathname = url.pathname

  if (!pathname.startsWith('/api/')) return false

  try {
    if (pathname === '/api/plan' && req.method === 'GET') {
      sendJson(res, 200, readPlan())
      return true
    }

    if (pathname === '/api/plan' && req.method === 'PUT') {
      const body = await readBody(req)
      const saved = writePlan(body)
      sendJson(res, 200, saved)
      return true
    }

    if (pathname === '/api/todos' && req.method === 'POST') {
      const body = await readBody(req)
      const current = readPlan()
      const items = Array.isArray(body) ? body : [body]
      const added = items.map((item, idx) => normalizeTodo(item, idx)).filter(t => t.title)
      const saved = writePlan({
        projects: current.projects,
        todos: [...current.todos, ...added],
      })
      sendJson(res, 201, saved)
      return true
    }

    const todoMatch = pathname.match(/^\/api\/todos\/([^/]+)$/)
    if (todoMatch) {
      const todoId = decodeURIComponent(todoMatch[1])
      const current = readPlan()
      const idx = current.todos.findIndex(t => String(t.id) === todoId)
      if (idx === -1) {
        sendJson(res, 404, { error: 'Todo not found' })
        return true
      }

      if (req.method === 'PATCH') {
        const body = await readBody(req)
        const updated = normalizeTodo({
          ...current.todos[idx],
          ...body,
          id: current.todos[idx].id,
          updatedAt: new Date().toISOString(),
        })
        const nextTodos = [...current.todos]
        nextTodos[idx] = updated
        sendJson(res, 200, writePlan({ projects: current.projects, todos: nextTodos }))
        return true
      }

      if (req.method === 'DELETE') {
        const nextTodos = current.todos.filter(t => String(t.id) !== todoId)
        sendJson(res, 200, writePlan({ projects: current.projects, todos: nextTodos }))
        return true
      }
    }

    sendJson(res, 404, { error: 'Not found' })
    return true
  } catch (err) {
    sendJson(res, 400, { error: err.message || 'Bad request' })
    return true
  }
}
