<script setup>
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'

const CHUNK_SIZE = 20
const SAVE_INTERVAL = 10_000

const saveError = ref('')
const error = ref('')
const newNumber = ref('')
const leftSearch = ref('')
const rightSearch = ref('')

const createList = () => ({ items: [], total: 0, count: 0, loading: null, version: 0 })
const lists = reactive({ left: createList(), right: createList() })
const searches = { left: leftSearch, right: rightSearch }

const pagedLeftItems = computed(() => lists.left.items)
const pagedRightItems = computed(() => lists.right.items)

const leftListEl = ref(null)
const rightListEl = ref(null)

const draggedItem = ref(null)
const dragSource = ref(null)
const emptyDragOver = () => ({ side: null, targetId: null, position: 'after' })
const dragOverState = ref(emptyDragOver())

const colorPalette = [
  { backgroundColor: '#dbeafe', color: '#1d4ed8' },
  { backgroundColor: '#ccfbf1', color: '#0f766e' },
  { backgroundColor: '#ede9fe', color: '#6d28d9' },
  { backgroundColor: '#fef3c7', color: '#b45309' },
  { backgroundColor: '#ffe4e6', color: '#be123c' },
  { backgroundColor: '#dcfce7', color: '#15803d' },
]
const numberBadgeStyle = id => colorPalette[id % colorPalette.length]

// ---------- сохранение ----------
let queue = []
let sending = null
let saveTimer = null

function flush(keepalive = false) {
  if (sending) return sending
  if (!queue.length) return Promise.resolve(true)

  const ops = queue
  queue = []

  sending = fetch('/api/state', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ops }),
    keepalive,
  })
    .then(res => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      saveError.value = ''
      return true
    })
    .catch(() => {
      queue = ops.concat(queue) // повторим позже
      saveError.value = 'Не удалось сохранить состояние на сервере'
      return false
    })
    .finally(() => { sending = null })

  return sending
}

async function flushAll() {
  while (queue.length || sending) {
    if (!(await flush())) return false
  }
  return true
}

const onPageHide = () => flush(true)

// ---------- загрузка ----------
async function load(side, reset = false) {
  const list = lists[side]

  if (reset) {
    Object.assign(list, { items: [], total: 0, loading: null })
    list.version++
  } else if (list.loading || list.items.length >= list.total) {
    return
  }

  const token = Symbol()
  list.loading = token
  let outdated = false

  try {
    // сначала отправляем изменения, иначе сервер вернёт старые данные
    if (!(await flushAll())) return
    if (list.loading !== token) return

    const version = list.version
    const params = new URLSearchParams({
      side,
      q: String(searches[side].value),
      offset: list.items.length,
      limit: CHUNK_SIZE,
    })

    const res = await fetch(`/api/items?${params}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()

    if (list.loading !== token) return
    if (version !== list.version) {
      outdated = true // пока грузили, список изменился
      return
    }

    list.items.push(...data.ids.map(id => ({ id })))
    list.total = data.total
    list.count = data.count
  } catch {
    saveError.value = 'Не удалось загрузить данные с сервера'
  } finally {
    if (list.loading === token) {
      list.loading = null
      if (outdated) load(side, list.items.length === 0)
    }
  }
}

async function fill(side, reset = false) {
  await load(side, reset)
  await nextTick()

  const el = side === 'left' ? leftListEl.value : rightListEl.value
  const list = lists[side]

  while (el && el.scrollHeight <= el.clientHeight && list.items.length < list.total) {
    const before = list.items.length
    await load(side)
    await nextTick()
    if (list.items.length === before) break
  }
}

function onListScroll(event, side) {
  const el = event.target
  if (el.scrollHeight - el.scrollTop - el.clientHeight <= 50) load(side)
}

for (const side of ['left', 'right']) {
  let timer = null
  watch(searches[side], () => {
    clearTimeout(timer)
    timer = setTimeout(() => fill(side, true), 300)
  })
}

onMounted(() => {
  fill('left', true)
  fill('right', true)
  saveTimer = setInterval(flush, SAVE_INTERVAL)
  window.addEventListener('pagehide', onPageHide)
})

onUnmounted(() => {
  clearInterval(saveTimer)
  window.removeEventListener('pagehide', onPageHide)
  flush()
})

// ---------- добавление ----------
async function addItem() {
  const id = Number(newNumber.value)

  if (!Number.isSafeInteger(id) || id < 1) {
    error.value = 'Введите целый номер больше нуля.'
    return
  }

  try {
    const res = await fetch('/api/items', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    })

    if (res.status === 409) {
      error.value = `Элемент ${id} уже есть.`
      return
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`)

    newNumber.value = ''
    error.value = ''
    fill('left', true)
  } catch {
    error.value = 'Не удалось добавить элемент.'
  }
}

// ---------- drag and drop ----------
function startDrag(event, item, source) {
  draggedItem.value = item
  dragSource.value = source

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(item.id))
  }
}

function onItemDragOver(event, side, target) {
  if (!draggedItem.value) return

  if (draggedItem.value.id === target.id) {
    dragOverState.value = emptyDragOver()
    return
  }

  const rect = event.currentTarget.getBoundingClientRect()
  const position = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
  dragOverState.value = { side, targetId: target.id, position }
}

function onListDragOver(side) {
  if (!draggedItem.value) return
  if (dragOverState.value.side === side && dragOverState.value.targetId !== null) return
  dragOverState.value = { side, targetId: null, position: 'after' }
}

function onListDragLeave(event, side) {
  if (event.currentTarget.contains(event.relatedTarget)) return
  if (dragOverState.value.side === side) dragOverState.value = emptyDragOver()
}

function handleDrop(to, targetItem = null) {
  const item = draggedItem.value
  const from = dragSource.value
  const { position } = dragOverState.value
  const targetId = targetItem?.id ?? dragOverState.value.targetId
  clearDragState()

  if (!item || !from || targetId === item.id) return
  if (from === 'left' && to === 'left') return // порядок слева фиксирован

  const source = lists[from]
  const target = lists[to]
  const allLoaded = target.items.length >= target.total

  const index = source.items.findIndex(el => el.id === item.id)
  if (index === -1) return

  source.items.splice(index, 1)
  source.total--
  source.count--
  source.version++

  const matches = String(item.id).includes(String(searches[to].value))

  if (matches) {
    let i = to === 'left'
      ? target.items.findIndex(el => el.id > item.id)
      : target.items.findIndex(el => el.id === targetId)

    if (i !== -1) {
      if (to === 'right' && position === 'after') i++
      target.items.splice(i, 0, item)
    } else if (allLoaded) {
      target.items.push(item)
    }
    target.total++
  }

  target.count++
  target.version++

  queue.push({ ids: [item.id], to, targetId, after: position === 'after' })

  nextTick(() => {
    fill(from)
    if (from !== to) fill(to)
  })
}

function clearDragState() {
  draggedItem.value = null
  dragSource.value = null
  dragOverState.value = emptyDragOver()
}

function isDropIndicator(side, itemId, position) {
  const s = dragOverState.value
  return s.side === side && s.targetId === itemId && s.position === position
}
</script>

<template>
  <main class="page">
    <header class="page-header">
      <div>
        <p class="eyebrow">УПРАВЛЕНИЕ СПИСКАМИ</p>
        <h1>Списки элементов</h1>
        <p class="subtitle">
          Перетаскивайте номера между списками.
        </p>
      </div>

      <div class="save-status" :class="{ 'save-status--error': saveError }">
        <span class="status-dot"></span>
        {{ saveError || 'Состояние сохраняется автоматически' }}
      </div>
    </header>

    <section class="toolbar">
      <form class="add-form" @submit.prevent="addItem">
        <label class="field-label" for="new-number">Добавить номер</label>

        <div class="add-controls">
          <input
            id="new-number"
            v-model="newNumber"
            type="number"
            min="1"
            step="1"
            placeholder="Например, 42"
          >

          <button class="add-button" type="submit">
            <span aria-hidden="true">+</span>
            Добавить
          </button>
        </div>

        <p v-if="error" class="error-message">{{ error }}</p>
      </form>
    </section>

    <section class="lists-row">
      <article class="list-card">
        <header class="list-card-header">
          <div>
            <h2>Доступные</h2>
            <p>Перетащите номер в выбранные</p>
          </div>
          <span class="count-badge">{{ lists.left.total }}</span>
        </header>

        <div class="search-wrap">
          <span class="search-icon" aria-hidden="true"></span>
          <input
            v-model="leftSearch"
            type="number"
            min="1"
            step="1"
            placeholder="Поиск"
            aria-label="Поиск в доступных элементах"
          >
        </div>

        <div
          ref="leftListEl"
          class="list"
          :class="{
            'is-drag-over':
              dragOverState.side === 'left' &&
              dragOverState.targetId === null,
          }"
          @scroll.passive="onListScroll($event, 'left')"
          @dragover.prevent="onListDragOver('left')"
          @dragleave="onListDragLeave($event, 'left')"
          @drop.prevent="handleDrop('left')"
        >
          <div
            v-for="item in pagedLeftItems"
            :key="item.id"
            class="list-item"
            :class="{
              'drop-before': isDropIndicator('left', item.id, 'before'),
              'drop-after': isDropIndicator('left', item.id, 'after'),
              'is-dragging': draggedItem?.id === item.id,
            }"
            draggable="true"
            @dragstart="startDrag($event, item, 'left')"
            @dragover.prevent.stop="onItemDragOver($event, 'left', item)"
            @drop.prevent.stop="handleDrop('left', item)"
            @dragend="clearDragState"
          >
            <span class="number-badge" :style="numberBadgeStyle(item.id)">
              {{ item.id }}
            </span>
            <span class="drag-handle" aria-hidden="true">⠿</span>
          </div>

          <div
            v-if="!lists.left.loading && lists.left.total === 0"
            class="empty-hint"
          >
            Ничего не найдено
          </div>
        </div>
      </article>

      <div class="transfer-hint" aria-hidden="true">
        <span>⇄</span>
      </div>

      <article class="list-card">
        <header class="list-card-header">
          <div>
            <h2>Выбранные</h2>
            <p>Ваш список выбранных номеров</p>
          </div>
          <span class="count-badge count-badge--selected">
            {{ lists.right.total }}
          </span>
        </header>

        <div class="search-wrap">
          <span class="search-icon" aria-hidden="true"></span>
          <input
            v-model="rightSearch"
            type="number"
            min="1"
            step="1"
            placeholder="Поиск"
            aria-label="Поиск в выбранных элементах"
          >
        </div>

        <div
          ref="rightListEl"
          class="list"
          :class="{
            'is-drag-over':
              dragOverState.side === 'right' &&
              dragOverState.targetId === null,
          }"
          @scroll.passive="onListScroll($event, 'right')"
          @dragover.prevent="onListDragOver('right')"
          @dragleave="onListDragLeave($event, 'right')"
          @drop.prevent="handleDrop('right')"
        >
          <div
            v-for="item in pagedRightItems"
            :key="item.id"
            class="list-item"
            :class="{
              'drop-before': isDropIndicator('right', item.id, 'before'),
              'drop-after': isDropIndicator('right', item.id, 'after'),
              'is-dragging': draggedItem?.id === item.id,
            }"
            draggable="true"
            @dragstart="startDrag($event, item, 'right')"
            @dragover.prevent.stop="onItemDragOver($event, 'right', item)"
            @drop.prevent.stop="handleDrop('right', item)"
            @dragend="clearDragState"
          >
            <span class="number-badge" :style="numberBadgeStyle(item.id)">
              {{ item.id }}
            </span>
            <span class="drag-handle" aria-hidden="true">⠿</span>
          </div>

          <div v-if="lists.right.count === 0" class="empty-hint">
            Перетащите номера сюда
          </div>

          <div
            v-else-if="!lists.right.loading && lists.right.total === 0"
            class="empty-hint"
          >
            Нет выбранных номеров с таким ID
          </div>
        </div>
      </article>
    </section>
  </main>
</template>

<style scoped>
* {
  box-sizing: border-box;
}

.page {
  min-height: 100vh;
  padding: 40px;
  color: #172033;
  background:
    radial-gradient(ellipse at 10% 0%, #eef2ff 0, transparent 36%),
    #f6f7fb;
  font-family:
    Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont,
    "Segoe UI", sans-serif;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 24px;
  max-width: 1440px;
  margin: 0 auto 28px;
}

.eyebrow {
  margin: 0 0 8px;
  color: #6572a0;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.12em;
}

h1 {
  margin: 0;
  color: #151c32;
  font-size: clamp(26px, 3vw, 36px);
  letter-spacing: -0.04em;
}

.subtitle {
  margin: 9px 0 0;
  color: #778096;
  font-size: 14px;
}

.save-status {
  display: flex;
  align-items: center;
  gap: 9px;
  max-width: 360px;
  padding: 10px 14px;
  border: 1px solid #dcefe5;
  border-radius: 999px;
  color: #3e7256;
  background: #f2fbf5;
  font-size: 12px;
}

.save-status--error {
  border-color: #fecaca;
  color: #b42318;
  background: #fff5f5;
}

.status-dot {
  width: 8px;
  height: 8px;
  flex: 0 0 8px;
  border-radius: 50%;
  background: #36a269;
}

.save-status--error .status-dot {
  background: #dc2626;
}

.toolbar,
.lists-row {
  max-width: 1440px;
  margin-right: auto;
  margin-left: auto;
}

.toolbar {
  margin-bottom: 22px;
}

.add-form {
  width: min(100%, 440px);
  padding: 18px;
  border: 1px solid #e9ebf2;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 6px 24px rgb(28 39 78 / 5%);
}

.field-label {
  display: block;
  margin-bottom: 9px;
  color: #4b556b;
  font-size: 12px;
  font-weight: 700;
}

.add-controls {
  display: flex;
  gap: 9px;
}

input {
  min-width: 0;
  border: 1px solid #e0e4ed;
  border-radius: 10px;
  outline: none;
  color: #242d43;
  background: #fff;
  font: inherit;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

input:focus {
  border-color: #7885f5;
  box-shadow: 0 0 0 3px rgb(99 102 241 / 13%);
}

.add-controls input {
  width: 100%;
  height: 42px;
  padding: 0 12px;
  font-size: 13px;
}

.add-button {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 42px;
  padding: 0 16px;
  border: 0;
  border-radius: 10px;
  color: #fff;
  background: #5365e8;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.15s ease, transform 0.15s ease;
}

.add-button:hover {
  background: #4355d5;
}

.add-button:active {
  transform: translateY(1px);
}

.add-button span {
  font-size: 19px;
  line-height: 1;
}

.error-message {
  margin: 9px 0 0;
  color: #dc2626;
  font-size: 12px;
}

.lists-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 44px minmax(0, 1fr);
  align-items: start;
  gap: 16px;
}

.list-card {
  min-width: 0;
  overflow: hidden;
  border: 1px solid #e8eaf1;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 8px 28px rgb(28 39 78 / 5%);
}

.list-card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 19px 20px 15px;
}

.list-card-header h2 {
  margin: 0;
  color: #222b42;
  font-size: 16px;
  letter-spacing: -0.02em;
}

.list-card-header p {
  margin: 5px 0 0;
  color: #8a91a3;
  font-size: 12px;
}

.count-badge {
  display: inline-flex;
  min-width: 34px;
  height: 28px;
  align-items: center;
  justify-content: center;
  padding: 0 9px;
  border-radius: 9px;
  color: #54617e;
  background: #f0f2f7;
  font-size: 12px;
  font-weight: 800;
}

.count-badge--selected {
  color: #4e5ee0;
  background: #eef0ff;
}

.search-wrap {
  position: relative;
  margin: 0 16px 12px;
}

.search-wrap input {
  width: 100%;
  height: 38px;
  padding: 0 12px 0 36px;
  background: #fafbfe;
  font-size: 12px;
}

.search-icon {
  position: absolute;
  top: 12px;
  left: 13px;
  width: 11px;
  height: 11px;
  border: 1.7px solid #9aa2b4;
  border-radius: 50%;
  pointer-events: none;
}

.search-icon::after {
  position: absolute;
  right: -4px;
  bottom: -3px;
  width: 5px;
  height: 1.7px;
  border-radius: 2px;
  background: #9aa2b4;
  content: "";
  transform: rotate(45deg);
}

.list {
  height: 540px;
  overflow-y: auto;
  padding: 4px 12px 12px;
  border-top: 1px solid #f0f1f5;
  background: #fff;
  transition: background-color 0.15s ease;
}

.list.is-drag-over {
  background: #f4f6ff;
}

.list-item {
  position: relative;
  display: flex;
  height: 44px;
  align-items: center;
  justify-content: space-between;
  margin: 3px 0;
  padding: 0 10px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: #fff;
  cursor: grab;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.list-item:hover {
  border-color: #edf0f7;
  background: #fafbff;
}

.list-item:active {
  cursor: grabbing;
}

.number-badge {
  display: inline-flex;
  min-width: 34px;
  height: 27px;
  align-items: center;
  justify-content: center;
  padding: 0 9px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.drag-handle {
  color: #c2c7d3;
  font-size: 18px;
  line-height: 1;
  user-select: none;
}

.list-item.is-dragging {
  opacity: 0.4;
}

.list-item.drop-before {
  box-shadow: inset 0 2px 0 #5365e8;
}

.list-item.drop-after {
  box-shadow: inset 0 -2px 0 #5365e8;
}

.transfer-hint {
  display: flex;
  height: 48px;
  align-items: center;
  justify-content: center;
  margin-top: 235px;
  border: 1px solid #e4e7f0;
  border-radius: 50%;
  color: #7d88d7;
  background: #fff;
  box-shadow: 0 4px 14px rgb(28 39 78 / 6%);
}

.transfer-hint span {
  font-size: 20px;
}

.empty-hint {
  padding: 42px 16px;
  color: #9299aa;
  text-align: center;
  font-size: 13px;
}

@media (max-width: 900px) {
  .page {
    padding: 24px;
  }

  .lists-row {
    grid-template-columns: minmax(0, 1fr);
  }

  .transfer-hint {
    width: 44px;
    height: 44px;
    margin: 0 auto;
    transform: rotate(90deg);
  }

  .list {
    height: 420px;
  }
}

@media (max-width: 560px) {
  .page {
    padding: 18px 14px;
  }

  .page-header {
    flex-direction: column;
  }

  .save-status {
    max-width: 100%;
  }

  .add-form {
    padding: 14px;
  }

  .add-controls {
    flex-direction: column;
  }

  .add-button {
    width: 100%;
  }
}
</style>
