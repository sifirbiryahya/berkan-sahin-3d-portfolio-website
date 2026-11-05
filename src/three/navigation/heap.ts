/**
 * A binary min-heap of integers ordered by a numeric priority. Entries are never updated in place:
 * A* pushes a node again with its better priority and skips the stale entry when it is popped.
 */
export class MinHeap {
  private readonly items: number[] = [];
  private readonly priorities: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: number, priority: number): void {
    let child = this.items.length;
    this.items.push(item);
    this.priorities.push(priority);
    while (child > 0) {
      const parent = (child - 1) >> 1;
      if ((this.priorities[parent] ?? Infinity) <= priority) break;
      this.move(parent, child);
      child = parent;
    }
    this.items[child] = item;
    this.priorities[child] = priority;
  }

  /** Removes and returns the item with the smallest priority (undefined when empty). */
  pop(): number | undefined {
    const top = this.items[0];
    const lastItem = this.items.pop();
    const lastPriority = this.priorities.pop();
    if (top === undefined || lastItem === undefined || lastPriority === undefined) return top;
    if (this.items.length === 0) return top;

    let parent = 0;
    const length = this.items.length;
    for (;;) {
      const left = parent * 2 + 1;
      if (left >= length) break;
      const right = left + 1;
      const smaller =
        right < length && (this.priorities[right] ?? Infinity) < (this.priorities[left] ?? Infinity)
          ? right
          : left;
      if ((this.priorities[smaller] ?? Infinity) >= lastPriority) break;
      this.move(smaller, parent);
      parent = smaller;
    }
    this.items[parent] = lastItem;
    this.priorities[parent] = lastPriority;
    return top;
  }

  private move(from: number, to: number): void {
    this.items[to] = this.items[from] ?? 0;
    this.priorities[to] = this.priorities[from] ?? 0;
  }
}
