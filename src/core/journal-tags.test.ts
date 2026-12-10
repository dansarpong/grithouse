import { describe, expect, it } from 'vitest';
import { checkRename, removeTag, renameTag, restoreTag, sameTags, tagsInUse } from './journal-tags';

describe('tagsInUse', () => {
  it('counts entries, merges case, sorts A to Z', () => {
    expect(tagsInUse([['work', 'Family'], ['Work'], ['family', 'family', 'ideas']])).toEqual([
      { tag: 'Family', n: 2 },
      { tag: 'ideas', n: 1 },
      { tag: 'work', n: 2 },
    ]);
  });
});

describe('renameTag', () => {
  it('replaces in place', () => {
    expect(renameTag(['a', 'work', 'b'], 'work', 'job')).toEqual(['a', 'job', 'b']);
  });
  it('matches ignoring case', () => {
    expect(renameTag(['Work'], 'work', 'job')).toEqual(['job']);
  });
  it('merges onto an existing tag without a duplicate', () => {
    expect(renameTag(['job', 'x', 'work'], 'work', 'job')).toEqual(['job', 'x']);
    expect(renameTag(['work', 'x', 'job'], 'work', 'job')).toEqual(['job', 'x']);
  });
  it('leaves entries without the tag alone', () => {
    const tags = ['a'];
    expect(sameTags(renameTag(tags, 'work', 'job'), tags)).toBe(true);
  });
});

describe('removeTag and restoreTag', () => {
  it('removes and puts back', () => {
    expect(removeTag(['a', 'Travel'], 'travel')).toEqual(['a']);
    expect(restoreTag(['a'], 'travel')).toEqual(['a', 'travel']);
  });
  it('does not duplicate or overfill', () => {
    expect(restoreTag(['travel'], 'Travel')).toEqual(['travel']);
    const full = Array.from({ length: 10 }, (_, i) => `t${i}`);
    expect(restoreTag(full, 'x')).toEqual(full);
  });
});

describe('checkRename', () => {
  it('cleans and limits', () => {
    expect(checkRename('  my   job ', 'work')).toEqual({ ok: true, tag: 'my job' });
    expect(checkRename('', 'work')).toEqual({ ok: false, reason: 'empty' });
    expect(checkRename('x'.repeat(31), 'work')).toEqual({ ok: false, reason: 'too-long' });
    expect(checkRename('work', 'work')).toEqual({ ok: false, reason: 'unchanged' });
    expect(checkRename('Work', 'work')).toEqual({ ok: true, tag: 'Work' });
  });
});
