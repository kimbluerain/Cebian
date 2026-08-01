import { describe, expect, it, vi } from 'vitest';
import {
  appendAttachmentWithinLimit,
  availableAttachmentSlots,
  PendingAttachmentReadQueue,
  getFileDragTransition,
  hasSendableChatContent,
  hasFileDataTransfer,
  updateFileDragDepth,
} from '@/lib/agent/attachments';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

describe('PendingAttachmentReadQueue', () => {
  it('waits for pending reads before becoming idle', async () => {
    const read = deferred<string>();
    const committed: string[] = [];
    const queue = new PendingAttachmentReadQueue<string>(10);

    expect(queue.enqueue(0, [{ read: () => read.promise, commit: value => committed.push(value) }])).toBe(1);
    const idle = queue.waitForIdle();
    let isIdle = false;
    void idle.then(() => { isIdle = true; });

    await Promise.resolve();
    expect(isIdle).toBe(false);

    read.resolve('attachment');
    await idle;
    expect(committed).toEqual(['attachment']);
  });

  it('reserves capacity synchronously and commits multiple batches in selection order', async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const third = deferred<string>();
    const committed: string[] = [];
    const queue = new PendingAttachmentReadQueue<string>(2);
    const job = (read: ReturnType<typeof deferred<string>>) => ({
      read: () => read.promise,
      commit: (value: string) => committed.push(value),
    });

    expect(queue.enqueue(0, [job(first)])).toBe(1);
    expect(queue.enqueue(0, [job(second), job(third)])).toBe(1);
    expect(queue.pendingCount).toBe(2);

    second.resolve('second');
    await Promise.resolve();
    expect(committed).toEqual([]);

    first.resolve('first');
    await queue.waitForIdle();
    expect(committed).toEqual(['first', 'second']);
    expect(queue.pendingCount).toBe(0);
  });

  it('settles failed reads without blocking later files', async () => {
    const failed = deferred<string>();
    const next = deferred<string>();
    const committed: string[] = [];
    const onError = vi.fn();
    const queue = new PendingAttachmentReadQueue<string>(10);

    queue.enqueue(0, [
      { read: () => failed.promise, commit: value => committed.push(value), onError },
      { read: () => next.promise, commit: value => committed.push(value) },
    ]);
    next.resolve('next');
    failed.reject(new Error('read failed'));

    await queue.waitForIdle();
    expect(onError).toHaveBeenCalledOnce();
    expect(committed).toEqual(['next']);
    expect(queue.pendingCount).toBe(0);
  });

  it('continues flushing and resolves waiters when commit throws', async () => {
    const committed: string[] = [];
    const queue = new PendingAttachmentReadQueue<string>(10);

    queue.enqueue(0, [
      { read: async () => 'broken', commit: () => { throw new Error('commit failed'); } },
      { read: async () => 'next', commit: value => committed.push(value) },
    ]);

    await queue.waitForIdle();
    expect(committed).toEqual(['next']);
    expect(queue.pendingCount).toBe(0);
  });

  it('continues flushing and resolves waiters when onError throws', async () => {
    const committed: string[] = [];
    const queue = new PendingAttachmentReadQueue<string>(10);

    queue.enqueue(0, [
      {
        read: async () => { throw new Error('read failed'); },
        commit: () => undefined,
        onError: () => { throw new Error('error handler failed'); },
      },
      { read: async () => 'next', commit: value => committed.push(value) },
    ]);

    await queue.waitForIdle();
    expect(committed).toEqual(['next']);
    expect(queue.pendingCount).toBe(0);
  });

  it('cancels pending reads so an old session cannot commit late results', async () => {
    const oldRead = deferred<string>();
    const commit = vi.fn();
    const queue = new PendingAttachmentReadQueue<string>(10);

    queue.enqueue(0, [{ read: () => oldRead.promise, commit }]);
    const oldIdle = queue.waitForIdle();
    queue.cancel();
    await oldIdle;

    oldRead.resolve('old attachment');
    await Promise.resolve();
    expect(commit).not.toHaveBeenCalled();
    expect(queue.pendingCount).toBe(0);
  });
});

describe('attachment capacity', () => {
  it('reserves pending file reads for every attachment producer', () => {
    expect(availableAttachmentSlots(7, 2, 10)).toBe(1);
    expect(availableAttachmentSlots(9, 2, 10)).toBe(0);
  });

  it('guards the final append even when an async producer finishes late', () => {
    expect(appendAttachmentWithinLimit(['a'], 'b', 2)).toEqual(['a', 'b']);
    const full = ['a', 'b'];
    expect(appendAttachmentWithinLimit(full, 'late', 2)).toBe(full);
  });
});

describe('hasSendableChatContent', () => {
  it('allows a completed attachment to be sent without text', () => {
    expect(hasSendableChatContent('', 0)).toBe(false);
    expect(hasSendableChatContent('   ', 1)).toBe(true);
  });
});

describe('hasFileDataTransfer', () => {
  it('only accepts drags whose data transfer contains files', () => {
    expect(hasFileDataTransfer({ types: ['text/plain', 'Files'] })).toBe(true);
    expect(hasFileDataTransfer({ types: ['text/plain'] })).toBe(false);
  });
});

describe('updateFileDragDepth', () => {
  it('keeps nested drags active until the outermost target is left', () => {
    expect(updateFileDragDepth(0, 'enter')).toBe(1);
    expect(updateFileDragDepth(1, 'enter')).toBe(2);
    expect(updateFileDragDepth(2, 'leave')).toBe(1);
    expect(updateFileDragDepth(1, 'leave')).toBe(0);
    expect(updateFileDragDepth(0, 'leave')).toBe(0);
  });
});

describe('getFileDragTransition', () => {
  it('does not take over non-file drags', () => {
    expect(getFileDragTransition('enter', false, false, 0)).toEqual({
      preventDefault: false,
      depth: 0,
      active: false,
      acceptFiles: false,
    });
  });

  it('tracks file drag feedback and accepts files only on drop', () => {
    expect(getFileDragTransition('enter', true, false, 0)).toEqual({
      preventDefault: true,
      depth: 1,
      active: true,
      acceptFiles: false,
    });
    expect(getFileDragTransition('over', true, false, 1)).toEqual({
      preventDefault: true,
      depth: 1,
      active: true,
      acceptFiles: false,
    });
    expect(getFileDragTransition('leave', true, false, 1)).toEqual({
      preventDefault: true,
      depth: 0,
      active: false,
      acceptFiles: false,
    });
    expect(getFileDragTransition('drop', true, false, 2)).toEqual({
      preventDefault: true,
      depth: 0,
      active: false,
      acceptFiles: true,
    });
  });

  it('rejects file drops while dispatching', () => {
    expect(getFileDragTransition('drop', true, true, 2)).toEqual({
      preventDefault: true,
      depth: 0,
      active: false,
      acceptFiles: false,
    });
  });
});
