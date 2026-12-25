import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const app = express()
app.use(express.json({ limit: '2mb' }))

// Состояние хранится в оперативной памяти
const TOTAL = 1_000_000

const state = {
  leftIds: Array.from({ length: TOTAL }, (_, i) => i + 1),
  rightIds: [],
}

// Проверки
const isSide = s => s === 'left' || s === 'right'
const isId = n => Number.isInteger(n) && n >= 1 && n <= TOTAL

const isOp = op =>
  Boolean(op) &&
  isSide(op.to) &&
  Array.isArray(op.ids) &&
  op.ids.every(isId) &&
  (op.targetId == null || isId(op.targetId))

// Перенос между списками и сортировка
function applyMove({ ids, to, targetId, after }) {
  const wanted = new Set(ids)
  const moving = [...state.leftIds, ...state.rightIds].filter(id => wanted.has(id))

  const left = state.leftIds.filter(id => !wanted.has(id))
  const right = state.rightIds.filter(id => !wanted.has(id))

  if (to === 'left') {
    state.leftIds = left.concat(moving).sort((a, b) => a - b)
    state.rightIds = right
    return
  }

  // позиция относительно элемента, на который бросили
  let i = right.indexOf(targetId)
  if (i < 0) i = right.length
  else if (after) i++

  state.leftIds = left
  state.rightIds = right.slice(0, i).concat(moving, right.slice(i))
}


// GET /api/items?side=left&offset=0&limit=50&q=12
app.get('/api/items', (req, res) => {
  const { side } = req.query
  const q = String(req.query.q ?? '')

  if (!isSide(side)) {
    return res.status(400).json({ error: 'Некорректные данные' })
  }

  const offset = Math.max(0, Math.floor(Number(req.query.offset) || 0))
  const limit = Math.min(100, Math.max(1, Math.floor(Number(req.query.limit) || 20)))

  let ids = state[`${side}Ids`]
  if (q) ids = ids.filter(id => String(id).includes(q))

  res.json({
    ids: ids.slice(offset, offset + limit),
    total: ids.length,
  })
})


// PATCH /api/state { ops: [{ ids: [5], to: 'right', beforeId: null }] }
app.patch('/api/state', (req, res) => {
  const ops = req.body?.ops

  if (!Array.isArray(ops) || !ops.every(isOp)) {
    return res.status(400).json({ error: 'Некорректные данные' })
  }

  ops.forEach(applyMove)

  res.json({ ok: true })
})

const DIST_DIR = path.join(__dirname, 'dist/client')

app.use(express.static(DIST_DIR))

const PORT = process.env.PORT || 3000
// app.listen(PORT, () => {
//   console.log(`Server listening on http://localhost:${PORT}`)
// })
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`)
})
