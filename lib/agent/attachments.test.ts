import { describe, expect, it } from 'vitest';
import {
  getFileDragTransition,
  hasFileDataTransfer,
  updateFileDragDepth,
} from '@/lib/agent/attachments';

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
