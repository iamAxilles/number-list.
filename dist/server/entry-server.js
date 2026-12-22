import { renderToString, ssrInterpolate, ssrRenderAttr, ssrRenderAttrs, ssrRenderClass, ssrRenderComponent, ssrRenderList, ssrRenderStyle } from "vue/server-renderer";
import { computed, createSSRApp, mergeProps, nextTick, onMounted, onUnmounted, reactive, ref, useSSRContext, watch } from "vue";
// \0plugin-vue:export-helper
var _plugin_vue_export_helper_default = (sfc, props) => {
	const target = sfc.__vccOpts || sfc;
	for (const [key, val] of props) target[key] = val;
	return target;
};
// src/components/Rightcontainer.vue
var CHUNK_SIZE = 20;
var SAVE_INTERVAL = 1e4;
var _sfc_main$1 = {
	__name: "Rightcontainer",
	__ssrInlineRender: true,
	setup(__props) {
		const saveError = ref("");
		const error = ref("");
		const newNumber = ref("");
		const leftSearch = ref("");
		const rightSearch = ref("");
		const createList = () => ({
			items: [],
			total: 0,
			count: 0,
			loading: null,
			version: 0
		});
		const lists = reactive({
			left: createList(),
			right: createList()
		});
		const searches = {
			left: leftSearch,
			right: rightSearch
		};
		const pagedLeftItems = computed(() => lists.left.items);
		const pagedRightItems = computed(() => lists.right.items);
		const leftListEl = ref(null);
		const rightListEl = ref(null);
		const draggedItem = ref(null);
		ref(null);
		const emptyDragOver = () => ({
			side: null,
			targetId: null,
			position: "after"
		});
		const dragOverState = ref(emptyDragOver());
		const colorPalette = [
			{
				backgroundColor: "#dbeafe",
				color: "#1d4ed8"
			},
			{
				backgroundColor: "#ccfbf1",
				color: "#0f766e"
			},
			{
				backgroundColor: "#ede9fe",
				color: "#6d28d9"
			},
			{
				backgroundColor: "#fef3c7",
				color: "#b45309"
			},
			{
				backgroundColor: "#ffe4e6",
				color: "#be123c"
			},
			{
				backgroundColor: "#dcfce7",
				color: "#15803d"
			}
		];
		const numberBadgeStyle = (id) => colorPalette[id % colorPalette.length];
		let queue = [];
		let sending = null;
		let saveTimer = null;
		function flush(keepalive = false) {
			if (sending) return sending;
			if (!queue.length) return Promise.resolve(true);
			const ops = queue;
			queue = [];
			sending = fetch("/api/state", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ ops }),
				keepalive
			}).then((res) => {
				if (!res.ok) throw new Error(`HTTP ${res.status}`);
				saveError.value = "";
				return true;
			}).catch(() => {
				queue = ops.concat(queue);
				saveError.value = "Не удалось сохранить состояние на сервере";
				return false;
			}).finally(() => {
				sending = null;
			});
			return sending;
		}
		async function flushAll() {
			while (queue.length || sending) if (!await flush()) return false;
			return true;
		}
		const onPageHide = () => flush(true);
		async function load(side, reset = false) {
			const list = lists[side];
			if (reset) {
				Object.assign(list, {
					items: [],
					total: 0,
					loading: null
				});
				list.version++;
			} else if (list.loading || list.items.length >= list.total) return;
			const token = Symbol();
			list.loading = token;
			let outdated = false;
			try {
				if (!await flushAll()) return;
				if (list.loading !== token) return;
				const version = list.version;
				const params = new URLSearchParams({
					side,
					q: String(searches[side].value),
					offset: list.items.length,
					limit: CHUNK_SIZE
				});
				const res = await fetch(`/api/items?${params}`);
				if (!res.ok) throw new Error(`HTTP ${res.status}`);
				const data = await res.json();
				if (list.loading !== token) return;
				if (version !== list.version) {
					outdated = true;
					return;
				}
				list.items.push(...data.ids.map((id) => ({ id })));
				list.total = data.total;
				list.count = data.count;
			} catch {
				saveError.value = "Не удалось загрузить данные с сервера";
			} finally {
				if (list.loading === token) {
					list.loading = null;
					if (outdated) load(side, list.items.length === 0);
				}
			}
		}
		async function fill(side, reset = false) {
			await load(side, reset);
			await nextTick();
			const el = side === "left" ? leftListEl.value : rightListEl.value;
			const list = lists[side];
			while (el && el.scrollHeight <= el.clientHeight && list.items.length < list.total) {
				const before = list.items.length;
				await load(side);
				await nextTick();
				if (list.items.length === before) break;
			}
		}
		for (const side of ["left", "right"]) {
			let timer = null;
			watch(searches[side], () => {
				clearTimeout(timer);
				timer = setTimeout(() => fill(side, true), 300);
			});
		}
		onMounted(() => {
			fill("left", true);
			fill("right", true);
			saveTimer = setInterval(flush, SAVE_INTERVAL);
			window.addEventListener("pagehide", onPageHide);
		});
		onUnmounted(() => {
			clearInterval(saveTimer);
			window.removeEventListener("pagehide", onPageHide);
			flush();
		});
		function isDropIndicator(side, itemId, position) {
			const s = dragOverState.value;
			return s.side === side && s.targetId === itemId && s.position === position;
		}
		return (_ctx, _push, _parent, _attrs) => {
			_push(`<main${ssrRenderAttrs(mergeProps({ class: "page" }, _attrs))} data-v-78dec750><header class="page-header" data-v-78dec750><div data-v-78dec750><p class="eyebrow" data-v-78dec750>УПРАВЛЕНИЕ СПИСКАМИ</p><h1 data-v-78dec750>Списки элементов</h1><p class="subtitle" data-v-78dec750> Перетаскивайте номера между списками. </p></div><div class="${ssrRenderClass([{ "save-status--error": saveError.value }, "save-status"])}" data-v-78dec750><span class="status-dot" data-v-78dec750></span> ${ssrInterpolate(saveError.value || "Состояние сохраняется автоматически")}</div></header><section class="toolbar" data-v-78dec750><form class="add-form" data-v-78dec750><label class="field-label" for="new-number" data-v-78dec750>Добавить номер</label><div class="add-controls" data-v-78dec750><input id="new-number"${ssrRenderAttr("value", newNumber.value)} type="number" min="1" step="1" placeholder="Например, 42" data-v-78dec750><button class="add-button" type="submit" data-v-78dec750><span aria-hidden="true" data-v-78dec750>+</span> Добавить </button></div>`);
			if (error.value) _push(`<p class="error-message" data-v-78dec750>${ssrInterpolate(error.value)}</p>`);
			else _push(`<!---->`);
			_push(`</form></section><section class="lists-row" data-v-78dec750><article class="list-card" data-v-78dec750><header class="list-card-header" data-v-78dec750><div data-v-78dec750><h2 data-v-78dec750>Доступные</h2><p data-v-78dec750>Перетащите номер в выбранные</p></div><span class="count-badge" data-v-78dec750>${ssrInterpolate(lists.left.total)}</span></header><div class="search-wrap" data-v-78dec750><span class="search-icon" aria-hidden="true" data-v-78dec750></span><input${ssrRenderAttr("value", leftSearch.value)} type="number" min="1" step="1" placeholder="Поиск" aria-label="Поиск в доступных элементах" data-v-78dec750></div><div class="${ssrRenderClass([{ "is-drag-over": dragOverState.value.side === "left" && dragOverState.value.targetId === null }, "list"])}" data-v-78dec750><!--[-->`);
			ssrRenderList(pagedLeftItems.value, (item) => {
				_push(`<div class="${ssrRenderClass([{
					"drop-before": isDropIndicator("left", item.id, "before"),
					"drop-after": isDropIndicator("left", item.id, "after"),
					"is-dragging": draggedItem.value?.id === item.id
				}, "list-item"])}" draggable="true" data-v-78dec750><span class="number-badge" style="${ssrRenderStyle(numberBadgeStyle(item.id))}" data-v-78dec750>${ssrInterpolate(item.id)}</span><span class="drag-handle" aria-hidden="true" data-v-78dec750>⠿</span></div>`);
			});
			_push(`<!--]-->`);
			if (!lists.left.loading && lists.left.total === 0) _push(`<div class="empty-hint" data-v-78dec750> Ничего не найдено </div>`);
			else _push(`<!---->`);
			_push(`</div></article><div class="transfer-hint" aria-hidden="true" data-v-78dec750><span data-v-78dec750>⇄</span></div><article class="list-card" data-v-78dec750><header class="list-card-header" data-v-78dec750><div data-v-78dec750><h2 data-v-78dec750>Выбранные</h2><p data-v-78dec750>Ваш список выбранных номеров</p></div><span class="count-badge count-badge--selected" data-v-78dec750>${ssrInterpolate(lists.right.total)}</span></header><div class="search-wrap" data-v-78dec750><span class="search-icon" aria-hidden="true" data-v-78dec750></span><input${ssrRenderAttr("value", rightSearch.value)} type="number" min="1" step="1" placeholder="Поиск" aria-label="Поиск в выбранных элементах" data-v-78dec750></div><div class="${ssrRenderClass([{ "is-drag-over": dragOverState.value.side === "right" && dragOverState.value.targetId === null }, "list"])}" data-v-78dec750><!--[-->`);
			ssrRenderList(pagedRightItems.value, (item) => {
				_push(`<div class="${ssrRenderClass([{
					"drop-before": isDropIndicator("right", item.id, "before"),
					"drop-after": isDropIndicator("right", item.id, "after"),
					"is-dragging": draggedItem.value?.id === item.id
				}, "list-item"])}" draggable="true" data-v-78dec750><span class="number-badge" style="${ssrRenderStyle(numberBadgeStyle(item.id))}" data-v-78dec750>${ssrInterpolate(item.id)}</span><span class="drag-handle" aria-hidden="true" data-v-78dec750>⠿</span></div>`);
			});
			_push(`<!--]-->`);
			if (lists.right.count === 0) _push(`<div class="empty-hint" data-v-78dec750> Перетащите номера сюда </div>`);
			else if (!lists.right.loading && lists.right.total === 0) _push(`<div class="empty-hint" data-v-78dec750> Нет выбранных номеров с таким ID </div>`);
			else _push(`<!---->`);
			_push(`</div></article></section></main>`);
		};
	}
};
var _sfc_setup$1 = _sfc_main$1.setup;
_sfc_main$1.setup = (props, ctx) => {
	const ssrContext = useSSRContext();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("src/components/Rightcontainer.vue");
	return _sfc_setup$1 ? _sfc_setup$1(props, ctx) : void 0;
};
var Rightcontainer_default = /*#__PURE__*/ _plugin_vue_export_helper_default(_sfc_main$1, [["__scopeId", "data-v-78dec750"]]);
// src/App.vue
var _sfc_main = {
	__name: "App",
	__ssrInlineRender: true,
	setup(__props) {
		return (_ctx, _push, _parent, _attrs) => {
			_push(ssrRenderComponent(Rightcontainer_default, _attrs, null, _parent));
		};
	}
};
var _sfc_setup = _sfc_main.setup;
_sfc_main.setup = (props, ctx) => {
	const ssrContext = useSSRContext();
	(ssrContext.modules || (ssrContext.modules = /* @__PURE__ */ new Set())).add("src/App.vue");
	return _sfc_setup ? _sfc_setup(props, ctx) : void 0;
};
// src/main.js
function createApp() {
	return { app: createSSRApp(_sfc_main) };
}
// src/entry-server.js
/**
* @param {string} _url
*/
async function render(_url) {
	const { app } = createApp();
	return { html: await renderToString(app, {}) };
}
export { render };
