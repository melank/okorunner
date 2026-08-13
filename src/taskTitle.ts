export const DUPLICATE_VISIBLE_TASK_TITLE_MESSAGE = '同じ名称のタスクがすでにあります'

/** 可視タスク（deleted=0）同士で title が重複しているか */
export function hasDuplicateVisibleTaskTitle(
  tasks: Array<{ id: number; title: string }>,
  title: string,
  excludeTaskId?: number,
): boolean {
  return tasks.some(
    (task) => task.title === title && task.id !== excludeTaskId,
  )
}
