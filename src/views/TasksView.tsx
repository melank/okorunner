import { useCallback, useEffect, useState } from 'react'
import type { Task } from '../db'
import { deletionConfirmCopy, type TaskDeletionMode } from '../taskDeletion'
import {
  addTask,
  deleteTask,
  isTaskPaused,
  isTaskSuggested,
  listVisibleTasks,
  previewTaskDeletion,
  setTaskPaused,
  updateTaskTitle,
} from '../tasks'
import { ScrollFade } from '../ScrollFade'
import { formatTauriError } from '../tauriRuntime'

type ConfirmingDelete = {
  taskId: number
  mode: TaskDeletionMode
}

export function TasksView() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [newTitle, setNewTitle] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editingTitle, setEditingTitle] = useState('')
  const [listError, setListError] = useState<string | null>(null)
  const [addError, setAddError] = useState<string | null>(null)
  const [titleError, setTitleError] = useState<{ taskId: number; message: string } | null>(null)
  const [isBusy, setIsBusy] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState<ConfirmingDelete | null>(null)

  const reload = useCallback(async () => {
    setListError(null)
    try {
      setTasks(await listVisibleTasks())
    } catch (loadError: unknown) {
      setListError(formatTauriError(loadError))
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  const runAction = useCallback(async (action: () => Promise<void>) => {
    setIsBusy(true)
    setListError(null)
    setAddError(null)
    try {
      await action()
      await reload()
    } catch (actionError: unknown) {
      setListError(formatTauriError(actionError))
    } finally {
      setIsBusy(false)
    }
  }, [reload])

  const saveTitle = useCallback(async (task: Task) => {
    const trimmed = editingTitle.trim()
    if (trimmed.length === 0 || trimmed === task.title) {
      setEditingId(null)
      setEditingTitle('')
      setTitleError(null)
      return
    }

    setEditingId(null)
    setEditingTitle('')
    setTasks((current) =>
      current.map((item) => (item.id === task.id ? { ...item, title: trimmed } : item)),
    )

    try {
      setTitleError(null)
      await updateTaskTitle(task.id, trimmed)
    } catch (actionError: unknown) {
      setTitleError({ taskId: task.id, message: formatTauriError(actionError) })
      await reload()
    }
  }, [editingTitle, reload])

  const cancelEditing = useCallback(() => {
    setEditingId(null)
    setEditingTitle('')
    setTitleError(null)
  }, [])

  return (
    <section className="card card--tasks" aria-label="タスク管理">
      <ScrollFade className="card__scroll">
        <div className="card__section">
          <h2 className="card__heading">タスク一覧</h2>
          <p className="card__hint">
            タスク名をクリックして名称を変更できます。「しばらくは出さない」にすると提案に出なくなります（一覧には残ります）。
          </p>
        </div>

        {listError !== null && <p className="form-error">{listError}</p>}

        <ul className="task-list">
        {tasks.map((task) => (
          <li key={task.id} className="task-item">
            <div className="task-item__header">
              <div className="task-item__title-field">
                {editingId === task.id ? (
                  <input
                    className={
                      isTaskSuggested(task)
                        ? 'task-item__title-input'
                        : 'task-item__title-input task-item__title-input--inactive'
                    }
                    value={editingTitle}
                    size={Math.max(editingTitle.length, 1)}
                    disabled={isBusy}
                    aria-label="タスク名"
                    autoFocus
                    onChange={(event) => {
                      setEditingTitle(event.target.value)
                      setTitleError(null)
                    }}
                    onFocus={(event) => event.target.select()}
                    onBlur={() => {
                      void saveTitle(task)
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        void saveTitle(task)
                      }
                      if (event.key === 'Escape') {
                        event.preventDefault()
                        cancelEditing()
                      }
                    }}
                  />
                ) : (
                  <button
                    className={
                      isTaskSuggested(task)
                        ? 'task-item__title-btn'
                        : 'task-item__title-btn task-item__title-btn--inactive'
                    }
                    type="button"
                    disabled={isBusy}
                    title="クリックして名称を変更"
                    aria-label={`${task.title}（クリックして名称を変更）`}
                    onClick={() => {
                      setEditingId(task.id)
                      setEditingTitle(task.title)
                      setTitleError(null)
                    }}
                  >
                    {task.title}
                  </button>
                )}
              </div>
              <div className="task-item__meta">
                <label className="task-item__toggle">
                  <input
                    type="checkbox"
                    checked={isTaskPaused(task)}
                    disabled={isBusy}
                    onChange={() => void runAction(async () => {
                      await setTaskPaused(task.id, !isTaskPaused(task))
                    })}
                  />
                  しばらくは出さない
                </label>
                <button
                  className="task-item__delete"
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    void previewTaskDeletion(task.id)
                      .then((mode) => {
                        setConfirmingDelete({ taskId: task.id, mode })
                      })
                      .catch((loadError: unknown) => {
                        setListError(formatTauriError(loadError))
                      })
                  }}
                >
                  削除
                </button>
              </div>
            </div>
            {titleError?.taskId === task.id && (
              <p className="form-error task-item__error">{titleError.message}</p>
            )}
            {confirmingDelete?.taskId === task.id && (() => {
              const copy = deletionConfirmCopy(confirmingDelete.mode, task.title)

              return (
              <div
                className={
                  confirmingDelete.mode === 'physical'
                    ? 'task-item__confirm task-item__confirm--physical'
                    : 'task-item__confirm task-item__confirm--logical'
                }
                role="alertdialog"
                aria-labelledby={`delete-${task.id}`}
              >
                <p className="task-item__confirm-text" id={`delete-${task.id}`}>
                  {copy.message}
                </p>
                <div className="task-item__confirm-actions">
                  <button
                    className="btn btn--secondary"
                    type="button"
                    disabled={isBusy}
                    onClick={() => setConfirmingDelete(null)}
                  >
                    キャンセル
                  </button>
                  <button
                    className={
                      confirmingDelete.mode === 'physical'
                        ? 'btn btn--danger'
                        : 'btn btn--primary'
                    }
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      void runAction(async () => {
                        await deleteTask(task.id)
                        setConfirmingDelete(null)
                        if (editingId === task.id) {
                          setEditingId(null)
                        }
                      })
                    }}
                  >
                    {copy.confirmLabel}
                  </button>
                </div>
              </div>
              )
            })()}
          </li>
        ))}
        </ul>
      </ScrollFade>

      <div className="task-form-footer">
        {addError !== null && (
          <p className="form-error task-form-footer__error" id="task-add-error" role="alert">
            {addError}
          </p>
        )}
        <form
          className="task-form"
          onSubmit={(event) => {
            event.preventDefault()
            void (async () => {
              setIsBusy(true)
              setAddError(null)
              setListError(null)
              try {
                await addTask(newTitle)
                setNewTitle('')
                await reload()
              } catch (actionError: unknown) {
                setAddError(formatTauriError(actionError))
              } finally {
                setIsBusy(false)
              }
            })()
          }}
        >
          <input
            className="field-input"
            value={newTitle}
            placeholder="新しいタスク"
            disabled={isBusy}
            aria-invalid={addError !== null}
            aria-describedby={addError !== null ? 'task-add-error' : undefined}
            onChange={(event) => {
              setNewTitle(event.target.value)
              setAddError(null)
            }}
          />
          <button className="btn btn--primary" type="submit" disabled={isBusy || newTitle.trim().length === 0}>
            追加
          </button>
        </form>
      </div>
    </section>
  )
}
