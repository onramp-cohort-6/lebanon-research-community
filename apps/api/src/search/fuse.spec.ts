import { fuse } from './fuse';

describe('fuse', () => {
  it('puts what both found first, then goes by place', () => {
    expect(fuse(['a', 'b', 'c'], ['x', 'c'])).toEqual(['c', 'a', 'x', 'b']);
  });

  it('keeps one list as it is when the other is empty', () => {
    expect(fuse(['a', 'b'], [])).toEqual(['a', 'b']);
    expect(fuse([], ['a', 'b'])).toEqual(['a', 'b']);
  });

  it('shows the keyword result first when both are in the same place', () => {
    expect(fuse(['word'], ['meaning'])).toEqual(['word', 'meaning']);
  });
});
