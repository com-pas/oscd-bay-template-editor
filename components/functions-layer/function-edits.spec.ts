import { expect } from '@open-wc/testing';
import type { EditV2 } from '@openscd/oscd-api';
import {
  buildFunctionUpdateEdits,
  getInsertReference,
} from './function-edits.js';
import { eTr6100Ns, subFunctionDataFromElement } from '../../util.js';
import { docWithLinkedFunctionLNode } from '../../testfiles.js';

const docWithTwoSourcesOneSink = `<?xml version="1.0" encoding="UTF-8"?>
  <SCL xmlns="http://www.iec.ch/61850/2003/SCL"
    xmlns:eIEC61850-6-100="http://www.iec.ch/61850/2019/SCL/6-100" version="2007" revision="B">
    <Substation name="S1">
      <VoltageLevel name="V1">
        <Bay name="B1">
          <Function name="Source">
            <LNode lnClass="TCTR" lnInst="1" lnType="ABC_TYPE" />
            <LNode lnClass="TCTR" lnInst="2" lnType="ABC_TYPE" />
          </Function>
          <Function name="Sink">
            <LNode lnClass="CSWI" lnInst="1">
              <Private type="eIEC61850-6-100">
                <eIEC61850-6-100:LNodeInputs>
                  <eIEC61850-6-100:SourceRef source="S1/V1/B1/Source/TCTR1.Amp.instMag.f" service="GOOSE" />
                  <eIEC61850-6-100:SourceRef source="S1/V1/B1/Source/TCTR2.Amp.instMag.f" service="GOOSE" />
                </eIEC61850-6-100:LNodeInputs>
              </Private>
            </LNode>
          </Function>
        </Bay>
      </VoltageLevel>
    </Substation>
  </SCL>`;

function removedNodes(edits: EditV2[]): Node[] {
  return edits
    .filter(edit => 'node' in edit && !('parent' in edit))
    .map(edit => (edit as { node: Node }).node);
}

function attributeEditTargets(edits: EditV2[]): Element[] {
  return edits
    .filter(edit => 'element' in edit)
    .map(edit => (edit as { element: Element }).element);
}

describe('buildFunctionUpdateEdits', () => {
  let doc: XMLDocument;
  let source: Element;
  let tctr1: Element;
  let tctr2: Element;
  let sourceRefs: Element[];
  let sinkPrivate: Element;

  beforeEach(() => {
    doc = new DOMParser().parseFromString(
      docWithTwoSourcesOneSink,
      'application/xml'
    );
    source = doc.querySelector('Function[name="Source"]')!;
    [tctr1, tctr2] = Array.from(source.querySelectorAll('LNode'));
    sourceRefs = Array.from(doc.getElementsByTagNameNS(eTr6100Ns, 'SourceRef'));
    sinkPrivate = doc.querySelector('Function[name="Sink"] Private')!;
  });

  it('removes the whole Private when every SourceRef in it loses its source', () => {
    const edits = buildFunctionUpdateEdits(doc, {
      name: 'Source',
      description: null,
      type: null,
      subFunctions: [],
      lnodes: [],
      functionElement: source,
    });

    const removed = removedNodes(edits);
    expect(removed).to.include(sinkPrivate);
    expect(removed).to.include(tctr1);
    expect(removed).to.include(tctr2);
    sourceRefs.forEach(sourceRef => expect(removed).not.to.include(sourceRef));
  });

  it('does not rewrite SourceRefs that are removed in the same update', () => {
    const [refToTctr1, refToTctr2] = sourceRefs;
    const edits = buildFunctionUpdateEdits(doc, {
      name: 'Renamed',
      description: null,
      type: null,
      subFunctions: [],
      lnodes: [tctr2],
      functionElement: source,
    });

    expect(removedNodes(edits)).to.include(refToTctr1);
    const targets = attributeEditTargets(edits);
    expect(targets).not.to.include(refToTctr1);
    expect(targets).to.include(refToTctr2);
    const renameEdit = edits.find(
      edit => (edit as { element?: Element }).element === refToTctr2
    ) as { attributes: Record<string, string> };
    expect(renameEdit.attributes.source).to.equal(
      'S1/V1/B1/Renamed/TCTR2.Amp.instMag.f'
    );
  });

  function parse(xml: string): XMLDocument {
    return new DOMParser().parseFromString(xml, 'application/xml');
  }

  function sinkWithSource(sourcePath: string): string {
    return `<Function name="Sink">
      <LNode lnClass="CSWI" lnInst="9">
        <Private type="eIEC61850-6-100">
          <eIEC61850-6-100:LNodeInputs>
            <eIEC61850-6-100:SourceRef source="${sourcePath}" service="GOOSE" />
          </eIEC61850-6-100:LNodeInputs>
        </Private>
      </LNode>
    </Function>`;
  }

  const sclOpen = `<SCL xmlns="http://www.iec.ch/61850/2003/SCL"
    xmlns:eIEC61850-6-100="http://www.iec.ch/61850/2019/SCL/6-100" version="2007" revision="B">`;

  it('renames, deletes and adds EqSubFunctions of an EqFunction', () => {
    const eqDoc = parse(`${sclOpen}
      <Substation name="S1"><VoltageLevel name="V1"><Bay name="B1">
        <ConductingEquipment name="QA1" type="CBR">
          <EqFunction name="EF1">
            <EqSubFunction name="ESF1"><LNode lnClass="XCBR" lnInst="1" /></EqSubFunction>
            <EqSubFunction name="ESF2"><LNode lnClass="XSWI" lnInst="1" /></EqSubFunction>
          </EqFunction>
        </ConductingEquipment>
        ${sinkWithSource('S1/V1/B1/QA1/EF1/ESF1/XCBR1.Pos.stVal')}
      </Bay></VoltageLevel></Substation>
      <DataTypeTemplates><LNodeType id="CSWI_T" lnClass="CSWI" /></DataTypeTemplates>
    </SCL>`);
    const eqFunction = eqDoc.querySelector('EqFunction')!;
    const [esf1, esf2] = Array.from(
      eqFunction.querySelectorAll('EqSubFunction')
    );
    const lNodeType = eqDoc.querySelector('LNodeType')!;
    const sourceRef = eqDoc.getElementsByTagNameNS(eTr6100Ns, 'SourceRef')[0];

    const edits = buildFunctionUpdateEdits(eqDoc, {
      name: 'EF2',
      description: null,
      type: null,
      subFunctions: [
        {
          id: '1',
          name: 'ESF1b',
          description: null,
          type: null,
          subFunctions: [],
          lnodes: Array.from(esf1.children),
          element: esf1,
        },
        {
          id: '3',
          name: 'ESF3',
          description: null,
          type: null,
          subFunctions: [],
          lnodes: [lNodeType],
        },
      ],
      lnodes: [],
      functionElement: eqFunction,
    });

    expect(removedNodes(edits)).to.include(esf2);
    const inserted = edits.find(
      edit => 'parent' in edit && edit.parent === eqFunction
    ) as { node: Element };
    expect(inserted.node.tagName).to.equal('EqSubFunction');
    expect(inserted.node.getAttribute('name')).to.equal('ESF3');
    expect(
      inserted.node.querySelector('LNode')?.getAttribute('lnType')
    ).to.equal('CSWI_T');
    const sourceEdit = edits.find(
      edit => (edit as { element?: Element }).element === sourceRef
    ) as { attributes: Record<string, string> };
    expect(sourceEdit.attributes.source).to.equal(
      'S1/V1/B1/QA1/EF2/ESF1b/XCBR1.Pos.stVal'
    );
  });

  it('rewrites SourceRefs when renaming a Function directly under a Substation', () => {
    const subDoc = parse(`${sclOpen}
      <Substation name="S1">
        <Function name="F1"><LNode lnClass="XCBR" lnInst="1" /></Function>
        ${sinkWithSource('S1/F1/XCBR1.Pos.stVal')}
      </Substation>
    </SCL>`);
    const functionElement = subDoc.querySelector('Function[name="F1"]')!;
    const sourceRef = subDoc.getElementsByTagNameNS(eTr6100Ns, 'SourceRef')[0];

    const edits = buildFunctionUpdateEdits(subDoc, {
      name: 'F2',
      description: null,
      type: null,
      subFunctions: [],
      lnodes: Array.from(functionElement.children),
      functionElement,
    });

    const sourceEdit = edits.find(
      edit => (edit as { element?: Element }).element === sourceRef
    ) as { attributes: Record<string, string> };
    expect(sourceEdit.attributes.source).to.equal('S1/F2/XCBR1.Pos.stVal');
  });

  describe('with nested SubFunctions', () => {
    const nestedXml = `${sclOpen}
      <Substation name="S1"><VoltageLevel name="V1"><Bay name="B1">
        <Function name="F1">
          <SubFunction name="SF1">
            <SubFunction name="Inner"><LNode lnClass="XCBR" lnInst="1" /></SubFunction>
          </SubFunction>
        </Function>
        ${sinkWithSource('S1/V1/B1/F1/SF1/Inner/XCBR1.Pos.stVal')}
      </Bay></VoltageLevel></Substation>
    </SCL>`;

    it('keeps the nested part of the path when renaming the outer SubFunction', () => {
      const nestedDoc = parse(nestedXml);
      const functionElement = nestedDoc.querySelector('Function[name="F1"]')!;
      const sf1 = nestedDoc.querySelector('SubFunction[name="SF1"]')!;
      const sourceRef = nestedDoc.getElementsByTagNameNS(
        eTr6100Ns,
        'SourceRef'
      )[0];

      const edits = buildFunctionUpdateEdits(nestedDoc, {
        name: 'F2',
        description: null,
        type: null,
        subFunctions: [
          {
            id: '1',
            name: 'SF2',
            description: null,
            type: null,
            subFunctions: [
              subFunctionDataFromElement(
                nestedDoc.querySelector('SubFunction[name="Inner"]')!
              ),
            ],
            lnodes: [],
            element: sf1,
          },
        ],
        lnodes: [],
        functionElement,
      });

      expect(removedNodes(edits)).not.to.include(
        nestedDoc.querySelector('SubFunction[name="Inner"]')!
      );
      const sourceEdit = edits.find(
        edit => (edit as { element?: Element }).element === sourceRef
      ) as { attributes: Record<string, string> };
      expect(sourceEdit.attributes.source).to.equal(
        'S1/V1/B1/F2/SF2/Inner/XCBR1.Pos.stVal'
      );
    });

    it('removes links to LNodes in nested SubFunctions when the outer one is deleted', () => {
      const nestedDoc = parse(nestedXml);
      const functionElement = nestedDoc.querySelector('Function[name="F1"]')!;
      const sinkPrivateElement = nestedDoc.querySelector(
        'Function[name="Sink"] Private'
      )!;

      const edits = buildFunctionUpdateEdits(nestedDoc, {
        name: 'F1',
        description: null,
        type: null,
        subFunctions: [],
        lnodes: [],
        functionElement,
      });

      expect(removedNodes(edits)).to.include(sinkPrivateElement);
    });

    it('saves an unchanged three-level tree without edits and updates deep children under their parent', () => {
      const nestedDoc = parse(`${sclOpen}
        <Substation name="S1"><Function name="F1">
          <SubFunction name="A"><SubFunction name="B">
            <SubFunction name="C"><LNode lnClass="XCBR" lnInst="1" /></SubFunction>
            <SubFunction name="Delete" />
          </SubFunction></SubFunction>
        </Function></Substation>
        <DataTypeTemplates><LNodeType id="T" lnClass="CSWI" /></DataTypeTemplates>
      </SCL>`);
      const functionElement = nestedDoc.querySelector('Function')!;
      const root = subFunctionDataFromElement(
        functionElement.querySelector('SubFunction')!
      );
      const update = {
        name: 'F1',
        description: null,
        type: null,
        subFunctions: [root],
        lnodes: [],
        functionElement,
      };
      expect(buildFunctionUpdateEdits(nestedDoc, update)).to.deep.equal([]);

      const middle = root.subFunctions[0];
      const deep = middle.subFunctions[0];
      const removed = middle.subFunctions[1].element!;
      const newType = nestedDoc.querySelector('LNodeType')!;
      middle.subFunctions = [
        { ...deep, name: 'Renamed', lnodes: [...deep.lnodes, newType] },
        {
          id: 'new',
          name: 'New',
          description: null,
          type: null,
          lnodes: [],
          subFunctions: [],
        },
      ];
      const edits = buildFunctionUpdateEdits(nestedDoc, update);
      expect(removedNodes(edits)).to.deep.equal([removed]);
      expect(edits).to.deep.include({
        element: deep.element,
        attributes: { name: 'Renamed' },
      });
      expect(
        edits.some(
          edit =>
            'parent' in edit &&
            edit.parent === deep.element &&
            (edit.node as Element).tagName === 'LNode'
        )
      ).to.equal(true);
      expect(
        edits.some(
          edit =>
            'parent' in edit &&
            edit.parent === middle.element &&
            (edit.node as Element).getAttribute('name') === 'New'
        )
      ).to.equal(true);
    });

    it('rewrites longest paths independently for equally named branches and removes deep subtree links', () => {
      const nestedDoc = parse(`${sclOpen}
        <Substation name="S1"><Function name="F">
          <SubFunction name="A"><SubFunction name="Same"><SubFunction name="Deep">
            <LNode lnClass="XCBR" lnInst="1" />
          </SubFunction></SubFunction></SubFunction>
          <SubFunction name="B"><SubFunction name="Same"><SubFunction name="Deep">
            <LNode lnClass="XCBR" lnInst="1" />
          </SubFunction></SubFunction></SubFunction>
        </Function>
        ${sinkWithSource('S1/F/A/Same/Deep/XCBR1.Pos.stVal')}
        ${sinkWithSource('S1/F/B/Same/Deep/XCBR1.Pos.stVal')}
        </Substation></SCL>`);
      const functionElement = nestedDoc.querySelector('Function[name="F"]')!;
      const [a, b] = Array.from(functionElement.children).map(
        subFunctionDataFromElement
      );
      const refs = Array.from(
        nestedDoc.getElementsByTagNameNS(eTr6100Ns, 'SourceRef')
      );
      a.name = 'A2';
      a.subFunctions[0].name = 'Same2';
      a.subFunctions[0].subFunctions[0].name = 'Deep2';
      const update = {
        name: 'F2',
        description: null,
        type: null,
        lnodes: [],
        subFunctions: [a, b],
        functionElement,
      };
      const edits = buildFunctionUpdateEdits(nestedDoc, update);
      const sourceFor = (ref: Element) =>
        (
          edits.find(edit => 'element' in edit && edit.element === ref) as {
            attributes: Record<string, string>;
          }
        ).attributes.source;
      expect(sourceFor(refs[0])).to.equal(
        'S1/F2/A2/Same2/Deep2/XCBR1.Pos.stVal'
      );
      expect(sourceFor(refs[1])).to.equal('S1/F2/B/Same/Deep/XCBR1.Pos.stVal');

      const deleted = a.subFunctions[0].element!;
      a.subFunctions = [];
      const removalEdits = buildFunctionUpdateEdits(nestedDoc, update);
      expect(removedNodes(removalEdits)).to.include(deleted);
      expect(removedNodes(removalEdits)).to.include(refs[0].closest('Private'));
      expect(removedNodes(removalEdits)).not.to.include(
        deleted.querySelector('LNode')
      );
      expect(attributeEditTargets(removalEdits)).not.to.include(refs[0]);
    });
  });
});

describe('getInsertReference', () => {
  it('excludes a removed sibling from the computed reference and restores it', () => {
    const doc = new DOMParser().parseFromString(
      docWithLinkedFunctionLNode,
      'application/xml'
    );
    const functionElement = doc.querySelector('Function[name="Source"]')!;
    const abcLNode = functionElement.querySelector('LNode')!;

    const reference = getInsertReference(functionElement, 'LNode', [abcLNode]);

    expect(reference).to.not.equal(abcLNode);
    expect(Array.from(functionElement.children)).to.include(abcLNode);
  });

  it('ignores excluded nodes that are not children of the parent', () => {
    const doc = new DOMParser().parseFromString(
      docWithLinkedFunctionLNode,
      'application/xml'
    );
    const functionElement = doc.querySelector('Function[name="Source"]')!;
    const abcLNode = functionElement.querySelector('LNode')!;
    const otherFunctionLNode = doc.querySelector(
      'Function[name="Sink"] > LNode'
    )!;

    const reference = getInsertReference(functionElement, 'LNode', [
      otherFunctionLNode,
    ]);

    expect(reference).to.equal(abcLNode);
    expect(otherFunctionLNode.parentElement).to.equal(
      doc.querySelector('Function[name="Sink"]')
    );
  });

  it('returns the existing LNode sibling when nothing is being removed', () => {
    const doc = new DOMParser().parseFromString(
      docWithLinkedFunctionLNode,
      'application/xml'
    );
    const functionElement = doc.querySelector('Function[name="Source"]')!;
    const abcLNode = functionElement.querySelector('LNode')!;

    const reference = getInsertReference(functionElement, 'LNode', []);

    expect(reference).to.equal(abcLNode);
  });
});
