<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { discard, enqueue, readBoard } from '../services/boardDb.js';
import { syncBoard } from '../services/syncBoard.js';
import { isStatusConflict } from '../services/statusConflict.js';
import { session } from '../services/secureApi.js';

const props = defineProps({ owner: { type: String, required: true } });

const columns = [
  { status: 'todo', title: 'Нові' },
  { status: 'in_progress', title: 'У роботі' },
  { status: 'done', title: 'Виконано' },
];
const titleOf = (status) => columns.find((c) => c.status === status).title;

const cards = ref([]);
const pending = ref([]);
const online = ref(navigator.onLine);
const error = ref('');

const issues = computed(() => pending.value.filter((edit) => edit.issue));
// Скільки змін у черзі сервер відхилив через розбіжність статусів.
const conflictCount = computed(() => pending.value.filter(isStatusConflict).length);

// Намір накладається поверх підтвердженого знімка.
const board = computed(() => cards.value.map((card) => {
  const edit = pending.value.find((item) => item.taskId === card.id);
  if (!edit) return { ...card, shown: card.status, mark: '' };
  return {
    ...card,
    shown: edit.issue ? card.status : edit.status,
    mark: edit.issue ? 'Конфлікт' : 'Очікує',
  };
}));

async function refresh() {
  const data = await readBoard(props.owner);
  cards.value = data.cards;
  pending.value = data.pending;
}

async function sync() {
  error.value = '';
  if (navigator.onLine) {
    try { await syncBoard(props.owner, session.get()); }
    catch (e) {
      error.value = e.status
        ? e.message
        : 'Немає зв’язку з сервером. Зміни залишаються в черзі.';
    }
  }
  await refresh();
}

async function move(card, status) {
  if (status === card.shown) return;
  await enqueue(props.owner, card, status);
  await refresh();
  await sync();
}

async function accept(edit) {
  await discard(props.owner, edit.taskId, edit.key);
  await sync();
}

function network() {
  online.value = navigator.onLine;
  if (online.value) sync();
}

onMounted(async () => {
  window.addEventListener('online', network);
  window.addEventListener('offline', network);
  await refresh();
  await sync();
});
onUnmounted(() => {
  window.removeEventListener('online', network);
  window.removeEventListener('offline', network);
});
</script>

<template>
  <div class="kanban">
    <p class="state">{{ online ? 'Онлайн' : 'Офлайн' }} · У черзі: {{ pending.length }} · Конфліктів: {{ conflictCount }}</p>
    <f7-button outline @click="sync">Синхронізувати</f7-button>
    <p v-if="error" role="alert">{{ error }}</p>

    <div v-for="edit in issues" :key="edit.key" class="issue" role="alert">
      <p><b>{{ edit.title }}</b> · {{ edit.issue }}</p>
      <p>Ваш вибір: {{ titleOf(edit.status) }}.</p>
      <button type="button" class="button button-outline" @click="accept(edit)">
        Прийняти стан сервера
      </button>
    </div>

    <div class="columns-board">
      <section v-for="column in columns" :key="column.status">
        <h3>{{ column.title }}</h3>
        <p v-if="!board.some((c) => c.shown === column.status)">Немає карток</p>
        <article v-for="card in board.filter((c) => c.shown === column.status)" :key="card.id">
          <b>{{ card.title }}</b>
          <small v-if="card.mark">{{ card.mark }}</small>
          <label>Статус
            <select :value="card.shown" :disabled="Boolean(card.mark)"
              @change="move(card, $event.target.value)">
              <option v-for="c in columns" :key="c.status" :value="c.status">{{ c.title }}</option>
            </select>
          </label>
        </article>
      </section>
    </div>
  </div>
</template>

<style scoped>
.kanban { padding: 0 16px; }
.state { margin: 8px 0; }
.issue { background: #fef3c7; border-radius: 10px; padding: 4px 12px 12px; margin-top: 12px; }
.columns-board { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-top: 12px; }
section { background: #eef3f8; border-radius: 10px; padding: 0 8px 8px; }
h3 { font-size: 14px; }
article { background: #fff; border-radius: 8px; padding: 8px; margin-bottom: 8px; display: grid; gap: 4px; }
select { display: block; width: 100%; border: 1px solid #999; border-radius: 6px; padding: 4px; }
@media (max-width: 600px) { .columns-board { grid-template-columns: 1fr; } }
</style>
