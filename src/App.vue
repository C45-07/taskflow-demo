<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { useAuthStore } from './stores/auth.js';
import AuthPage from './pages/AuthPage.vue';
import KanbanPage from './pages/KanbanPage.vue';
import SecureWorkspace from './pages/SecureWorkspace.vue';

const auth = useAuthStore();
const error = ref('');
const view = ref('board');
const unauthorized = () => auth.expire();
// Після входу під іншим акаунтом знову відкривається дошка.
watch(() => auth.user?.id, () => { view.value = 'board'; });

// Приватна дошка відкривається лише після перевірки сесії сервером.
async function check() {
  error.value = '';
  try { await auth.restore(); }
  catch { error.value = 'Не вдалося перевірити сесію: немає зв’язку'; }
}

onMounted(() => {
  window.addEventListener('taskflow:unauthorized', unauthorized);
  check();
});
onUnmounted(() => window.removeEventListener('taskflow:unauthorized', unauthorized));
</script>

<template>
  <f7-app name="TaskFlow" theme="auto">
    <f7-view main>
      <f7-page>
        <f7-navbar title="TaskFlow" />
        <f7-block v-if="!auth.ready">Перевірка сесії…</f7-block>
        <f7-block v-else-if="error">
          <p role="alert">{{ error }}.</p>
          <f7-button fill @click="check">Повторити</f7-button>
        </f7-block>
        <template v-else-if="auth.authenticated">
          <f7-block>
            <f7-segmented strong>
              <f7-button :active="view === 'board'" @click="view = 'board'">Дошка</f7-button>
              <f7-button :active="view === 'data'" @click="view = 'data'">Завдання і проєкти</f7-button>
            </f7-segmented>
          </f7-block>
          <KanbanPage v-if="view === 'board'" :key="auth.user.id" :owner="auth.user.id" />
          <SecureWorkspace v-else :key="auth.user.id" />
        </template>
        <AuthPage v-else />
      </f7-page>
    </f7-view>
  </f7-app>
</template>

<style>
/* Вузька колонка: форми не розтягуються на всю ширину екрана. */
.page-content > * { max-width: 640px; margin-left: auto; margin-right: auto; }
.page-content > .kanban { max-width: 900px; }
</style>
