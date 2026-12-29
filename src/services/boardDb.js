import { openDB } from 'idb';

let connection;

function database() {
  connection ??= openDB('taskflow-board-v12', 1, {
    upgrade(db) {
      // snapshots — останній підтверджений сервером список карток.
      db.createObjectStore('snapshots');
      // outbox — ще не підтверджені наміри користувача.
      db.createObjectStore('outbox', { keyPath: ['owner', 'taskId'] });
    },
  });
  return connection;
}

export async function readBoard(owner) {
  const db = await database();
  const tx = db.transaction(['snapshots', 'outbox']);
  const [cards, pending] = await Promise.all([
    tx.objectStore('snapshots').get(owner),
    tx.objectStore('outbox').getAll(IDBKeyRange.bound([owner], [owner, []])),
  ]);
  return { cards: cards ?? [], pending };
}

// add() приймає лише одну незавершену зміну для картки цього власника.
export async function enqueue(owner, card, status) {
  const db = await database();
  await db.add('outbox', {
    owner,
    taskId: card.id,
    title: card.title,
    status,
    version: card.status_version,
    key: crypto.randomUUID(),
  });
}

// Знімок і рішення щодо черги записуються однією транзакцією.
export async function settle(owner, decisions, cards) {
  const db = await database();
  const tx = db.transaction(['snapshots', 'outbox'], 'readwrite');
  const outbox = tx.objectStore('outbox');
  await tx.objectStore('snapshots').put(cards, owner);
  for (const { edit, issue, issueStatus } of decisions) {
    const current = await outbox.get([owner, edit.taskId]);
    // Інший ключ означає, що це вже нова зміна: її не чіпаємо.
    if (current?.key !== edit.key) continue;
    if (issue) await outbox.put({ ...current, issue, issueStatus });
    else await outbox.delete([owner, edit.taskId]);
  }
  await tx.done;
}

// Користувач прийняв стан сервера: намір більше не потрібен.
export async function discard(owner, taskId, key) {
  const db = await database();
  const tx = db.transaction('outbox', 'readwrite');
  const current = await tx.store.get([owner, taskId]);
  if (current?.key === key) await tx.store.delete([owner, taskId]);
  await tx.done;
}
