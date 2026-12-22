import { expect } from '@open-wc/testing';
import { groupFunctionsByPosition } from './function-stacks.js';

describe('groupFunctionsByPosition', () => {
  it('does not group functions whose chips overlap without sharing a position', () => {
    const groups = groupFunctionsByPosition([
      { name: 'F1', x: 10, y: 5 },
      { name: 'F2', x: 10.5, y: 5 },
    ]);

    expect(groups).to.have.length(2);
    expect(groups.map(group => group.map(fn => fn.name))).to.deep.equal([
      ['F1'],
      ['F2'],
    ]);
  });

  it('groups two functions at the same position', () => {
    const groups = groupFunctionsByPosition([
      { name: 'F1', x: 10, y: 5 },
      { name: 'F2', x: 10, y: 5 },
    ]);

    expect(groups).to.have.length(1);
    expect(groups[0]).to.have.length(2);
  });

  it('groups four functions at the same position', () => {
    const groups = groupFunctionsByPosition([
      { name: 'F1', x: 10, y: 5 },
      { name: 'F2', x: 10, y: 5 },
      { name: 'F3', x: 10, y: 5 },
      { name: 'F4', x: 10, y: 5 },
    ]);

    expect(groups).to.have.length(1);
    expect(groups[0]).to.have.length(4);
  });

  it('compares coordinate values numerically', () => {
    const groups = groupFunctionsByPosition([
      { name: 'F1', x: 10, y: 5 },
      { name: 'F2', x: Number('10.0'), y: Number('5.0') },
    ]);

    expect(groups).to.have.length(1);
    expect(groups[0].map(fn => fn.name)).to.deep.equal(['F1', 'F2']);
  });
});
