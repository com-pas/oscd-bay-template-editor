/* eslint-disable no-unused-expressions */
import { expect } from '@open-wc/testing';
import {
  findSourceRefsPointingToLNode,
  findSourceRefsPointingToLNodes,
  lNodeHasLinks,
  isSourceFunction,
  isSinkFunction,
  subFunctionHasLinks,
} from './function-links.js';
import {
  docWithSinkFunction,
  docWithFunctionLink,
  docWithMultipleSourceRefs,
  docWithSourceRef,
  docWithSubFunctionSourceLink,
  docWithNestedEqSubFunctionSourceLink,
  docWithMultipleLNodes,
} from '../../testfiles.js';
import {
  subFunctionDataFromElement,
  type SubFunctionData,
} from '../../util.js';

describe('function-links', () => {
  let doc: XMLDocument;
  beforeEach(() => {
    doc = new DOMParser().parseFromString(docWithSourceRef, 'application/xml');
  });

  describe('isSourceFunction', () => {
    it('should return true for source functions', () => {
      const lNode = doc.querySelector('LNode[lnClass="LLN0"]');
      expect(isSourceFunction(lNode!)).to.be.true;
    });
    it('should return false for non-source functions', () => {
      const lNode = doc.querySelector('LNode[lnClass="CSWI"]');
      expect(isSourceFunction(lNode!)).to.be.false;
    });
  });

  describe('isSinkFunction', () => {
    it('should return true for sink functions', () => {
      const lNodeWithSourceRef = doc.querySelector('LNode[lnClass="CSWI"]');
      expect(isSinkFunction(lNodeWithSourceRef!)).to.be.true;
    });

    it('should return false for non-sink functions', () => {
      const lNodeWithSubFunction = doc.querySelector('LNode[lnClass="TCTR"]');
      expect(isSinkFunction(lNodeWithSubFunction!)).to.be.false;
    });
  });

  describe('findSourceRefsPointingToLNode', () => {
    it('finds the SourceRef pointing at a function-level source LNode', () => {
      const sourceDoc = new DOMParser().parseFromString(
        docWithSourceRef,
        'application/xml'
      );
      const sourceLNode = sourceDoc.querySelector(
        'Function[name="Source"] > LNode'
      )!;
      const sourceRef = sourceDoc.querySelector('SourceRef')!;

      const found = findSourceRefsPointingToLNode(sourceLNode);

      expect(found).to.deep.equal([sourceRef]);
    });

    it('finds the SourceRef pointing at a SubFunction-level source LNode', () => {
      const subFunctionDoc = new DOMParser().parseFromString(
        docWithSubFunctionSourceLink,
        'application/xml'
      );
      const sourceLNode = subFunctionDoc.querySelector(
        'SubFunction[name="sf1"] > LNode'
      )!;
      const sourceRef = subFunctionDoc.querySelector('SourceRef')!;

      const found = findSourceRefsPointingToLNode(sourceLNode);

      expect(found).to.deep.equal([sourceRef]);
    });

    it('returns an empty array for an LNode that is not used as a source', () => {
      const sinkDoc = new DOMParser().parseFromString(
        docWithSinkFunction,
        'application/xml'
      );
      const lnode = sinkDoc.querySelector('Function[name="Sink"] > LNode')!;

      expect(findSourceRefsPointingToLNode(lnode)).to.deep.equal([]);
    });

    it('finds every SourceRef across multiple sinks referencing the same source', () => {
      const multipleRefsDoc = new DOMParser().parseFromString(
        docWithMultipleSourceRefs,
        'application/xml'
      );
      const sourceLNode = multipleRefsDoc.querySelector(
        'Function[name="Source"] > LNode'
      )!;

      const found = findSourceRefsPointingToLNode(sourceLNode);

      expect(found.length).to.equal(4);
    });
  });

  describe('findSourceRefsPointingToLNodes', () => {
    const multipleLNodesDoc = new DOMParser().parseFromString(
      docWithMultipleLNodes,
      'application/xml'
    );
    const [xcbr1, , tctr1] = Array.from(
      multipleLNodesDoc.querySelectorAll('Function[name="Source"] > LNode')
    );
    const sourceOf = (sourceRef: Element) => sourceRef.getAttribute('source');

    it('finds the SourceRefs of several LNodes in one call', () => {
      expect(
        findSourceRefsPointingToLNodes([xcbr1, tctr1]).map(sourceOf)
      ).to.deep.equal([
        'S1/V1/B1/Source/XCBR1.Pos.stVal',
        'S1/V1/B1/Source/TCTR1.Amp.instMag.f',
      ]);
    });

    it('does not match an LNode whose name is a prefix of another', () => {
      expect(
        findSourceRefsPointingToLNodes([xcbr1]).map(sourceOf)
      ).to.deep.equal(['S1/V1/B1/Source/XCBR1.Pos.stVal']);
    });

    it('searches the LNodes document even when an LNodeType from elsewhere comes first', () => {
      const library = new DOMParser().parseFromString(
        '<SCL><DataTypeTemplates><LNodeType id="T" lnClass="XCBR" /></DataTypeTemplates></SCL>',
        'application/xml'
      );
      const lNodeType = library.querySelector('LNodeType')!;

      expect(
        findSourceRefsPointingToLNodes([lNodeType, tctr1]).length
      ).to.equal(1);
    });
  });

  describe('lNodeHasLinks', () => {
    it('is true for a sink LNode with its own LNodeInputs', () => {
      const linkedDoc = new DOMParser().parseFromString(
        docWithFunctionLink,
        'application/xml'
      );
      const sinkLNode = linkedDoc.querySelector(
        'Function[name="Sink"] > LNode'
      )!;

      expect(lNodeHasLinks(sinkLNode)).to.be.true;
    });

    it('is true for a source LNode referenced elsewhere', () => {
      const sourceDoc = new DOMParser().parseFromString(
        docWithSourceRef,
        'application/xml'
      );
      const sourceLNode = sourceDoc.querySelector(
        'Function[name="Source"] > LNode'
      )!;

      expect(lNodeHasLinks(sourceLNode)).to.be.true;
    });

    it('is false for an LNode unrelated to any link', () => {
      const sinkDoc = new DOMParser().parseFromString(
        docWithSinkFunction,
        'application/xml'
      );
      const lnode = sinkDoc.querySelector('Function[name="Sink"] > LNode')!;

      expect(lNodeHasLinks(lnode)).to.be.false;
    });
  });

  describe('subFunctionHasLinks', () => {
    let subFunction: SubFunctionData;

    beforeEach(() => {
      const equipmentDoc = new DOMParser().parseFromString(
        docWithNestedEqSubFunctionSourceLink,
        'application/xml'
      );
      const element = equipmentDoc.querySelector('EqSubFunction[name="tset"]')!;
      const inner = element.querySelector('EqSubFunction[name="Inner"]')!;
      subFunction = {
        id: 'b4774120-a530-4b98-ada8-0f3c22db48c8',
        name: 'tset',
        description: null,
        type: null,
        element,
        lnodes: [element.querySelector(':scope > LNode')!],
        subFunctions: [subFunctionDataFromElement(inner)],
      };
    });

    it('is true for a SubFunction containing a linked LNode', () => {
      expect(subFunctionHasLinks(subFunction.subFunctions[0])).to.be.true;
    });

    it('is true when a nested SubFunction contains a linked LNode', () => {
      expect(subFunctionHasLinks(subFunction)).to.be.true;
    });

    it('is false when neither the SubFunction nor its children have links', () => {
      const unlinked = {
        ...subFunction,
        subFunctions: [{ ...subFunction.subFunctions[0], lnodes: [] }],
      };
      expect(subFunctionHasLinks(unlinked)).to.be.false;
    });
  });
});
