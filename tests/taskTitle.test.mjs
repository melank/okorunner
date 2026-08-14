import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DUPLICATE_VISIBLE_TASK_TITLE_MESSAGE,
  hasDuplicateVisibleTaskTitle,
} from '../src/taskTitle.ts'

test('hasDuplicateVisibleTaskTitle should detect the same title among visible tasks', () => {
  const tasks = [
    { id: 1, title: '洗濯' },
    { id: 2, title: '掃除' },
  ]

  assert.equal(hasDuplicateVisibleTaskTitle(tasks, '洗濯'), true)
  assert.equal(hasDuplicateVisibleTaskTitle(tasks, '掃除'), true)
  assert.equal(hasDuplicateVisibleTaskTitle(tasks, '読書'), false)
})

test('hasDuplicateVisibleTaskTitle should ignore the task being renamed', () => {
  const tasks = [
    { id: 1, title: '洗濯' },
    { id: 2, title: '掃除' },
  ]

  assert.equal(hasDuplicateVisibleTaskTitle(tasks, '洗濯', 1), false)
  assert.equal(hasDuplicateVisibleTaskTitle(tasks, '洗濯', 2), true)
})

test('hasDuplicateVisibleTaskTitle should treat titles as case-sensitive exact matches', () => {
  const tasks = [{ id: 1, title: 'Todo' }]

  assert.equal(hasDuplicateVisibleTaskTitle(tasks, 'Todo'), true)
  assert.equal(hasDuplicateVisibleTaskTitle(tasks, 'todo'), false)
  assert.equal(hasDuplicateVisibleTaskTitle(tasks, ' Todo '), false)
})

test('duplicate title message should stay user-facing Japanese', () => {
  assert.match(DUPLICATE_VISIBLE_TASK_TITLE_MESSAGE, /同じ名称/)
})
