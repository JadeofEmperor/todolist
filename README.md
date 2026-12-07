# Todo List

一个支持本地文件同步与 AI 协作的 React + Vite 待办清单应用。

## 启动方式

- 双击 `启动.bat`（或运行 `npm start`）：启动本地服务 `http://localhost:3000` 并自动连接 `data/plan.json`
- 开发模式：`npm run dev`（同样内置 `/api/plan` 接口）
- 构建生产包：`npm run build`

## AI 读写计划指南

本应用的数据持久化在本地文件 **`data/plan.json`** 中，页面每 2.5 秒及窗口聚焦时会自动检测文件变化并同步刷新。

AI 可以通过以下任意一种方式直接写入或更新计划：

1. **直接编辑 `data/plan.json`**（推荐）：页面会自动检测文件修改时间并刷新显示。
2. **调用本地 HTTP API**（服务运行于 `http://localhost:3000` 时）：
   - `GET /api/plan`：读取完整计划（`{ projects, todos }`）
   - `PUT /api/plan`：整体更新 `{ projects, todos }`
   - `POST /api/todos`：追加单个任务对象或任务数组
   - `PATCH /api/todos/:id`：局部更新指定任务（如 `completed`、`title`、`description` 等）
   - `DELETE /api/todos/:id`：删除指定任务

### `data/plan.json` 数据结构

```json
{
  "version": 1,
  "updatedAt": "2026-12-08T00:00:00.000Z",
  "projects": [
    {
      "id": "all",
      "name": "所有任务",
      "icon": "📋",
      "color": "#8b5cf6",
      "builtin": true
    },
    {
      "id": "proj-work",
      "name": "工作计划",
      "icon": "📁",
      "color": "#3b82f6",
      "builtin": false
    }
  ],
  "todos": [
    {
      "id": "task-1",
      "title": "任务标题",
      "description": "任务的详细说明，支持多行文本",
      "completed": false,
      "pinned": false,
      "projectId": "proj-work",
      "priority": "high",
      "dueDate": "2026-12-10",
      "createdAt": "2026-12-08T00:00:00.000Z",
      "updatedAt": null
    }
  ]
}
```
