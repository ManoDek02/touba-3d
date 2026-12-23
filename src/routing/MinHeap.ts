/** File de priorité : `pop` renvoie toujours l'élément de plus petite priorité. */
export class MinHeap<T> {
  private readonly items: { value: T; priority: number }[] = []

  push(value: T, priority: number) {
    const { items } = this
    let i = items.length
    items.push({ value, priority })
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (items[parent].priority <= items[i].priority) break
      ;[items[parent], items[i]] = [items[i], items[parent]]
      i = parent
    }
  }

  pop(): T | undefined {
    const { items } = this
    const top = items[0]
    const last = items.pop()
    if (!top || !last) return undefined
    if (items.length > 0) {
      items[0] = last
      let i = 0
      for (;;) {
        let smallest = i
        for (const child of [2 * i + 1, 2 * i + 2]) {
          if (child < items.length && items[child].priority < items[smallest].priority) smallest = child
        }
        if (smallest === i) break
        ;[items[smallest], items[i]] = [items[i], items[smallest]]
        i = smallest
      }
    }
    return top.value
  }
}
