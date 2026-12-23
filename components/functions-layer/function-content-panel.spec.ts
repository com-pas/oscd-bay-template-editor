/* eslint-disable no-unused-expressions */
import { html } from 'lit';
import { spy } from 'sinon';
import { fixture, expect } from '@open-wc/testing';

import { FunctionContentPanel } from './function-content-panel.js';
import {
  docWithBayAndFunctions,
  docWithSourceRef,
  docWithNestedFunctions,
  docWithSubFunctionLNode,
  docWithSubFunctionSourceLink,
} from '../../testfiles.js';

if (!customElements.get('function-content-panel')) {
  customElements.define('function-content-panel', FunctionContentPanel);
}

describe('FunctionContentPanel', () => {
  let element: FunctionContentPanel;

  beforeEach(async () => {
    element = await fixture(
      html`<function-content-panel></function-content-panel>`
    );
  });

  function getFunctionElementFromDoc(docString: string): Element {
    const parser = new DOMParser();
    const doc = parser.parseFromString(docString, 'text/xml');
    const functionElement = doc.querySelector('Function');
    return functionElement!;
  }

  it('renders empty state when no functionElement is provided', async () => {
    const functionElement = getFunctionElementFromDoc(docWithBayAndFunctions);
    element.functionElement = functionElement;
    await element.updateComplete;

    const emptyState = element.shadowRoot?.querySelector('.empty-state');
    expect(emptyState).to.exist;
    expect(emptyState?.textContent).to.include('No SubFunctions or LNodes');
  });

  it('renders function name', async () => {
    const functionElement = getFunctionElementFromDoc(docWithBayAndFunctions);
    element.functionElement = functionElement;
    await element.updateComplete;

    const headerText = element.shadowRoot?.querySelector('.header-text h3');
    expect(headerText).to.exist;
    expect(headerText?.textContent).to.equal('F1');
  });

  it('renders SubFunctions and LNodes', async () => {
    const functionElement = getFunctionElementFromDoc(docWithNestedFunctions);
    element.functionElement = functionElement;
    await element.updateComplete;

    const subFunction = element.shadowRoot?.querySelector('.subfunction-name');
    expect(subFunction?.textContent).to.equal('SF1');

    const lNodesList = element.shadowRoot?.querySelector('.function-lnodes');
    expect(lNodesList).to.exist;
    expect(lNodesList?.querySelectorAll('oscd-list-item').length).to.equal(1);
    const lnodeItem = lNodesList?.querySelector('oscd-list-item');
    expect(lnodeItem).to.exist;
    expect(lnodeItem?.textContent).to.include('LLN0');
  });

  it('shows a deeply nested source icon and dispatches its link selection context', async () => {
    const doc = new DOMParser().parseFromString(
      docWithSubFunctionSourceLink,
      'application/xml'
    );
    const functionElement = doc.querySelector('Function[name="a"]')!;
    const outer = functionElement.querySelector('SubFunction')!;
    const lnode = outer.querySelector('LNode')!;
    const middle = doc.createElementNS(outer.namespaceURI, 'SubFunction');
    const inner = doc.createElementNS(outer.namespaceURI, 'SubFunction');
    const innerName = 'Inner'.repeat(30);
    middle.setAttribute('name', 'Middle');
    inner.setAttribute('name', innerName);
    inner.appendChild(lnode);
    middle.appendChild(inner);
    outer.appendChild(middle);
    doc
      .querySelector('SourceRef')!
      .setAttribute(
        'source',
        `S1/V1/B1/a/sf1/Middle/${innerName}/TCTR1.Amp.instMag.f`
      );
    element.functionElement = functionElement;
    await element.updateComplete;

    const icon = element.shadowRoot?.querySelector(
      'oscd-icon[title="Source Function"]'
    );
    expect(icon).to.exist;
    const subFunctions = Array.from(
      element.shadowRoot!.querySelectorAll<HTMLElement>('.subfunction')
    );
    expect(subFunctions.length).to.equal(3);
    for (let i = 1; i < subFunctions.length; i += 1) {
      const parent = subFunctions[i - 1].getBoundingClientRect();
      const child = subFunctions[i].getBoundingClientRect();
      expect(child.left - parent.left).to.be.closeTo(12, 0.5);
      expect(child.right).to.be.closeTo(parent.right, 0.5);
    }
    const name =
      subFunctions[2].querySelector<HTMLElement>('.subfunction-name')!;
    expect(name.title).to.equal(innerName);
    expect(getComputedStyle(name).textOverflow).to.equal('ellipsis');
    expect(name.scrollWidth).to.be.greaterThan(name.clientWidth);
    const lnodeItem = icon!.closest('oscd-list-item')!;
    expect(lnodeItem.getBoundingClientRect().right).to.be.closeTo(
      subFunctions[2].getBoundingClientRect().right,
      0.5
    );
    (icon!.closest('oscd-list-item') as HTMLElement).click();
    await element.updateComplete;
    const startSpy = spy();
    element.addEventListener('start-create-function-link', startSpy);
    (
      element.shadowRoot?.querySelector(
        '[data-testid="create-function-link-btn"]'
      ) as HTMLElement
    ).click();
    expect(startSpy.calledOnce).to.be.true;
    expect(startSpy.firstCall.args[0].detail.subFunctionElement).to.equal(
      inner
    );
    expect(startSpy.firstCall.args[0].detail.lNodeElement).to.equal(lnode);
  });

  it('lays out one and four levels with consistent spacing and a selected deep LNode', async () => {
    const longName = 'LongSubFunctionName'.repeat(10);
    const doc = new DOMParser().parseFromString(
      `<SCL><Substation name="S"><Function name="F">
        <LNode lnClass="LLN0" />
        <SubFunction name="Level1" desc="Protection stage">
          <LNode lnClass="XCBR" /><LNode lnClass="XSWI" />
          <SubFunction name="Level2"><SubFunction name="Level3">
            <SubFunction name="${longName}"><LNode lnClass="PTRC" /></SubFunction>
          </SubFunction></SubFunction>
          <SubFunction name="Sibling"><LNode lnClass="CSWI" /></SubFunction>
        </SubFunction>
        <SubFunction name="Other"><LNode lnClass="PTOC" /></SubFunction>
      </Function></Substation></SCL>`,
      'application/xml'
    );
    element.functionElement = doc.querySelector('Function')!;
    await element.updateComplete;

    const root = element.shadowRoot!;
    const subFunctions = Array.from(
      root.querySelectorAll<HTMLElement>('.subfunction')
    );
    const [level1, level2, level3, level4, sibling, other] = subFunctions;
    expect(subFunctions.length).to.equal(6);
    const levels = [level1, level2, level3, level4];
    for (let i = 1; i < levels.length; i += 1) {
      expect(
        levels[i].getBoundingClientRect().left -
          levels[i - 1].getBoundingClientRect().left
      ).to.be.closeTo(12, 0.5);
      expect(levels[i].getBoundingClientRect().right).to.be.closeTo(
        levels[i - 1].getBoundingClientRect().right,
        0.5
      );
    }

    const heading = level1.querySelector<HTMLElement>('.subfunction-heading')!;
    const content = level1.querySelector<HTMLElement>(
      ':scope > .subfunction-content'
    )!;
    expect(
      content.getBoundingClientRect().top -
        heading.getBoundingClientRect().bottom
    ).to.be.closeTo(6, 0.5);
    expect(
      heading.querySelector('.subfunction-description')?.textContent
    ).to.equal('Protection stage');
    const cards = content.querySelectorAll<HTMLElement>(
      ':scope > oscd-list > oscd-list-item'
    );
    expect(cards.length).to.equal(2);
    expect(cards[0].getBoundingClientRect().height).to.be.closeTo(42, 2);
    expect(
      cards[1].getBoundingClientRect().top -
        cards[0].getBoundingClientRect().bottom
    ).to.be.closeTo(6, 0.5);
    expect(
      level2.getBoundingClientRect().top -
        cards[1].getBoundingClientRect().bottom
    ).to.be.closeTo(12, 0.5);
    expect(
      sibling.getBoundingClientRect().top -
        level2.getBoundingClientRect().bottom
    ).to.be.closeTo(12, 0.5);
    expect(
      other.getBoundingClientRect().top - level1.getBoundingClientRect().bottom
    ).to.be.closeTo(12, 0.5);

    const functionCard = root.querySelector<HTMLElement>(
      '.function-lnodes > oscd-list-item'
    )!;
    expect(functionCard.getBoundingClientRect().height).to.be.closeTo(42, 2);
    expect(
      root.querySelector('.section-label')!.getBoundingClientRect().left
    ).to.be.closeTo(level1.getBoundingClientRect().left, 0.5);
    const name = level4.querySelector<HTMLElement>('.subfunction-name')!;
    expect(name.title).to.equal(longName);
    expect(name.scrollWidth).to.be.greaterThan(name.clientWidth);

    const deepContent = level4.querySelector<HTMLElement>(
      ':scope > .subfunction-content'
    )!;
    const deepCard = deepContent.querySelector<HTMLElement>('oscd-list-item')!;
    deepCard.click();
    await element.updateComplete;
    const actions = deepCard.querySelector<HTMLElement>('.lnode-actions')!;
    expect(actions.getBoundingClientRect().bottom).to.be.at.most(
      deepCard.getBoundingClientRect().bottom
    );
    expect(deepCard.getBoundingClientRect().height).to.be.greaterThan(42);
    expect(deepContent.getBoundingClientRect().bottom).to.be.closeTo(
      deepCard.getBoundingClientRect().bottom,
      0.5
    );
  });

  it('dispatches close event when close button is clicked', async () => {
    const functionElement = getFunctionElementFromDoc(docWithBayAndFunctions);
    element.functionElement = functionElement;
    await element.updateComplete;
    const spyEvent = spy();
    element.addEventListener('close', spyEvent);
    const closeButton = element.shadowRoot?.querySelector('.close-btn');
    expect(closeButton).to.exist;
    closeButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(spyEvent.calledOnce).to.be.true;
  });

  it('dispatches cancel-create-function-link when close is clicked in link mode', async () => {
    const functionElement = getFunctionElementFromDoc(docWithNestedFunctions);
    element.functionElement = functionElement;
    await element.updateComplete;

    const lNodeListItem = element.shadowRoot?.querySelector(
      '.function-lnodes oscd-list-item[type="button"]'
    ) as HTMLElement;
    lNodeListItem.click();
    await element.updateComplete;

    element.selectingLinkSource = true;
    await element.updateComplete;

    const cancelSpy = spy();
    element.addEventListener('cancel-create-function-link', cancelSpy);

    const closeButton = element.shadowRoot?.querySelector('.close-btn');
    closeButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(cancelSpy.calledOnce).to.be.true;
  });

  it('expands selected function-level LNode and shows action buttons', async () => {
    const functionElement = getFunctionElementFromDoc(docWithNestedFunctions);
    element.functionElement = functionElement;
    await element.updateComplete;

    const lNodeListItems = element.shadowRoot?.querySelectorAll(
      '.function-lnodes oscd-list-item'
    );
    expect(lNodeListItems?.length).to.equal(1);

    (lNodeListItems?.[0] as HTMLElement).click();
    await element.updateComplete;

    const createBtn = element.shadowRoot?.querySelector(
      '[data-testid="create-function-link-btn"]'
    );
    const incomingBtn = element.shadowRoot?.querySelector(
      '[data-testid="incoming-signal-btn"]'
    );
    const outgoingBtn = element.shadowRoot?.querySelector(
      '[data-testid="outgoing-signal-btn"]'
    );

    expect(createBtn).to.exist;
    expect(incomingBtn?.hasAttribute('disabled')).to.be.true;
    expect(outgoingBtn?.hasAttribute('disabled')).to.be.true;
  });

  it('dispatches sink context when create function link is pressed', async () => {
    const functionElement = getFunctionElementFromDoc(docWithNestedFunctions);
    element.functionElement = functionElement;
    await element.updateComplete;

    const lNodeListItem = element.shadowRoot?.querySelector(
      '.function-lnodes oscd-list-item'
    ) as HTMLElement;
    lNodeListItem.click();
    await element.updateComplete;

    const startSpy = spy();
    element.addEventListener('start-create-function-link', startSpy);

    const createBtn = element.shadowRoot?.querySelector(
      '[data-testid="create-function-link-btn"]'
    ) as HTMLElement;
    createBtn.click();
    await element.updateComplete;

    expect(startSpy.calledOnce).to.be.true;
    const { detail } = startSpy.firstCall.args[0];
    expect(detail.functionElement).to.equal(functionElement);
    expect(detail.subFunctionElement).to.equal(null);
    expect(detail.lNodeElement.getAttribute('lnClass')).to.equal('LLN0');
  });

  it('shows link selection prompt and cancel button when selecting source', async () => {
    const functionElement = getFunctionElementFromDoc(docWithNestedFunctions);
    element.functionElement = functionElement;
    element.selectingLinkSource = true;
    await element.updateComplete;

    const lNodeListItem = element.shadowRoot?.querySelector(
      '.function-lnodes oscd-list-item'
    ) as HTMLElement;
    lNodeListItem.click();
    await element.updateComplete;

    const hint = element.shadowRoot?.querySelector(
      '[data-testid="link-source-hint"]'
    );
    const cancelBtn = element.shadowRoot?.querySelector(
      '[data-testid="cancel-create-function-link-btn"]'
    );

    expect(hint?.textContent).to.include('Select a source Function');
    expect(cancelBtn).to.be.visible;
  });

  it('dispatches cancel-create-function-link when cancel is pressed', async () => {
    const functionElement = getFunctionElementFromDoc(docWithNestedFunctions);
    element.functionElement = functionElement;
    element.selectingLinkSource = true;
    await element.updateComplete;

    const lNodeListItem = element.shadowRoot?.querySelector(
      '.function-lnodes oscd-list-item'
    ) as HTMLElement;
    lNodeListItem.click();
    await element.updateComplete;

    const cancelSpy = spy();
    element.addEventListener('cancel-create-function-link', cancelSpy);

    const cancelBtn = element.shadowRoot?.querySelector(
      '[data-testid="cancel-create-function-link-btn"]'
    ) as HTMLElement;
    cancelBtn.click();
    await element.updateComplete;

    expect(cancelSpy.calledOnce).to.be.true;
  });

  it('supports create function link from subfunction LNode', async () => {
    const doc = new DOMParser().parseFromString(
      docWithSubFunctionLNode,
      'text/xml'
    );

    element.functionElement = doc.querySelector('Function')!;
    await element.updateComplete;

    const subfunctionLNode = element.shadowRoot?.querySelector(
      '.subfunction-content > oscd-list > oscd-list-item[type="button"]'
    ) as HTMLElement;
    subfunctionLNode.click();
    await element.updateComplete;

    const startSpy = spy();
    element.addEventListener('start-create-function-link', startSpy);

    const createBtn = element.shadowRoot?.querySelector(
      '[data-testid="create-function-link-btn"]'
    ) as HTMLElement;
    createBtn.click();

    expect(startSpy.calledOnce).to.be.true;
    const { detail } = startSpy.firstCall.args[0];
    expect(detail.subFunctionElement.getAttribute('name')).to.equal('ESF1');
    expect(detail.lNodeElement.getAttribute('lnClass')).to.equal('TCTR');
  });

  it('updates source and sink icons when the document revision changes', async () => {
    const doc = new DOMParser().parseFromString(docWithSourceRef, 'text/xml');
    const sinkFunction = doc.querySelector('Function[name="Sink"]')!;
    const sinkLNode = sinkFunction.querySelector(':scope > LNode')!;
    const sourceLNode = doc.querySelector('Function[name="Source"] > LNode')!;

    element.functionElement = sinkFunction;
    element.editCount = 0;
    await element.updateComplete;

    expect(element.shadowRoot?.querySelector('[title="Sink Function"]')).to
      .exist;

    const sourceRef = sinkLNode.ownerDocument!.createElementNS(
      'http://www.iec.ch/61850/2019/SCL/6-100',
      'eIEC61850-6-100:SourceRef'
    );
    sourceRef.setAttribute('source', 'S1/V1/B1/Sink/CSWI1.Pos.stVal');
    sinkLNode.appendChild(sourceRef);

    element.functionElement = sourceLNode.closest('Function')!;
    element.editCount = 1;
    await element.updateComplete;

    expect(element.shadowRoot?.querySelector('[title="Source Function"]')).to
      .exist;
  });

  it('resets link mode UI when a different LNode is selected', async () => {
    const doc = new DOMParser().parseFromString(
      docWithSubFunctionLNode,
      'text/xml'
    );

    element.functionElement = doc.querySelector('Function')!;
    await element.updateComplete;

    const subfunctionLNode = element.shadowRoot?.querySelector(
      '.subfunction-content > oscd-list > oscd-list-item[type="button"]'
    ) as HTMLElement;
    subfunctionLNode.click();
    await element.updateComplete;

    element.selectingLinkSource = true;
    await element.updateComplete;

    const cancelSpy = spy();
    element.addEventListener('cancel-create-function-link', cancelSpy);

    const functionLNode = element.shadowRoot?.querySelector(
      '.function-lnodes oscd-list-item[type="button"]'
    ) as HTMLElement;
    functionLNode.click();
    await element.updateComplete;

    const createBtn = element.shadowRoot?.querySelector(
      '[data-testid="create-function-link-btn"]'
    );
    const cancelBtn = element.shadowRoot?.querySelector(
      '[data-testid="cancel-create-function-link-btn"]'
    );
    const hint = element.shadowRoot?.querySelector(
      '[data-testid="link-source-hint"]'
    );

    expect(cancelSpy.calledOnce).to.be.true;
    expect(createBtn).to.exist;
    expect(cancelBtn).to.not.exist;
    expect(hint).to.not.exist;
  });
});
