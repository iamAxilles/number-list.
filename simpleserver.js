import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const app = express()
app.use(express.json({ limit: '2mb' }))

const emptyState = { leftIds: [], rightIds: [] }
let currentState = cloneState(emptyState)

const isPosInt = n => Number.isInteger(n) && n >= 1

function cloneState(state) {
  return {
    leftIds: [...state.leftIds],
    rightIds: [...state.rightIds],
  }
}

function sanitize(body) {
  if (!body || typeof body !== 'object') return null
  const { leftIds, rightIds } = body
  if (!Array.isArray(leftIds) || !Array.isArray(rightIds)) return null

  return {
    leftIds: leftIds.filter(isPosInt),
    rightIds: rightIds.filter(isPosInt),
  }
}

app.get('/api/state', (_req, res) => {
  res.json(currentState)
})

app.put('/api/state', (req, res) => {
  const state = sanitize(req.body)
  if (!state) return res.status(400).json({ error: 'Некорректные данные' })
  currentState = state
  res.json({ ok: true })
})

const DIST_DIR = path.join(__dirname, 'dist/client')

app.use(express.static(DIST_DIR))

const PORT = process.env.PORT || 3000
app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`)
})