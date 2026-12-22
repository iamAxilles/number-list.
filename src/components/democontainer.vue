<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'

const API_URL = '/api/state'
const saveError = ref('')

let saveTimer = null

const CHUNK_SIZE = 20
const visibleLeftCount = ref(CHUNK_SIZE)
const visibleRightCount = ref(CHUNK_SIZE)

// Ссылки на контейнеры списков
const leftListEl = ref(null)
const rightListEl = ref(null)

function buildPayload() {
  return {
    leftIds: leftItems.value.map(item => item.id),
    rightIds: rightItems.value.map(item => item.id),
  }
}

const leftSearch = ref('')
const rightSearch = ref('')
const newNumber = ref('')
const error = ref('')

const leftItems = ref([])
const rightItems = ref([])
const isHydrated = ref(false)

// Состояние перетаскивания
const draggedItem = ref(null)
const dragSource = ref(null) // 'left' | 'right'
const dragOverState = ref({
  side: null, // 'left' | 'right' | null
  targetId: null, // id элемента, над которым курсор, или null (конец списка)
  position: 'after', // 'before' | 'after'
})

function saveState() {
  if (!isHydrated.value) return
  clearTimeout(saveTimer)
  saveTimer = setTimeout(async () => {
    try {
      const res = await fetch(API_URL, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload()),
      })
      if (!res.ok) throw new Error(res.status)
      saveError.value = ''
    } catch {
      saveError.value = 'Не удалось сохранить состояние на сервере'
    }
  }, 300)
}

async function loadState() {
  try {
    const res = await fetch(API_URL)
    if (!res.ok) throw new Error(res.status)

    const parsed = await res.json()

    leftItems.value = parsed.leftIds.map(id => ({
      id,
      name: `Элемент ${id}`,
    }))

    rightItems.value = parsed.rightIds.map(id => ({
      id,
      name: `Элемент ${id}`,
    }))
  } catch {
    saveError.value = 'Не удалось загрузить состояние с сервера'
  }
}

onMounted(async () => {
  await loadState()
  isHydrated.value = true
  await ensureScrollable('left')
  await ensureScrollable('right')
})

watch(
  [leftItems, rightItems],
  () => {
    leftItems.value.sort((a, b) => a.id - b.id)
    saveState()
  },
  { deep: true },
)

const filteredLeftItems = computed(() => {
  const query = String(leftSearch.value).trim()
  if (!query) return leftItems.value
  return leftItems.value.filter(item => String(item.id).includes(query))
})

const filteredRightItems = computed(() => {
  const query = String(rightSearch.value).trim()
  if (!query) return rightItems.value
  return rightItems.value.filter(item => String(item.id).includes(query))
})

// Видимые порции: рендерим только первые N отфильтрованных элементов
const pagedLeftItems = computed(() =>
  filteredLeftItems.value.slice(0, visibleLeftCount.value),
)
const pagedRightItems = computed(() =>
  filteredRightItems.value.slice(0, visibleRightCount.value),
)

function onListScroll(event, side) {
  const el = event.target
  // Доскроллили до ~50px от низа — добавляем следующую порцию
  if (el.scrollHeight - el.scrollTop - el.clientHeight > 50) return

  if (side === 'left') {
    if (visibleLeftCount.value < filteredLeftItems.value.length) {
      visibleLeftCount.value += CHUNK_SIZE
    }
  } else {
    if (visibleRightCount.value < filteredRightItems.value.length) {
      visibleRightCount.value += CHUNK_SIZE
    }
  }
}

// Если контент не выходит за границы контейнера — добираем порции,
// пока не появится прокрутка (или не закончатся элементы)
async function ensureScrollable(side) {
  await nextTick()
  const el = side === 'left' ? leftListEl.value : rightListEl.value
  const visible = side === 'left' ? visibleLeftCount : visibleRightCount
  const filtered = side === 'left' ? filteredLeftItems : filteredRightItems

  if (!el) return

  let guard = 0
  while (
    el.scrollHeight <= el.clientHeight &&
    visible.value < filtered.value.length &&
    guard++ < 200
  ) {
    visible.value += CHUNK_SIZE
    await nextTick()
  }
}

// При смене фильтра — сбрасываем порции и заново проверяем скролл
watch([leftSearch, rightSearch], () => {
  visibleLeftCount.value = CHUNK_SIZE
  visibleRightCount.value = CHUNK_SIZE
  ensureScrollable('left')
  ensureScrollable('right')
})

function addItem() {
  const id = Number(newNumber.value)

  if (!Number.isInteger(id) || id < 1) {
    error.value = 'Введите целый номер больше нуля.'
    return
  }

  const existsInLeft = leftItems.value.some(item => item.id === id)

  if (existsInLeft) {
    error.value = `Элемент ${id} уже есть слева.`
    return
  }

  leftItems.value.push({
    id,
    name: `Элемент ${id}`,
  })

  newNumber.value = ''
  error.value = ''
  ensureScrollable('left')
}

function startDrag(event, item, source) {
  draggedItem.value = item
  dragSource.value = source

  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(item.id))
  }
}

function onItemDragOver(event, side, targetItem) {
  if (!draggedItem.value) return
  if (draggedItem.value.id === targetItem.id && dragSource.value === side) {
    dragOverState.value = { side: null, targetId: null, position: 'after' }
    return
  }

  const rect = event.currentTarget.getBoundingClientRect()
  const isBefore = event.clientY < rect.top + rect.height / 2

  dragOverState.value = {
    side,
    targetId: targetItem.id,
    position: isBefore ? 'before' : 'after',
  }
}

function onListDragOver(side) {
  if (!draggedItem.value) return
  if (dragOverState.value.side === side && dragOverState.value.targetId !== null) return

  dragOverState.value = {
    side,
    targetId: null,
    position: 'after',
  }
}

function onListDragLeave(event, side) {
  const related = event.relatedTarget
  if (related && event.currentTarget.contains(related)) return

  if (dragOverState.value.side === side) {
    dragOverState.value = { side: null, targetId: null, position: 'after' }
  }
}

function handleDrop(targetSide, targetItem = null) {
  const item = draggedItem.value
  const sourceSide = dragSource.value
  const { targetId, position } = dragOverState.value

  if (!item || !sourceSide) {
    clearDragState()
    return
  }

  const sourceList = sourceSide === 'left' ? leftItems.value : rightItems.value
  const targetList = targetSide === 'left' ? leftItems.value : rightItems.value

  const sourceIndex = sourceList.findIndex(el => el.id === item.id)
  if (sourceIndex === -1) {
    clearDragState()
    return
  }
  const [movedItem] = sourceList.splice(sourceIndex, 1)

  const effectiveTargetId = targetItem ? targetItem.id : targetId
  let insertIndex = targetList.length

  if (effectiveTargetId !== null) {
    const targetIdx = targetList.findIndex(el => el.id === effectiveTargetId)
    if (targetIdx !== -1) {
      insertIndex = position === 'before' ? targetIdx : targetIdx + 1
    }
  }

  insertIndex = Math.max(0, Math.min(insertIndex, targetList.length))

  const existingIdx = targetList.findIndex(el => el.id === movedItem.id)
  if (existingIdx !== -1) {
    targetList.splice(existingIdx, 1)
    if (existingIdx < insertIndex) insertIndex--
  }

  targetList.splice(insertIndex, 0, movedItem)

  clearDragState()
}

function clearDragState() {
  draggedItem.value = null
  dragSource.value = null
  dragOverState.value = { side: null, targetId: null, position: 'after' }
}

function isDropIndicator(side, itemId, position) {
  return (
    dragOverState.value.side === side &&
    dragOverState.value.targetId === itemId &&
    dragOverState.value.position === position
  )
}
</script>

<template>
  <main class="page">
    <div class="controls">
      <form @submit.prevent="addItem">
        <input
          v-model="newNumber"
          type="number"
          min="1"
          step="1"
          placeholder="Номер нового элемента"
        >
        <button type="submit">Добавить</button>
        <p v-if="error" class="error">{{ error }}</p>
      </form>

      <div class="filters">
        <input
          v-model="leftSearch"
          class="left-search"
          type="number"
          min="1"
          step="1"
          placeholder="Фильтр левого списка по ID"
        >
        <input
          v-model="rightSearch"
          class="right-search"
          type="number"
          min="1"
          step="1"
          placeholder="Фильтр выбранных по ID"
        >
      </div>
    </div>

    <div class="lists-row">
      <!-- Левый контейнер -->
      <div
        ref="leftListEl"
        class="list"
        :class="{
          'is-drag-over': dragOverState.side === 'left' && dragOverState.targetId === null,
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
          {{ item.name }}
        </div>

        <div v-if="filteredLeftItems.length === 0" class="empty-hint">
          Ничего не найдено
        </div>
      </div>

      <!-- Правый контейнер -->
      <div
        ref="rightListEl"
        class="list list--right"
        :class="{
          'is-drag-over': dragOverState.side === 'right' && dragOverState.targetId === null,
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
          {{ item.name }}
        </div>

        <div v-if="rightItems.length === 0" class="empty-hint">
          Перетащите элементы сюда
        </div>
        <div v-else-if="filteredRightItems.length === 0" class="empty-hint">
          Нет выбранных элементов с таким ID
        </div>
      </div>
    </div>
  </main>
</template>

<style scoped>
.left-search {
  position: fixed;
  left: 32pc;
}
.right-search {
  position: fixed;
  right: 32pc;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 16px;
  align-items: center;
}

.filters {
  display: flex;
  gap: 8px;
}

.error {
  color: #dc2626;
  margin: 4px 0 0;
}

.lists-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 24px;
  width: 100%;
}

.list {
  height: 640px;
  width: 660px;
  overflow-y: auto;
  border: 1px solid #ccc;
  flex-shrink: 0;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.list--right {
  margin-left: auto;
}

.list.is-drag-over {
  border-color: #2563eb;
  background-color: #eff6ff;
}

.list-header {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 10px;
  background: #f8fafc;
  border-bottom: 1px solid #cbd5e1;
  font-size: 13px;
  font-weight: 600;
}

.list-item {
  position: relative;
  box-sizing: border-box;
  height: 32px;
  padding: 6px 10px;
  border-bottom: 1px solid #eee;
  cursor: grab;
  background: #fff;
}

.list-item:active {
  cursor: grabbing;
}

.list-item.is-dragging {
  opacity: 0.45;
}

.list-item.drop-before {
  box-shadow: inset 0 2px 0 #2563eb;
}

.list-item.drop-after {
  box-shadow: inset 0 -2px 0 #2563eb;
}

.empty-hint {
  padding: 20px;
  color: #888;
  text-align: center;
}
</style>
