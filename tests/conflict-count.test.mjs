import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isStatusConflict } from '../src/services/statusConflict.js';

const conflict = 'Статус змінився в іншій вкладці.';
const missing = 'Завдання більше недоступне.';
const count = (queue) => queue.filter(isStatusConflict).length;

test('новий запис із кодом 409 є конфліктом', () => {
  assert.equal(isStatusConflict({ issueStatus: 409, issue: conflict }), true);
});

test('404 та ще не надіслана зміна не є конфліктом', () => {
  assert.equal(isStatusConflict({ issueStatus: 404, issue: missing }), false);
  assert.equal(isStatusConflict({ status: 'done', version: 0 }), false);
});

test('раніше збережені записи розпізнаються за текстом', () => {
  assert.equal(isStatusConflict({ issue: conflict }), true);
  assert.equal(isStatusConflict({ issue: missing }), false);
});

test('лічильник зменшується після прийняття рішень', () => {
  let queue = [
    { key: 'a', issueStatus: 409, issue: conflict },
    { key: 'b', issueStatus: 409, issue: conflict },
  ];
  assert.equal(count(queue), 2);
  queue = queue.filter((edit) => edit.key !== 'a');
  assert.equal(count(queue), 1);
  queue = queue.filter((edit) => edit.key !== 'b');
  assert.equal(count(queue), 0);
});
