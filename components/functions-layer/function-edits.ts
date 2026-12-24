import { getReference } from '@openscd/scl-lib';
import type { EditV2 } from '@openscd/oscd-api';
import { createElement } from '@compas-oscd/xml';
import {
  createLNodeFromType,
  eTr6100Ns,
  getChildrenByTagName,
  getProcessPath,
  isInsideAny,
  isLNodeType,
  type FunctionData,
  type SubFunctionData,
} from '../../util.js';
import { buildRemoveSourceRefsToLNodesEdits } from '../function-link-dialog/link-edits.js';

export interface UpdateFunctionData extends FunctionData {
  functionElement: Element;
}

interface Removals {
  elements: Element[];
  sourceRefEdits: EditV2[];
}

function subFunctionTagOf(functionElement: Element): string {
  return functionElement.tagName === 'EqFunction'
    ? 'EqSubFunction'
    : 'SubFunction';
}

function sclAttributes({
  name,
  description,
  type,
}: Pick<FunctionData, 'name' | 'description' | 'type'>) {
  return { name, desc: description, type };
}

export function getInsertReference(
  parent: Element,
  tag: string,
  excluded: Iterable<Element>
): Element | null {
  const skip = new Set(excluded);
  let reference = getReference(parent, tag);
  while (reference && skip.has(reference))
    reference = reference.nextElementSibling;
  return reference;
}

export function createSubFunctionElement(
  doc: XMLDocument,
  tag: string,
  subFunction: SubFunctionData
): Element {
  const element = createElement(doc, tag, sclAttributes(subFunction));
  subFunction.lnodes
    .filter(isLNodeType)
    .forEach(lNodeType =>
      element.appendChild(createLNodeFromType(doc, lNodeType))
    );
  subFunction.subFunctions.forEach(child =>
    element.appendChild(createSubFunctionElement(doc, tag, child))
  );
  return element;
}

function buildChangedAttributeEdits(
  element: Element,
  attributes: Record<string, string | null>
): EditV2[] {
  const changed = Object.fromEntries(
    Object.entries(attributes).filter(
      ([key, value]) => element.getAttribute(key) !== value
    )
  );
  return Object.keys(changed).length ? [{ element, attributes: changed }] : [];
}

function removedLNodesOf(parent: Element, keptLNodes: Element[]): Element[] {
  return getChildrenByTagName(parent, 'LNode').filter(
    lnode => !keptLNodes.includes(lnode)
  );
}

function collectRemovals({
  lnodes,
  subFunctions,
  functionElement,
}: UpdateFunctionData): Removals {
  const removedLNodes: Element[] = [];
  const deletedSubFunctions: Element[] = [];
  const tag = subFunctionTagOf(functionElement);
  const visit = (
    parent: Element,
    keptLNodes: Element[],
    children: SubFunctionData[]
  ) => {
    removedLNodes.push(...removedLNodesOf(parent, keptLNodes));
    const kept = new Set(children.map(sf => sf.element));
    deletedSubFunctions.push(
      ...getChildrenByTagName(parent, tag).filter(sf => !kept.has(sf))
    );
    children.forEach(sf => {
      if (sf.element) visit(sf.element, sf.lnodes, sf.subFunctions);
    });
  };
  visit(functionElement, lnodes, subFunctions);
  const elements = [...removedLNodes, ...deletedSubFunctions];

  const sourceRefEdits = buildRemoveSourceRefsToLNodesEdits(
    [
      ...removedLNodes,
      ...deletedSubFunctions.flatMap(sf =>
        Array.from(sf.getElementsByTagName('LNode'))
      ),
    ],
    elements
  );

  return { elements, sourceRefEdits };
}

function collectPathRenames({
  name,
  subFunctions,
  functionElement,
}: UpdateFunctionData): Map<string, string> {
  const oldFunctionPath = getProcessPath(functionElement);
  const newFunctionPath = `${oldFunctionPath.slice(
    0,
    oldFunctionPath.lastIndexOf('/') + 1
  )}${name}`;

  const paths = new Map<string, string>([[oldFunctionPath, newFunctionPath]]);
  const visit = (
    children: SubFunctionData[],
    oldParent: string,
    newParent: string
  ) => {
    children.forEach(({ element, name: newName, subFunctions: nested }) => {
      if (!element) return;
      const oldPath = `${oldParent}/${element.getAttribute('name') ?? ''}`;
      const newPath = `${newParent}/${newName}`;
      paths.set(oldPath, newPath);
      visit(nested, oldPath, newPath);
    });
  };
  visit(subFunctions, oldFunctionPath, newFunctionPath);
  return paths;
}

function buildSourceRefRenameEdits(
  doc: XMLDocument,
  paths: Map<string, string>,
  removedNodes: ReadonlySet<Element>
): EditV2[] {
  if ([...paths.entries()].every(([oldPath, newPath]) => oldPath === newPath))
    return [];

  const orderedPaths = [...paths.entries()].sort(
    ([a], [b]) => b.length - a.length
  );
  const edits: EditV2[] = [];

  Array.from(doc.getElementsByTagNameNS(eTr6100Ns, 'SourceRef')).forEach(
    sourceRef => {
      if (isInsideAny(sourceRef, removedNodes)) return;

      const source = sourceRef.getAttribute('source') ?? '';
      const match = orderedPaths.find(([oldPath]) =>
        source.startsWith(`${oldPath}/`)
      );
      if (!match) return;
      const [oldPath, newPath] = match;
      const newSource = `${newPath}${source.slice(oldPath.length)}`;
      if (newSource !== source)
        edits.push({ element: sourceRef, attributes: { source: newSource } });
    }
  );

  return edits;
}

export function buildFunctionUpdateEdits(
  doc: XMLDocument,
  update: UpdateFunctionData
): EditV2[] {
  const { lnodes, subFunctions, functionElement } = update;
  const subFunctionTag = subFunctionTagOf(functionElement);
  const removals = collectRemovals(update);

  const buildInsertLNodeEdits = (
    parent: Element,
    entries: Element[]
  ): EditV2[] =>
    entries.filter(isLNodeType).map(lNodeType => ({
      parent,
      node: createLNodeFromType(doc, lNodeType),
      reference: getInsertReference(parent, 'LNode', removals.elements),
    }));

  const buildSubFunctionEdits = (
    parent: Element,
    children: SubFunctionData[]
  ): EditV2[] =>
    children.flatMap((sf): EditV2[] =>
      sf.element
        ? [
            ...buildChangedAttributeEdits(sf.element, sclAttributes(sf)),
            ...buildInsertLNodeEdits(sf.element, sf.lnodes),
            ...buildSubFunctionEdits(sf.element, sf.subFunctions),
          ]
        : [
            {
              parent,
              node: createSubFunctionElement(doc, subFunctionTag, sf),
              reference: getInsertReference(
                parent,
                subFunctionTag,
                removals.elements
              ),
            },
          ]
    );

  const removedNodes = new Set<Element>([
    ...removals.elements,
    ...removals.sourceRefEdits.map(edit => (edit as { node: Element }).node),
  ]);

  const edits: EditV2[] = [
    ...buildChangedAttributeEdits(functionElement, sclAttributes(update)),
    ...removals.sourceRefEdits,
    ...removals.elements.map(node => ({ node })),
    ...buildInsertLNodeEdits(functionElement, lnodes),
    ...buildSubFunctionEdits(functionElement, subFunctions),
    ...buildSourceRefRenameEdits(doc, collectPathRenames(update), removedNodes),
  ];

  return edits;
}
