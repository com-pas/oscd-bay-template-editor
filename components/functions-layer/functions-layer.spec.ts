/* eslint-disable no-unused-expressions */
import { LitElement, html } from 'lit';
import sinon, { spy } from 'sinon';
import { fixture, expect } from '@open-wc/testing';
import { sendKeys, sendMouse } from '@web/test-runner-commands';
import { FunctionsLayer } from './functions-layer.js';
import { FunctionLinkOverview } from './function-link-overview.js';
import {
  EMPTY_FUNCTION_STYLE,
  FUNCTION_DIAGRAM_HIGHLIGHT_COLOR,
  SELECTED_PSR_HIGHLIGHT_STYLE,
} from '../../const.js';
import {
  docWithBayAndFunctions,
  docWithoutFunctions,
  docWithFunctionWithoutBay,
  docWithoutDimensions,
  docWithLongName,
  docWithSourceRef,
} from '../../testfiles.js';

if (!customElements.get('functions-layer')) {
  customElements.define('functions-layer', FunctionsLayer);
}

describe('FunctionsLayer', () => {
  let element: FunctionsLayer;

  beforeEach(async () => {
    element = await fixture(
      html`<functions-layer
        style="--oscd-base3: Canvas; --oscd-base03: CanvasText; --oscd-base01: GrayText; --oscd-primary: LinkText; --oscd-violet: ${SELECTED_PSR_HIGHLIGHT_STYLE.stroke}"
        .gridSize=${24}
        .nsp=${'eosld'}
        .editCount=${-1}
      ></functions-layer>`
    );
    await element.updateComplete;
  });

  afterEach(() => {
    sinon.restore();
  });

  describe('without document', () => {
    it('renders empty SVG when no document is provided', async () => {
      expect(element.shadowRoot?.querySelector('svg')).to.exist;
      const groups = element.shadowRoot?.querySelectorAll('g.function');
      expect(groups?.length).to.equal(0);
    });
  });

  describe('with document containing functions', () => {
    beforeEach(async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      element.doc = doc;
      await element.updateComplete;
    });

    it('renders function elements', async () => {
      const functions = element.shadowRoot?.querySelectorAll('g.function');
      expect(functions?.length).to.equal(2);
    });

    it('displays function names', async () => {
      const textElements = element.shadowRoot?.querySelectorAll('text');
      const functionNames = Array.from(textElements || [])
        .map(text => text.textContent?.trim())
        .filter(text => text === 'F1' || text === 'F2');
      expect(functionNames).to.include('F1');
      expect(functionNames).to.include('F2');
    });

    it('positions functions based on SLD attributes', async () => {
      const rects = element.shadowRoot?.querySelectorAll('rect');
      expect(rects?.length).to.be.greaterThan(0);
    });

    it('shows empty functions in red and updates after their contents change', async () => {
      const doc = element.doc!;
      const fn = doc.querySelector('Function[name="F1"]')!;
      const rect = element.shadowRoot!.querySelector<SVGRectElement>('#F1')!;
      expect(rect.getAttribute('fill')).to.equal(EMPTY_FUNCTION_STYLE.fill);
      expect(rect.getAttribute('stroke')).to.equal(EMPTY_FUNCTION_STYLE.stroke);

      fn.appendChild(doc.createElementNS(fn.namespaceURI, 'LNode'));
      element.editCount += 1;
      await element.updateComplete;
      expect(rect.getAttribute('fill')).to.equal('white');
      expect(rect.getAttribute('stroke')).to.equal('currentColor');

      const subFunction = doc.createElementNS(fn.namespaceURI, 'SubFunction');
      fn.appendChild(subFunction);
      element.editCount += 1;
      await element.updateComplete;
      expect(rect.getAttribute('fill')).to.equal(EMPTY_FUNCTION_STYLE.fill);

      subFunction.appendChild(doc.createElementNS(fn.namespaceURI, 'LNode'));
      element.editCount += 1;
      await element.updateComplete;
      expect(rect.getAttribute('fill')).to.equal('white');
    });

    it('keeps white function backgrounds legible in a dark theme', async () => {
      element.style.colorScheme = 'dark';
      element.style.setProperty('--oscd-base03', 'CanvasText');
      element.style.setProperty('--oscd-base3', 'Canvas');
      const fn = element.doc!.querySelector('Function[name="F1"]')!;
      fn.appendChild(element.doc!.createElementNS(fn.namespaceURI, 'LNode'));
      element.editCount += 1;
      await element.updateComplete;

      const rect = element.shadowRoot!.querySelector<SVGRectElement>('#F1')!;
      const label = rect.parentElement!.querySelectorAll('text')[1];
      expect(rect.getAttribute('fill')).to.equal('white');
      expect(getComputedStyle(label).fill).not.to.equal(
        getComputedStyle(rect).fill
      );
    });

    it('uses a compact box and an icon and label no larger than equipment text', () => {
      const group = element.shadowRoot!.querySelector('g.function')!;
      const box = group.querySelector('rect')!;
      const [icon, label] = group.querySelectorAll('text');

      expect(Number(box.getAttribute('height'))).to.be.greaterThan(0.7);
      expect(Number(box.getAttribute('height'))).to.be.lessThan(1);
      expect(Number(box.getAttribute('width'))).to.be.greaterThan(1.3);
      expect(parseFloat(icon.getAttribute('font-size')!)).to.be.lessThan(0.8);
      expect(parseFloat(label.getAttribute('font-size')!)).to.be.greaterThan(
        0.4
      );
      expect(parseFloat(label.getAttribute('font-size')!)).to.be.at.most(0.45);
      expect(icon.textContent).to.equal('function');
      expect(Number(icon.getAttribute('y'))).to.be.greaterThan(
        Number(box.getAttribute('y'))
      );
      expect(Number(icon.getAttribute('y'))).to.be.lessThan(
        Number(label.getAttribute('y'))
      );
      expect(Number(label.getAttribute('x'))).to.be.lessThan(
        Number(box.getAttribute('x')) + Number(box.getAttribute('width'))
      );
    });

    it('opens a numeric-position stack without editing the SCL', async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      const secondFunction = doc.querySelector('Function[name="F2"]')!;
      const secondLayout = secondFunction.getElementsByTagNameNS(
        'https://openscd.org/SCL/SSD/SLD/v0',
        'SLDAttributes'
      )[0];
      secondLayout.setAttributeNS(
        'https://openscd.org/SCL/SSD/SLD/v0',
        'eosld:x',
        '10.0'
      );
      secondLayout.setAttributeNS(
        'https://openscd.org/SCL/SSD/SLD/v0',
        'eosld:y',
        '10.0'
      );
      element.doc = doc;
      element.editCount += 1;
      await element.updateComplete;
      await element.updateComplete;

      const originalDocument = new XMLSerializer().serializeToString(doc);
      const originalEditCount = element.editCount;
      const editSpy = spy();
      element.addEventListener('oscd-edit-v2', editSpy);
      const stack = element.shadowRoot!.querySelector<SVGGElement>(
        'g.function[role="button"]'
      )!;
      expect(stack.getAttribute('aria-label')).to.include(
        '2 functions at this position'
      );
      expect(stack.getAttribute('aria-expanded')).to.equal('false');
      const card = element.shadowRoot!.querySelector<SVGRectElement>(
        '.function-stack-card'
      )!;
      const front = stack.querySelector<SVGRectElement>('rect')!;
      expect(front.getAttribute('fill')).to.equal(EMPTY_FUNCTION_STYLE.fill);
      expect(front.getAttribute('stroke')).to.equal(
        EMPTY_FUNCTION_STYLE.stroke
      );
      expect(Number(front.getAttribute('stroke-width'))).to.equal(0.04);
      expect(card.getAttribute('stroke')).to.equal('currentColor');
      expect(Number(card.getAttribute('stroke-width'))).to.equal(0.02);
      expect(Number(card.getAttribute('x'))).to.be.greaterThan(
        Number(front.getAttribute('x'))
      );
      expect(Number(card.getAttribute('y'))).to.be.lessThan(
        Number(front.getAttribute('y'))
      );
      expect(
        stack.querySelector('.function-stack-counter')!.textContent
      ).to.equal('+1');
      expect(
        stack
          .querySelector('.function-stack-counter-background')!
          .getAttribute('fill')
      ).to.equal('currentColor');

      stack.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      let rows = Array.from(
        element.shadowRoot!.querySelectorAll<SVGGElement>('.function-stack-row')
      );
      expect(rows).to.have.length(2);
      expect(
        element
          .shadowRoot!.querySelector<SVGGElement>('g.function[role="button"]')!
          .getAttribute('aria-expanded')
      ).to.equal('true');
      expect(
        element.shadowRoot!.querySelector(
          '.function-stack-close[role="button"]'
        )
      ).to.exist;
      element
        .shadowRoot!.querySelector<SVGGElement>('g.function[role="button"]')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      expect(element.shadowRoot!.querySelector('.function-stack-row')).to.be
        .null;
      element
        .shadowRoot!.querySelector<SVGGElement>('g.function[role="button"]')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      rows = Array.from(
        element.shadowRoot!.querySelectorAll<SVGGElement>('.function-stack-row')
      );

      rows
        .find(row => row.getAttribute('aria-label')?.startsWith('F1'))!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      expect(element.selectedFunctionElement?.getAttribute('name')).to.equal(
        'F1'
      );
      expect(element.shadowRoot!.querySelector('function-content-panel')).to
        .exist;

      element
        .shadowRoot!.querySelector<SVGGElement>('.function-stack-close')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      const selectedStack = element.shadowRoot!.querySelector<SVGGElement>(
        'g.function[role="button"]'
      )!;
      expect(selectedStack.getAttribute('aria-expanded')).to.equal('false');
      expect(selectedStack.textContent).to.include('F1');
      expect(
        selectedStack.querySelector('.function-stack-counter')!.textContent
      ).to.equal('+1');
      expect(
        selectedStack
          .querySelector('.function-stack-counter-background')!
          .getAttribute('fill')
      ).to.equal(FUNCTION_DIAGRAM_HIGHLIGHT_COLOR);
      expect(selectedStack.classList.contains('selected')).to.equal(true);

      const panel = element.shadowRoot!.querySelector(
        'function-content-panel'
      )!;
      panel.shadowRoot!.querySelector<HTMLElement>('.close-btn')!.click();
      await element.updateComplete;
      expect(element.selectedFunctionElement).to.be.undefined;
      expect(new XMLSerializer().serializeToString(doc)).to.equal(
        originalDocument
      );
      expect(element.editCount).to.equal(originalEditCount);
      expect(editSpy).to.not.have.been.called;
    });

    it('fits the enlarged heading and close button in a four-function stack', async () => {
      const first = element.doc!.querySelector('Function[name="F1"]')!;
      for (let index = 0; index < 3; index += 1) {
        const clone = first.cloneNode(true) as Element;
        clone.setAttribute('name', `Clone${index}`);
        first.parentElement!.appendChild(clone);
      }
      element.editCount += 1;
      await element.updateComplete;
      await element.updateComplete;
      element
        .shadowRoot!.querySelector<SVGGElement>('g.function[role="button"]')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;

      const title = element.shadowRoot!.querySelector<SVGTextElement>(
        '.function-stack-list-title'
      )!;
      const close = element.shadowRoot!.querySelector('.function-stack-close')!;
      const closeRect = close.querySelector('rect')!;
      expect(title.textContent).to.equal('4 functions');
      expect(parseFloat(getComputedStyle(title).fontSize)).to.be.greaterThan(
        0.37
      );
      expect(
        parseFloat(getComputedStyle(close.querySelector('text')!).fontSize)
      ).to.be.greaterThan(0.35);
      expect(Number(closeRect.getAttribute('width'))).to.be.greaterThan(0.5);
      expect(title.getBBox().x + title.getBBox().width).to.be.lessThan(
        Number(closeRect.getAttribute('x'))
      );
    });

    it('places the stack list using visible diagram space, independently of selection', async () => {
      const bounds = sinon.stub(element, 'getBoundingClientRect');
      bounds.returns(new DOMRect(0, 0, 600, 600));
      const second = element.doc!.querySelector('Function[name="F2"]')!;
      const layout = second.getElementsByTagNameNS(
        'https://openscd.org/SCL/SSD/SLD/v0',
        'SLDAttributes'
      )[0];
      layout.setAttributeNS(
        'https://openscd.org/SCL/SSD/SLD/v0',
        'eosld:x',
        '10'
      );
      layout.setAttributeNS(
        'https://openscd.org/SCL/SSD/SLD/v0',
        'eosld:y',
        '10'
      );
      element.editCount += 1;
      await element.updateComplete;
      await element.updateComplete;

      const stack = element.shadowRoot!.querySelector<SVGGElement>(
        'g.function[role="button"]'
      )!;
      stack.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      const list = element.shadowRoot!.querySelector(
        '.function-stack-list-background'
      )!;
      const front = stack.querySelector('rect')!;
      const stackLeft = Number(front.getAttribute('x'));
      const stackRight = stackLeft + Number(front.getAttribute('width'));
      const listLeft = () => Number(list.getAttribute('x'));
      const listWidth = Number(list.getAttribute('width'));
      expect(listLeft()).to.be.greaterThan(stackRight);
      const initialLeft = listLeft();

      element
        .shadowRoot!.querySelector<SVGGElement>(
          '.function-stack-row[aria-label="F1"]'
        )!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      expect(listLeft()).to.equal(initialLeft);

      bounds.returns(new DOMRect(0, 0, 400, 600));
      element.requestUpdate();
      await element.updateComplete;
      expect(listLeft() + listWidth).to.be.lessThan(stackLeft);

      element.sldOffsetLeft = -240;
      await element.updateComplete;
      expect(listLeft()).to.be.greaterThan(stackRight);

      bounds.returns(new DOMRect(0, 0, 0, 600));
      element.sldOffsetLeft = 0;
      await element.updateComplete;
      expect(listLeft()).to.be.greaterThan(stackRight);
    });

    it('routes each stacked function connection to its own expanded row', async () => {
      const doc = new DOMParser().parseFromString(
        docWithSourceRef,
        'application/xml'
      );
      const source = doc.querySelector('Function[name="Source"]')!;
      const secondSource = source.cloneNode(true) as Element;
      secondSource.setAttribute('name', 'Source2');
      source.parentElement!.appendChild(secondSource);
      const input = doc.querySelector('SourceRef')!;
      const secondInput = input.cloneNode(true) as Element;
      secondInput.setAttribute('source', 'S1/V1/B1/Source2/LLN01.Pos.stVal');
      input.parentElement!.appendChild(secondInput);
      element.doc = doc;
      element.editCount += 1;
      await element.updateComplete;
      await element.updateComplete;

      const sourceLinks = Array.from(
        element.shadowRoot!.querySelectorAll<SVGPathElement>(
          '.function-link-visible'
        )
      );
      expect(sourceLinks).to.have.length(2);
      const sourceY = (path: SVGPathElement) =>
        Number(path.getAttribute('d')?.match(/^M\s+[-\d.]+\s+([-\d.]+)/)?.[1]);
      expect(sourceY(sourceLinks[0])).to.equal(sourceY(sourceLinks[1]));

      element
        .shadowRoot!.querySelector<SVGGElement>('g.function[role="button"]')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;

      const expandedLinks = Array.from(
        element.shadowRoot!.querySelectorAll<SVGPathElement>(
          '.function-link-visible'
        )
      );
      expect(expandedLinks).to.have.length(2);
      expect(sourceY(expandedLinks[0])).not.to.equal(sourceY(expandedLinks[1]));
    });

    it('keeps the stack list compact and places self-links within their row', async () => {
      const doc = new DOMParser().parseFromString(
        docWithSourceRef,
        'application/xml'
      );
      const source = doc.querySelector('Function[name="Source"]')!;
      const secondSource = source.cloneNode(true) as Element;
      secondSource.setAttribute('name', 'Source2');
      source.parentElement!.appendChild(secondSource);
      for (let index = 1; index <= 8; index += 1) {
        const subFunction = doc.createElementNS(
          doc.documentElement.namespaceURI,
          'SubFunction'
        );
        subFunction.setAttribute('name', `Stage${index}`);
        const lnode = doc.createElementNS(
          doc.documentElement.namespaceURI,
          'LNode'
        );
        lnode.setAttribute('lnClass', 'PTOC');
        lnode.setAttribute('lnInst', '1');
        subFunction.appendChild(lnode);
        secondSource.appendChild(subFunction);
      }
      const firstStage = secondSource.querySelector('SubFunction LNode')!;
      const inputs = doc
        .querySelector('SourceRef')!
        .parentElement!.cloneNode(true) as Element;
      const selfRef = inputs.querySelector('SourceRef')!;
      selfRef.setAttribute('source', 'S1/V1/B1/Source2/Stage1/PTOC1.Pos.stVal');
      selfRef.setAttribute('service', 'Internal');
      const secondRef = selfRef.cloneNode(true) as Element;
      secondRef.setAttribute('service', 'GOOSE');
      inputs.appendChild(secondRef);
      firstStage.appendChild(inputs);

      element.doc = doc;
      element.editCount += 1;
      await element.updateComplete;
      await element.updateComplete;
      element
        .shadowRoot!.querySelector<SVGGElement>('g.function[role="button"]')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;

      const root = element.shadowRoot!;
      const list = root.querySelector('.function-stack-list-background')!;
      expect(Number(list.getAttribute('width'))).to.be.lessThan(6);
      expect(
        root.querySelector('.function-stack-list-title')!.textContent
      ).to.include('2 functions');
      const row = root.querySelector(
        '.function-stack-row[aria-label="Source2"]'
      )!;
      expect(
        row.querySelector('.function-stack-row-name')!.textContent
      ).to.equal('Source2');
      expect(row.querySelector('.function-stack-row-classes')).to.be.null;
      expect(row.querySelector('title')).to.be.null;
      expect(
        parseFloat(
          getComputedStyle(row.querySelector('.function-stack-row-name')!)
            .fontSize
        )
      ).to.be.greaterThan(0.42);
      const rowRect = row.querySelector('rect')!;
      const rowCenter =
        Number(rowRect.getAttribute('y')) +
        Number(rowRect.getAttribute('height')) / 2;
      const badges = Array.from(
        root.querySelectorAll<SVGGElement>(
          '[data-testid="self-link-overlay"][role="button"]'
        )
      );
      expect(badges).to.have.length(2);
      badges.forEach(badge => {
        expect(
          Number(badge.querySelector('circle')!.getAttribute('cy'))
        ).to.equal(rowCenter);
        expect(badge.getAttribute('aria-label')).to.include('Source2');
      });
      const nameClip = root
        .querySelector(
          row
            .querySelector('.function-stack-row-name')!
            .getAttribute('clip-path')!
            .slice(4, -1)
        )!
        .querySelector('rect')!;
      const clipRight =
        Number(nameClip.getAttribute('x')) +
        Number(nameClip.getAttribute('width'));
      badges.forEach(badge => {
        const circle = badge.querySelector('circle')!;
        expect(clipRight).to.be.at.most(
          Number(circle.getAttribute('cx')) - Number(circle.getAttribute('r'))
        );
      });
    });

    it('emphasizes hovered and selected rows and restores selected connections on leave', async () => {
      const doc = new DOMParser().parseFromString(
        docWithSourceRef,
        'application/xml'
      );
      const source = doc.querySelector('Function[name="Source"]')!;
      const secondSource = source.cloneNode(true) as Element;
      secondSource.setAttribute('name', 'Source2');
      source.parentElement!.appendChild(secondSource);
      const input = doc.querySelector('SourceRef')!;
      const selfLink = input.cloneNode(true) as Element;
      selfLink.setAttribute('source', 'S1/V1/B1/Sink/CSWI1.Pos.stVal');
      input.parentElement!.appendChild(selfLink);
      const other = doc
        .querySelector('Function[name="Sink"]')!
        .cloneNode(true) as Element;
      other.setAttribute('name', 'Other');
      const otherLayout = other.getElementsByTagNameNS(
        'https://openscd.org/SCL/SSD/SLD/v0',
        'SLDAttributes'
      )[0];
      otherLayout.setAttributeNS(
        'https://openscd.org/SCL/SSD/SLD/v0',
        'eosld:x',
        '25'
      );
      const otherRefs = other.querySelectorAll('SourceRef');
      otherRefs[0].setAttribute('source', 'S1/V1/B1/Sink/CSWI1.Pos.stVal');
      otherRefs[1].remove();
      source.parentElement!.appendChild(other);
      element.doc = doc;
      element.editCount += 1;
      await element.updateComplete;
      await element.updateComplete;

      element
        .shadowRoot!.querySelector<SVGGElement>('g.function[role="button"]')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;

      const originalDocument = new XMLSerializer().serializeToString(doc);
      const editSpy = spy();
      element.addEventListener('oscd-edit-v2', editSpy);
      const rowSelector = '.function-stack-row[aria-label="Source2"]';
      const firstRow = element.shadowRoot!.querySelector<SVGGElement>(
        '.function-stack-row[aria-label="Source"]'
      )!;
      const secondRow =
        element.shadowRoot!.querySelector<SVGGElement>(rowSelector)!;
      const link = element.shadowRoot!.querySelector<SVGPathElement>(
        '.function-link-visible'
      )!;
      const links = element.shadowRoot!.querySelectorAll<SVGPathElement>(
        '.function-link-visible'
      );
      expect(links).to.have.length(2);
      const unrelatedLink = links[1];
      const sink =
        element.shadowRoot!.querySelector<SVGElement>('#Sink')!.parentElement!;
      expect(getComputedStyle(link).opacity).to.equal('1');
      expect(getComputedStyle(unrelatedLink).opacity).to.equal('0.2');

      firstRow.dispatchEvent(new MouseEvent('mouseenter'));
      await element.updateComplete;
      expect(getComputedStyle(link).opacity).to.equal('1');
      expect(getComputedStyle(unrelatedLink).opacity).to.equal('0.1');
      expect(getComputedStyle(sink).opacity).to.equal('1');
      firstRow.dispatchEvent(new MouseEvent('mouseleave'));
      secondRow.focus();
      await element.updateComplete;
      expect(secondRow.classList.contains('hovered')).to.be.true;
      expect(getComputedStyle(link).opacity).to.equal('0.1');
      secondRow.blur();
      await element.updateComplete;
      expect(getComputedStyle(unrelatedLink).opacity).to.equal('0.2');

      secondRow.dispatchEvent(new MouseEvent('mouseenter'));
      await element.updateComplete;
      expect(secondRow.classList.contains('hovered')).to.be.true;
      expect(getComputedStyle(link).opacity).to.equal('0.1');
      expect(getComputedStyle(sink).opacity).to.equal('0.35');
      expect(element.selectedFunctionElement).to.be.undefined;

      secondRow.dispatchEvent(new MouseEvent('mouseleave'));
      firstRow.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      expect(firstRow.classList.contains('selected')).to.be.true;
      const selectedRowRect = firstRow.querySelector('rect')!;
      const selectedChipRect = element.shadowRoot!.querySelector(
        'g.function.selected rect'
      )!;
      expect(getComputedStyle(selectedRowRect).fill).to.equal(
        getComputedStyle(selectedChipRect).fill
      );
      expect(getComputedStyle(selectedRowRect).fill).not.to.equal(
        getComputedStyle(secondRow.querySelector('rect')!).fill
      );
      const selectedStrokeWidth = Number(
        selectedChipRect.getAttribute('stroke-width')
      );
      expect(
        parseFloat(getComputedStyle(selectedRowRect).strokeWidth)
      ).to.be.closeTo(selectedStrokeWidth, 0.00001);
      const listBackground = element.shadowRoot!.querySelector(
        '.function-stack-list-background'
      )!;
      expect(
        Number(selectedRowRect.getAttribute('x')) -
          Number(listBackground.getAttribute('x'))
      ).to.be.closeTo(selectedStrokeWidth / 2, 0.00001);
      expect(
        getComputedStyle(firstRow.querySelector('.function-stack-row-name')!)
          .fill
      ).to.equal(
        getComputedStyle(secondRow.querySelector('.function-stack-row-name')!)
          .fill
      );
      expect(getComputedStyle(link).opacity).to.equal('1');
      secondRow.dispatchEvent(new MouseEvent('mouseenter'));
      await element.updateComplete;
      expect(firstRow.classList.contains('selected')).to.be.true;
      expect(secondRow.classList.contains('hovered')).to.be.true;
      expect(getComputedStyle(link).opacity).to.equal('0.1');
      expect(element.selectedFunctionElement).to.equal(source);
      secondRow.dispatchEvent(new MouseEvent('mouseleave'));
      await element.updateComplete;
      expect(secondRow.classList.contains('hovered')).to.be.false;
      expect(getComputedStyle(link).opacity).to.equal('1');
      firstRow.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
      await element.updateComplete;
      secondRow.dispatchEvent(new MouseEvent('mouseenter'));
      await element.updateComplete;
      expect(secondRow.classList.contains('hovered')).to.be.false;
      expect(getComputedStyle(link).opacity).to.equal('1');
      expect(element.selectedFunctionElement).to.equal(source);
      element
        .shadowRoot!.querySelector('oscd-menu')!
        .dispatchEvent(new Event('closed'));
      await element.updateComplete;
      expect(new XMLSerializer().serializeToString(doc)).to.equal(
        originalDocument
      );
      expect(editSpy).not.to.have.been.called;
    });
  });

  describe('without functions', () => {
    it('renders no function elements when document has no functions', async () => {
      const doc = new DOMParser().parseFromString(
        docWithoutFunctions,
        'application/xml'
      );
      element.doc = doc;
      await element.updateComplete;

      const functions = element.shadowRoot?.querySelectorAll('g.function');
      expect(functions?.length).to.equal(0);
    });
  });

  describe('mouse interaction', () => {
    beforeEach(async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      element.doc = doc;
      await element.updateComplete;
    });

    describe('link rendering', () => {
      beforeEach(async () => {
        const doc = new DOMParser().parseFromString(
          docWithSourceRef,
          'application/xml'
        );
        element.doc = doc;
        await element.updateComplete;
      });

      it('renders a visual link for existing SourceRef data', async () => {
        const visiblePath = element.shadowRoot?.querySelector(
          '.function-link-visible'
        ) as SVGPathElement;

        expect(visiblePath).to.exist;
        expect(visiblePath.getAttribute('stroke')).to.equal('#2e7d32');
        expect(visiblePath.getAttribute('d')).to.include('L');
        expect(visiblePath.getAttribute('d')).to.not.include('C');
      });

      it('does not render links when showLinks is false', async () => {
        element.showLinks = false;
        await element.updateComplete;

        const visiblePath = element.shadowRoot?.querySelector(
          '.function-link-visible'
        );
        const hitbox = element.shadowRoot?.querySelector(
          '[data-testid="function-link-hitbox"]'
        );

        expect(visiblePath).to.not.exist;
        expect(hitbox).to.not.exist;
      });

      it('keeps the selected link open when links are hidden', async () => {
        const hitbox = element.shadowRoot!.querySelector(
          '[data-testid="function-link-hitbox"]'
        )!;
        hitbox.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await element.updateComplete;
        const overview = element.shadowRoot!.querySelector(
          'function-link-overview'
        ) as FunctionLinkOverview;
        const selectedId = overview.selectedLink?.id;

        element.showLinks = false;
        await element.updateComplete;
        expect(overview.selectedLink?.id).to.equal(selectedId);
        expect(
          element.shadowRoot!.querySelector(
            '[data-testid="function-link-hitbox"]'
          )
        ).to.exist;
      });

      describe('self-links', () => {
        beforeEach(async () => {
          const sourceRef = element.doc!.querySelector('SourceRef')!;
          sourceRef.setAttribute('source', 'S1/V1/B1/Sink/CSWI1.Pos.stVal');
          const secondRef = sourceRef.cloneNode(true) as Element;
          secondRef.setAttribute('service', 'SMV');
          sourceRef.parentElement!.appendChild(secondRef);
          element.editCount += 1;
          await element.updateComplete;
        });

        it('renders separate service badges rather than loops and opens their link overview', async () => {
          const badges = Array.from(
            element.shadowRoot!.querySelectorAll<SVGGElement>(
              '[data-testid="self-link"]'
            )
          );
          expect(badges).to.have.length(2);
          expect(element.shadowRoot!.querySelector('.function-link-visible')).to
            .not.exist;
          expect(
            badges[0].querySelector('circle')!.getAttribute('cx')
          ).to.not.equal(badges[1].querySelector('circle')!.getAttribute('cx'));

          badges[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
          await element.updateComplete;
          const overview = element.shadowRoot!.querySelector(
            'function-link-overview'
          ) as FunctionLinkOverview;
          expect(overview.selectedLink?.id).to.equal(
            badges[0].getAttribute('data-link-id')
          );
          expect(element.selectedFunctionElement).to.be.undefined;

          badges[1].dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
          );
          await element.updateComplete;
          expect(overview.selectedLink?.id).to.equal(
            badges[1].getAttribute('data-link-id')
          );
        });

        it('shows badges on function hover when links are hidden', async () => {
          element.showLinks = false;
          await element.updateComplete;
          expect(element.shadowRoot!.querySelector('[data-testid="self-link"]'))
            .to.not.exist;

          const group =
            element.shadowRoot!.querySelector('#Sink')!.parentElement!;
          group.dispatchEvent(new MouseEvent('mouseenter'));
          await element.updateComplete;
          expect(
            group.querySelectorAll('[data-testid="self-link"]')
          ).to.have.length(2);
          group.dispatchEvent(new MouseEvent('mouseleave'));
          await element.updateComplete;
          expect(group.querySelector('[data-testid="self-link"]')).to.not.exist;
        });

        it('keeps the selected badge and overview after hover ends until cancelled', async () => {
          element.showLinks = false;
          await element.updateComplete;
          const group =
            element.shadowRoot!.querySelector('#Sink')!.parentElement!;
          group.dispatchEvent(new MouseEvent('mouseenter'));
          await element.updateComplete;

          const badges = group.querySelectorAll<SVGGElement>(
            '[data-testid="self-link"]'
          );
          const selectedBadge = badges[1];
          const selectedId = selectedBadge.getAttribute('data-link-id');
          const position = selectedBadge
            .querySelector('circle')!
            .getAttribute('cx');
          selectedBadge.dispatchEvent(
            new MouseEvent('click', { bubbles: true })
          );
          await element.updateComplete;
          group.dispatchEvent(new MouseEvent('mouseleave'));
          await element.updateComplete;

          const remainingBadges = group.querySelectorAll(
            '[data-testid="self-link"]'
          );
          expect(remainingBadges).to.have.length(1);
          expect(remainingBadges[0]).to.equal(selectedBadge);
          expect(remainingBadges[0].getAttribute('data-link-id')).to.equal(
            selectedId
          );
          expect(
            remainingBadges[0].querySelector('circle')!.getAttribute('cx')
          ).to.equal(position);
          const overview = element.shadowRoot!.querySelector(
            'function-link-overview'
          ) as FunctionLinkOverview;
          await overview.updateComplete;
          expect(overview.selectedLink?.id).to.equal(selectedId);

          (
            overview.shadowRoot!.querySelector(
              '[data-testid="link-overview-cancel-button"]'
            ) as HTMLElement
          ).click();
          await element.updateComplete;
          expect(group.querySelector('[data-testid="self-link"]')).to.not.exist;
          expect(overview.selectedLink).to.be.undefined;
        });

        it('reveals self-links for keyboard focus when links are hidden', async () => {
          element.showLinks = false;
          await element.updateComplete;
          const group = Array.from(
            element.shadowRoot!.querySelectorAll<SVGGElement>('g.function')
          ).find(item => item.querySelector('#Sink'))!;
          group.focus();
          await element.updateComplete;
          const badges = group.querySelectorAll<SVGGElement>(
            '[data-testid="self-link"]'
          );
          expect(badges).to.have.length(2);
          expect(
            element.shadowRoot!.querySelectorAll(
              '[data-testid="self-link-overlay"]'
            )
          ).to.have.length(2);

          badges[1].focus();
          await element.updateComplete;
          expect(element.shadowRoot!.activeElement).to.equal(badges[1]);
          badges[1].dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
          );
          await element.updateComplete;
          expect(element.shadowRoot!.activeElement).to.equal(badges[1]);
          const overview = element.shadowRoot!.querySelector(
            'function-link-overview'
          ) as FunctionLinkOverview;
          expect(overview.selectedLink?.id).to.equal(
            badges[1].getAttribute('data-link-id')
          );
        });

        it('raises an overlapped badge on hover and keeps it clickable', async () => {
          const doc = element.doc!;
          const other = doc
            .querySelector('Function[name="Source"]')!
            .cloneNode(true) as Element;
          other.setAttribute('name', 'Other');
          const layout = other.getElementsByTagNameNS(
            'https://openscd.org/SCL/SSD/SLD/v0',
            'SLDAttributes'
          )[0];
          layout.setAttributeNS(
            'https://openscd.org/SCL/SSD/SLD/v0',
            'eosld:x',
            '19.5'
          );
          layout.setAttributeNS(
            'https://openscd.org/SCL/SSD/SLD/v0',
            'eosld:y',
            '12.55'
          );
          doc.querySelector('Bay')!.appendChild(other);
          element.editCount += 1;
          await element.updateComplete;
          await element.updateComplete;
          await sendMouse({ type: 'move', position: [0, 0] });

          const rect = element.shadowRoot!.querySelector('#Sink')!;
          const box = rect.getBoundingClientRect();
          const baseBadge = rect.parentElement!.querySelector(
            '[data-testid="self-link"] circle'
          )!;
          const badgeBox = baseBadge.getBoundingClientRect();
          const badgePoint: [number, number] = [
            Math.round(badgeBox.x + badgeBox.width / 2),
            Math.round(badgeBox.y + badgeBox.height / 2),
          ];
          expect(
            element
              .shadowRoot!.elementFromPoint(...badgePoint)
              ?.closest('[data-testid="self-link-overlay"]')
          ).to.exist;

          await sendMouse({
            type: 'move',
            position: [Math.round(box.left + 3), Math.round(box.bottom - 3)],
          });
          await element.updateComplete;
          await sendMouse({ type: 'click', position: badgePoint });
          await element.updateComplete;
          const overview = element.shadowRoot!.querySelector(
            'function-link-overview'
          ) as FunctionLinkOverview;
          expect(
            overview.selectedLink?.sourceFunction.getAttribute('name')
          ).to.equal('Sink');
          await sendMouse({ type: 'move', position: [0, 0] });
          await element.updateComplete;
          expect(
            element.shadowRoot!.querySelector(
              '[data-testid="self-link-overlay"].selected'
            )
          ).to.exist;
        });
      });

      describe('hovering with multiple function links', () => {
        beforeEach(async () => {
          const doc = element.doc!;
          const source = doc.querySelector('Function[name="Source"]')!;
          const sink = doc.querySelector('Function[name="Sink"]')!;
          const other = sink.cloneNode(true) as Element;
          other.setAttribute('name', 'Other');
          const otherLayout = other.getElementsByTagNameNS(
            'https://openscd.org/SCL/SSD/SLD/v0',
            'SLDAttributes'
          )[0];
          otherLayout.setAttributeNS(
            'https://openscd.org/SCL/SSD/SLD/v0',
            'eosld:x',
            '20'
          );
          otherLayout.setAttributeNS(
            'https://openscd.org/SCL/SSD/SLD/v0',
            'eosld:y',
            '14'
          );
          const sourceRef = other.querySelector('SourceRef')!;
          const additionalRef = sourceRef.cloneNode(true) as Element;
          sourceRef.setAttribute('source', 'S1/V1/B1/Sink/CSWI1.Pos.stVal');
          sourceRef.setAttribute('service', 'SMV');
          additionalRef.setAttribute('service', 'Internal');
          sourceRef.parentElement!.appendChild(additionalRef);
          const isolated = source.cloneNode(true) as Element;
          isolated.setAttribute('name', 'Isolated');
          const isolatedLayout = isolated.getElementsByTagNameNS(
            'https://openscd.org/SCL/SSD/SLD/v0',
            'SLDAttributes'
          )[0];
          isolatedLayout.setAttributeNS(
            'https://openscd.org/SCL/SSD/SLD/v0',
            'eosld:x',
            '12'
          );
          isolatedLayout.setAttributeNS(
            'https://openscd.org/SCL/SSD/SLD/v0',
            'eosld:y',
            '16'
          );
          sink.parentElement!.append(other, isolated);
          element.showLinks = false;
          element.editCount += 1;
          await element.updateComplete;
        });

        function hoverFunction(name: string, event = 'mouseenter') {
          element
            .shadowRoot!.querySelector(`[id="${name}"]`)!
            .parentElement!.dispatchEvent(new MouseEvent(event));
          return element.updateComplete;
        }

        function visibleLinkIds() {
          return Array.from(
            element.shadowRoot!.querySelectorAll(
              '[data-testid="function-link-hitbox"]'
            ),
            path => path.getAttribute('data-link-id')
          );
        }

        it('shows only incoming and outgoing links of the hovered function', async () => {
          await hoverFunction('Sink');

          expect(visibleLinkIds()).to.have.members([
            'S1/V1/B1/Source|S1/V1/B1/Sink|GOOSE',
            'S1/V1/B1/Sink|S1/V1/B1/Other|SMV',
          ]);
          expect(
            element.shadowRoot!.querySelectorAll('.function-link-visible')
          ).to.have.length(2);
        });

        it('hides links on mouseleave and updates them for the next function', async () => {
          await hoverFunction('Sink');
          await hoverFunction('Sink', 'mouseleave');

          expect(visibleLinkIds()).to.be.empty;
          expect(element.shadowRoot!.querySelector('.function-link-visible')).to
            .not.exist;

          await hoverFunction('Source');
          expect(visibleLinkIds()).to.have.members([
            'S1/V1/B1/Source|S1/V1/B1/Sink|GOOSE',
            'S1/V1/B1/Source|S1/V1/B1/Other|Internal',
          ]);
        });

        it('keeps only the selected link visible after hover ends and closes it on save', async () => {
          await hoverFunction('Sink');
          const hitbox = element.shadowRoot!.querySelector(
            '[data-testid="function-link-hitbox"]'
          )!;
          const selectedId = hitbox.getAttribute('data-link-id');
          hitbox.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          await element.updateComplete;
          await hoverFunction('Sink', 'mouseleave');

          expect(visibleLinkIds()).to.deep.equal([selectedId]);
          const overview = element.shadowRoot!.querySelector(
            'function-link-overview'
          ) as FunctionLinkOverview;
          await overview.updateComplete;
          expect(overview.selectedLink?.id).to.equal(selectedId);

          (
            overview.shadowRoot!.querySelector(
              '[data-testid="link-overview-save-button"]'
            ) as HTMLElement
          ).click();
          await element.updateComplete;
          expect(visibleLinkIds()).to.be.empty;
          expect(overview.selectedLink).to.be.undefined;
        });

        it('replaces the pinned link when another link is selected', async () => {
          await hoverFunction('Sink');
          const hitboxes = element.shadowRoot!.querySelectorAll(
            '[data-testid="function-link-hitbox"]'
          );
          const secondId = hitboxes[1].getAttribute('data-link-id');
          hitboxes[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
          await element.updateComplete;
          hitboxes[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
          await element.updateComplete;
          await hoverFunction('Sink', 'mouseleave');

          expect(visibleLinkIds()).to.deep.equal([secondId]);
          const overview = element.shadowRoot!.querySelector(
            'function-link-overview'
          ) as FunctionLinkOverview;
          expect(overview.selectedLink?.id).to.equal(secondId);
        });

        it('clears selection when the selected link is removed', async () => {
          await hoverFunction('Sink');
          const hitbox = element.shadowRoot!.querySelector(
            '[data-testid="function-link-hitbox"]'
          )!;
          hitbox.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          await element.updateComplete;
          const overview = element.shadowRoot!.querySelector(
            'function-link-overview'
          ) as FunctionLinkOverview;
          const sourceRef = overview.selectedLink!.sourceRefs[0];
          const inputs = sourceRef.parentElement!;
          sourceRef.remove();
          element.editCount += 1;
          await element.updateComplete;
          await element.updateComplete;
          expect(overview.selectedLink).to.be.undefined;

          inputs.appendChild(sourceRef);
          element.editCount += 1;
          await element.updateComplete;
          expect(overview.selectedLink).to.be.undefined;
        });

        it('does not show links for a function without links', async () => {
          await hoverFunction('Isolated');

          expect(visibleLinkIds()).to.be.empty;
        });

        it('keeps all links visible when showLinks is enabled', async () => {
          element.showLinks = true;
          await element.updateComplete;
          expect(visibleLinkIds()).to.have.length(3);

          await hoverFunction('Sink');
          expect(visibleLinkIds()).to.have.length(3);

          await hoverFunction('Sink', 'mouseleave');
          expect(visibleLinkIds()).to.have.length(3);
        });
      });

      it('renders both directional links when source and sink are reversed', async () => {
        const doc = element.doc!;
        const sourceRefNs = 'http://www.iec.ch/61850/2019/SCL/6-100';
        const sourceFunction = doc.querySelector('Function[name="Source"]')!;

        const lNode = doc.createElementNS(
          'http://www.iec.ch/61850/2003/SCL',
          'LNode'
        );
        lNode.setAttribute('lnClass', 'LLN0');
        lNode.setAttribute('lnInst', '1');

        const privateElement = doc.createElementNS(
          'http://www.iec.ch/61850/2003/SCL',
          'Private'
        );
        privateElement.setAttribute('type', 'eIEC61850-6-100');

        const inputs = doc.createElementNS(
          sourceRefNs,
          'eIEC61850-6-100:LNodeInputs'
        );

        const reverseSourceRef = doc.createElementNS(
          sourceRefNs,
          'eIEC61850-6-100:SourceRef'
        );
        reverseSourceRef.setAttribute(
          'source',
          'S1/V1/B1/Sink/CSWI1.Pos.stVal'
        );
        reverseSourceRef.setAttribute('input', 'CSWI1.Pos.stVal');
        reverseSourceRef.setAttribute('pLN', 'CSWI');
        reverseSourceRef.setAttribute('pDO', 'Pos');
        reverseSourceRef.setAttribute('pDA', 'stVal');
        reverseSourceRef.setAttribute('service', 'GOOSE');

        inputs.appendChild(reverseSourceRef);
        privateElement.appendChild(inputs);
        lNode.appendChild(privateElement);
        sourceFunction.appendChild(lNode);

        element.editCount += 1;
        await element.updateComplete;

        const visiblePaths = Array.from(
          element.shadowRoot?.querySelectorAll('.function-link-visible') ?? []
        ) as SVGPathElement[];

        expect(visiblePaths.length).to.equal(2);
        expect(visiblePaths[0].getAttribute('d')).to.not.equal(
          visiblePaths[1].getAttribute('d')
        );

        const hitboxes = Array.from(
          element.shadowRoot?.querySelectorAll(
            '[data-testid="function-link-hitbox"]'
          ) ?? []
        ) as SVGPathElement[];
        expect(hitboxes.length).to.equal(2);

        hitboxes[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
        await element.updateComplete;

        const overview = element.shadowRoot?.querySelector(
          'function-link-overview'
        ) as LitElement;
        await overview.updateComplete;
        const overviewRows = overview.shadowRoot?.querySelectorAll(
          '.link-overview-item'
        );
        expect(overviewRows?.length).to.equal(1);
      });
    });
    it('updates mouse position on mousemove', async () => {
      const svg = element.shadowRoot?.querySelector('svg') as SVGSVGElement;
      expect(svg).to.exist;

      const mouseMoveEvent = new MouseEvent('mousemove', {
        clientX: 100,
        clientY: 100,
        bubbles: true,
      });

      svg.dispatchEvent(mouseMoveEvent);
      await element.updateComplete;
    });

    it('opens details panel on plain click', async () => {
      const functions = element.shadowRoot?.querySelector(
        'g.function'
      ) as SVGGElement;
      expect(functions).to.exist;
      const onStartPlaceFunctionSpy = spy();
      element.onStartPlaceFunction = onStartPlaceFunctionSpy;
      functions.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;

      expect(onStartPlaceFunctionSpy.called).to.be.false;
      expect(element.selectedFunctionElement).to.exist;
    });

    it('starts move on ctrl+click', async () => {
      const functions = element.shadowRoot?.querySelector(
        'g.function'
      ) as SVGGElement;
      expect(functions).to.exist;

      const onStartPlaceFunctionSpy = spy();
      element.onStartPlaceFunction = onStartPlaceFunctionSpy;

      functions.dispatchEvent(
        new MouseEvent('click', { bubbles: true, ctrlKey: true })
      );
      await element.updateComplete;

      expect(onStartPlaceFunctionSpy.calledOnce).to.be.true;
      expect(element.selectedFunctionElement).to.be.undefined;
    });

    it('clears selectedFunctionElement on Escape key', async () => {
      const functions = element.shadowRoot?.querySelector(
        'g.function'
      ) as SVGGElement;
      expect(functions).to.exist;

      functions.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      expect(element.selectedFunctionElement).to.exist;

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await element.updateComplete;

      expect(element.selectedFunctionElement).to.be.undefined;
    });

    it('applies highlight style to clicked function', async () => {
      const functionGroup = element.shadowRoot?.querySelector(
        'g.function'
      ) as SVGGElement;
      expect(functionGroup).to.exist;

      functionGroup.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;

      const rect = functionGroup.querySelector('rect');
      expect(rect?.getAttribute('fill')).to.equal(
        FUNCTION_DIAGRAM_HIGHLIGHT_COLOR
      );
      expect(rect?.getAttribute('stroke')).to.equal(
        FUNCTION_DIAGRAM_HIGHLIGHT_COLOR
      );
    });

    it('removes highlight after Escape key', async () => {
      const functionGroup = element.shadowRoot?.querySelector(
        'g.function'
      ) as SVGGElement;
      expect(functionGroup).to.exist;

      functionGroup.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await element.updateComplete;

      const rect = functionGroup.querySelector('rect');
      expect(rect?.getAttribute('fill')).to.not.equal(
        SELECTED_PSR_HIGHLIGHT_STYLE.fill
      );
    });

    it('does not handle function click when disabled', async () => {
      element.disabled = true;
      await element.updateComplete;

      const functions = element.shadowRoot?.querySelector(
        'g.function'
      ) as SVGGElement;
      expect(functions).to.exist;

      const onStartPlaceFunctionSpy = spy();
      element.onStartPlaceFunction = onStartPlaceFunctionSpy;

      functions.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;

      expect(onStartPlaceFunctionSpy.called).to.be.false;
    });
  });

  describe('placing mode', () => {
    beforeEach(async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      element.doc = doc;
      await element.updateComplete;
    });

    it('shows preview when placing a function', async () => {
      const functionElement = element.doc?.querySelector('Function[name="F1"]');
      expect(functionElement).to.exist;

      element.placing = functionElement!;
      element.placingOffset = [0, 0];
      await element.updateComplete;

      const previewGroups = element.shadowRoot?.querySelectorAll('g.preview');
      expect(previewGroups?.length).to.be.greaterThan(0);
    });

    it('hides original function when placing', async () => {
      const functionElement = element.doc?.querySelector('Function[name="F1"]');
      expect(functionElement).to.exist;

      element.placing = functionElement!;
      await element.updateComplete;

      // The original function should not be rendered as a normal function
      const normalFunctions = element.shadowRoot?.querySelectorAll(
        'g.function:not(.preview)'
      );
      // Should have one less normal function (only F2)
      expect(normalFunctions?.length).to.equal(1);
    });

    it('shows coordinate tooltip when placing', async () => {
      const functionElement = element.doc?.querySelector('Function[name="F1"]');
      expect(functionElement).to.exist;

      element.placing = functionElement!;
      await element.updateComplete;

      const coordinatesDiv = element.shadowRoot?.querySelector('.coordinates');
      expect(coordinatesDiv).to.exist;
    });

    it('marks coordinates as invalid when outside bay boundaries', async () => {
      const functionElement = element.doc?.querySelector('Function[name="F1"]');
      expect(functionElement).to.exist;

      element.placing = functionElement!;
      element.placingOffset = [0, 0];
      await element.updateComplete;

      // Simulate mouse position outside bay boundaries
      const svg = element.shadowRoot?.querySelector('svg') as SVGSVGElement;
      const mouseMoveEvent = new MouseEvent('mousemove', {
        clientX: 0,
        clientY: 0,
        bubbles: true,
      });
      svg.dispatchEvent(mouseMoveEvent);
      await element.updateComplete;
    });

    it('finalizes placement on container click', async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      element.doc = doc;

      const functionElement = doc.querySelector('Function[name="F1"]');
      expect(functionElement).to.exist;

      element.placing = functionElement!;
      element.placingOffset = [0, 0];
      await element.updateComplete;

      const editSpy = spy();
      element.addEventListener('oscd-edit-v2', editSpy);

      const rects = element.shadowRoot?.querySelectorAll(
        'rect[fill="transparent"]'
      );
      expect(rects?.length).to.be.greaterThan(0);

      const clickTarget = rects![0] as SVGRectElement;
      clickTarget.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;

      expect(editSpy.called).to.be.true;
    });
  });

  describe('bay boundaries', () => {
    it('clamps function position within bay boundaries', async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      element.doc = doc;
      await element.updateComplete;

      const functionElement = doc.querySelector('Function[name="F1"]');
      expect(functionElement).to.exist;

      // Set placing mode with position outside bay
      element.placing = functionElement!;
      element.placingOffset = [0, 0];
      await element.updateComplete;

      // The function should still render (clamped to bay boundaries)
      const previewGroups = element.shadowRoot?.querySelectorAll('g.preview');
      expect(previewGroups?.length).to.be.greaterThan(0);
    });
  });

  describe('function without parent bay', () => {
    it('handles functions without parent bay gracefully', async () => {
      const doc = new DOMParser().parseFromString(
        docWithFunctionWithoutBay,
        'application/xml'
      );
      element.doc = doc;
      await element.updateComplete;

      // Should not render functions without valid bay parent
      const functions = element.shadowRoot?.querySelectorAll('g.function');
      expect(functions?.length).to.equal(0);
    });
  });

  describe('disabled state', () => {
    beforeEach(async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      element.doc = doc;
      element.disabled = true;
      await element.updateComplete;
    });

    it('applies disabled class to SVG', async () => {
      const svg = element.shadowRoot?.querySelector('svg');
      expect(svg?.classList.contains('disabled')).to.be.true;
    });

    it('does not handle mouse events when disabled', async () => {
      const svg = element.shadowRoot?.querySelector('svg') as SVGSVGElement;

      const initialX = element.mouseX;
      const initialY = element.mouseY;

      const mouseMoveEvent = new MouseEvent('mousemove', {
        clientX: 100,
        clientY: 100,
        bubbles: true,
      });

      svg.dispatchEvent(mouseMoveEvent);
      await element.updateComplete;

      // Mouse position should not update when disabled
      expect(element.mouseX).to.equal(initialX);
      expect(element.mouseY).to.equal(initialY);
    });
  });

  describe('grid size changes', () => {
    beforeEach(async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );

      element.doc = doc;
      await element.updateComplete;
    });
    it('updates rendering when gridSize changes', async () => {
      const initialFunctions =
        element.shadowRoot?.querySelectorAll('g.function');
      expect(initialFunctions?.length).to.equal(2);

      element.gridSize = 48;
      await element.updateComplete;

      const updatedFunctions =
        element.shadowRoot?.querySelectorAll('g.function');
      expect(updatedFunctions?.length).to.equal(2);
    });
  });

  describe('editCount updates', () => {
    it('updates function positions when editCount changes', async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      element.doc = doc;
      element.editCount = 0;
      await element.updateComplete;

      element.editCount = 1;
      await element.updateComplete;

      const functions = element.shadowRoot?.querySelectorAll('g.function');
      expect(functions?.length).to.equal(2);
    });
  });

  describe('SVG dimensions', () => {
    it('uses substation dimensions for SVG viewBox', async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      element.doc = doc;
      await element.updateComplete;

      const svg = element.shadowRoot?.querySelector('svg');
      expect(svg).to.exist;
      expect(svg?.getAttribute('viewBox')).to.exist;
    });

    it('uses default dimensions when substation has no dimensions', async () => {
      const doc = new DOMParser().parseFromString(
        docWithoutDimensions,
        'application/xml'
      );
      element.doc = doc;
      await element.updateComplete;

      const svg = element.shadowRoot?.querySelector('svg');
      expect(svg).to.exist;
    });
  });

  describe('function box width calculation', () => {
    it('calculates minimum width for short names', async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      element.doc = doc;
      await element.updateComplete;

      const rects = element.shadowRoot?.querySelectorAll('rect');
      expect(rects?.length).to.be.greaterThan(0);

      // All rects should have a width attribute
      rects?.forEach(rect => {
        const width = parseFloat(rect.getAttribute('width') || '0');
        expect(width).to.be.greaterThan(0);
      });
    });

    it('calculates appropriate width for longer names', async () => {
      const doc = new DOMParser().parseFromString(
        docWithLongName,
        'application/xml'
      );
      element.doc = doc;
      await element.updateComplete;

      const rects = element.shadowRoot?.querySelectorAll('rect');
      expect(rects?.length).to.be.greaterThan(0);
    });
  });

  describe('namespace handling', () => {
    it('uses custom namespace when provided', async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      element.doc = doc;
      element.nsp = 'customnsp';
      await element.updateComplete;

      expect(element.nsp).to.equal('customnsp');
    });
  });

  describe('context menu', () => {
    beforeEach(async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      element.doc = doc;
      await element.updateComplete;
    });

    it('"Function details" menu item opens the details panel', async () => {
      const functionGroup = element.shadowRoot?.querySelector(
        'g.function'
      ) as SVGGElement;
      expect(functionGroup).to.exist;

      functionGroup.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true })
      );
      await element.updateComplete;

      const menuItems = element.shadowRoot?.querySelectorAll('oscd-menu-item');
      expect(menuItems?.length).to.be.greaterThanOrEqual(2);

      const detailsItem = Array.from(menuItems || []).find(item =>
        item.textContent?.includes('Function details')
      ) as HTMLElement | undefined;
      expect(detailsItem).to.exist;

      detailsItem!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;

      expect(element.selectedFunctionElement).to.exist;
    });

    it('"Move function" menu item starts the move flow', async () => {
      const onStartPlaceFunctionSpy = spy();
      element.onStartPlaceFunction = onStartPlaceFunctionSpy;

      const functionGroup = element.shadowRoot?.querySelector(
        'g.function'
      ) as SVGGElement;
      expect(functionGroup).to.exist;

      functionGroup.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true })
      );
      await element.updateComplete;

      const menuItems = element.shadowRoot?.querySelectorAll('oscd-menu-item');
      const moveItem = Array.from(menuItems || []).find(item =>
        item.textContent?.includes('Move function')
      ) as HTMLElement | undefined;
      expect(moveItem).to.exist;

      moveItem!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;

      expect(onStartPlaceFunctionSpy.calledOnce).to.be.true;
      expect(element.selectedFunctionElement).to.be.undefined;
    });

    it('context menu contains both "Function details" and "Move function" items', async () => {
      const functionGroup = element.shadowRoot?.querySelector(
        'g.function'
      ) as SVGGElement;
      expect(functionGroup).to.exist;

      functionGroup.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true })
      );
      await element.updateComplete;

      const menuItems = element.shadowRoot?.querySelectorAll('oscd-menu-item');
      const labels = Array.from(menuItems || []).map(item =>
        item.textContent?.trim()
      );
      const hasDetails = labels.some(l => l?.includes('Function details'));
      const hasMove = labels.some(l => l?.includes('Move function'));
      expect(hasDetails).to.be.true;
      expect(hasMove).to.be.true;
    });
  });

  describe('hover interaction', () => {
    beforeEach(async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      element.doc = doc;
      await element.updateComplete;
    });

    it('calls onHoverFunction with function element on mouseenter', async () => {
      const onHoverFunctionSpy = spy();
      element.onHoverFunction = onHoverFunctionSpy;

      const functionGroup = element.shadowRoot?.querySelector(
        'g.function'
      ) as SVGGElement;
      expect(functionGroup).to.exist;

      functionGroup.dispatchEvent(
        new MouseEvent('mouseenter', { bubbles: false })
      );
      await element.updateComplete;

      expect(onHoverFunctionSpy.calledOnce).to.be.true;
      const calledWith = onHoverFunctionSpy.firstCall.args[0] as Element;
      expect(calledWith).to.not.be.null;
      expect(calledWith.tagName).to.equal('Function');
    });

    it('calls onHoverFunction with null on mouseleave', async () => {
      const onHoverFunctionSpy = spy();
      element.onHoverFunction = onHoverFunctionSpy;

      const functionGroup = element.shadowRoot?.querySelector(
        'g.function'
      ) as SVGGElement;
      expect(functionGroup).to.exist;

      functionGroup.dispatchEvent(
        new MouseEvent('mouseenter', { bubbles: false })
      );
      await element.updateComplete;

      functionGroup.dispatchEvent(
        new MouseEvent('mouseleave', { bubbles: false })
      );
      await element.updateComplete;

      expect(onHoverFunctionSpy.calledTwice).to.be.true;
      expect(onHoverFunctionSpy.secondCall.args[0]).to.be.null;
    });

    it('applies highlight styles on hover', async () => {
      const functionGroup = element.shadowRoot?.querySelector(
        'g.function'
      ) as SVGGElement;
      expect(functionGroup).to.exist;

      functionGroup.dispatchEvent(
        new MouseEvent('mouseenter', { bubbles: false })
      );
      await element.updateComplete;

      const rect = functionGroup.querySelector('rect');
      expect(rect?.getAttribute('fill')).to.equal('white');
      expect(rect?.getAttribute('stroke')).to.equal(
        FUNCTION_DIAGRAM_HIGHLIGHT_COLOR
      );
      expect(
        Number(rect?.getAttribute('stroke-width')) * element.gridSize
      ).to.equal(1.5);

      element.style.setProperty('--oscd-violet', 'var(--oscd-primary)');
      element.style.color = 'var(--oscd-primary)';
      expect(getComputedStyle(rect!).stroke).to.equal(
        getComputedStyle(element).color
      );
    });

    it('applies keyboard focus and removes the outline on blur without selecting', async () => {
      const chip =
        element.shadowRoot!.querySelector<SVGGElement>('g.function')!;
      await sendKeys({ press: 'Tab' });
      chip.focus();
      await element.updateComplete;
      const rect = chip.querySelector('rect')!;
      expect(rect.getAttribute('stroke')).to.equal(
        FUNCTION_DIAGRAM_HIGHLIGHT_COLOR
      );
      expect(
        Number(rect.getAttribute('stroke-width')) * element.gridSize
      ).to.equal(1.5);
      expect(element.selectedFunctionElement).to.be.undefined;
      chip.blur();
      await element.updateComplete;
      expect(rect.getAttribute('fill')).to.equal(EMPTY_FUNCTION_STYLE.fill);
      expect(Number(rect.getAttribute('stroke-width'))).to.equal(0.04);
    });

    it('keeps the context-menu function selected visually and ignores hover until closed', async () => {
      const chips =
        element.shadowRoot!.querySelectorAll<SVGGElement>('g.function');
      chips[0].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
      await element.updateComplete;
      expect(chips[0].querySelector('rect')!.getAttribute('fill')).to.equal(
        FUNCTION_DIAGRAM_HIGHLIGHT_COLOR
      );
      chips[1].dispatchEvent(new MouseEvent('mouseenter'));
      await element.updateComplete;
      expect(
        chips[1].querySelector('rect')!.getAttribute('stroke')
      ).to.not.equal(FUNCTION_DIAGRAM_HIGHLIGHT_COLOR);
      expect(element.selectedFunctionElement).to.be.undefined;
      element
        .shadowRoot!.querySelector('oscd-menu')!
        .dispatchEvent(new Event('closed'));
      await element.updateComplete;
      chips[1].dispatchEvent(new MouseEvent('mouseenter'));
      await element.updateComplete;
      expect(chips[1].querySelector('rect')!.getAttribute('stroke')).to.equal(
        FUNCTION_DIAGRAM_HIGHLIGHT_COLOR
      );
    });

    it('does not disturb a previously selected function when a different context menu opens', async () => {
      const chips =
        element.shadowRoot!.querySelectorAll<SVGGElement>('g.function');
      chips[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      const selected = element.selectedFunctionElement;
      chips[1].dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
      await element.updateComplete;
      expect(element.selectedFunctionElement).to.equal(selected);
      expect(chips[0].querySelector('rect')!.getAttribute('fill')).to.equal(
        FUNCTION_DIAGRAM_HIGHLIGHT_COLOR
      );
      expect(chips[1].querySelector('rect')!.getAttribute('fill')).to.equal(
        FUNCTION_DIAGRAM_HIGHLIGHT_COLOR
      );
    });

    it('does not change other chips or connections on standalone hover', async () => {
      const doc = new DOMParser().parseFromString(
        docWithSourceRef,
        'application/xml'
      );
      element.doc = doc;
      await element.updateComplete;
      await element.updateComplete;
      const chips =
        element.shadowRoot!.querySelectorAll<SVGGElement>('g.function');
      const link = element.shadowRoot!.querySelector<SVGPathElement>(
        '.function-link-visible'
      )!;
      const beforeLink = getComputedStyle(link).opacity;
      const beforeOther = chips[1].getAttribute('style');
      const original = new XMLSerializer().serializeToString(doc);
      chips[0].dispatchEvent(new MouseEvent('mouseenter'));
      await element.updateComplete;
      expect(getComputedStyle(link).opacity).to.equal(beforeLink);
      expect(chips[1].getAttribute('style')).to.equal(beforeOther);
      expect(element.selectedFunctionElement).to.be.undefined;
      chips[0].dispatchEvent(new MouseEvent('mouseleave'));
      await element.updateComplete;
      expect(
        chips[0].querySelector('rect')!.getAttribute('stroke')
      ).to.not.equal(FUNCTION_DIAGRAM_HIGHLIGHT_COLOR);
      expect(new XMLSerializer().serializeToString(doc)).to.equal(original);
    });
  });

  describe('collapsed stack hover', () => {
    let doc: XMLDocument;
    let first: Element;
    let second: Element;

    beforeEach(async () => {
      doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      first = doc.querySelector('Function[name="F1"]')!;
      second = doc.querySelector('Function[name="F2"]')!;
      const layout = second.getElementsByTagNameNS(
        'https://openscd.org/SCL/SSD/SLD/v0',
        'SLDAttributes'
      )[0];
      layout.setAttributeNS(
        'https://openscd.org/SCL/SSD/SLD/v0',
        'eosld:x',
        '10'
      );
      layout.setAttributeNS(
        'https://openscd.org/SCL/SSD/SLD/v0',
        'eosld:y',
        '10'
      );
      element.doc = doc;
      await element.updateComplete;
    });

    it('outlines all cards, shows names in visible-first order and clears immediately', async () => {
      const onHover = spy();
      element.onHoverFunction = onHover;
      const original = new XMLSerializer().serializeToString(doc);
      const stack = element.shadowRoot!.querySelector<SVGGElement>(
        'g.function[role="button"]'
      )!;
      stack.dispatchEvent(new MouseEvent('mouseenter'));
      await element.updateComplete;
      const front = stack.querySelector('rect')!;
      const card = element.shadowRoot!.querySelector('.function-stack-card')!;
      expect(front.getAttribute('fill')).to.equal('white');
      expect(front.getAttribute('stroke')).to.equal(
        FUNCTION_DIAGRAM_HIGHLIGHT_COLOR
      );
      expect(card.getAttribute('stroke')).to.equal(
        FUNCTION_DIAGRAM_HIGHLIGHT_COLOR
      );
      expect(
        Number(card.getAttribute('stroke-width')) * element.gridSize
      ).to.equal(1.5);
      expect(
        Number(front.getAttribute('stroke-width')) * element.gridSize
      ).to.equal(1.5);
      expect(onHover.lastCall.args[0]).to.equal(second);
      const tooltip = element.shadowRoot!.querySelector(
        '.function-stack-tooltip'
      )!;
      const lines = Array.from(
        tooltip.querySelectorAll('text'),
        text => text.textContent
      );
      expect(lines).to.deep.equal(['F2', 'F1', 'Click to choose a function']);
      const tooltipTexts = tooltip.querySelectorAll('text');
      const nameStyle = getComputedStyle(tooltipTexts[0]);
      const instructionStyle = getComputedStyle(tooltipTexts[2]);
      expect(parseFloat(instructionStyle.fontSize)).to.be.lessThan(
        parseFloat(nameStyle.fontSize)
      );
      expect(nameStyle.fill).not.to.equal(
        getComputedStyle(tooltip.querySelector('rect')!).fill
      );
      expect(instructionStyle.fill).not.to.equal(nameStyle.fill);
      stack.dispatchEvent(new MouseEvent('mouseleave'));
      await element.updateComplete;
      expect(element.shadowRoot!.querySelector('.function-stack-tooltip')).to.be
        .null;
      expect(onHover.lastCall.args[0]).to.be.null;
      expect(element.selectedFunctionElement).to.be.undefined;
      expect(new XMLSerializer().serializeToString(doc)).to.equal(original);
    });

    it('does not highlight a parent when the stack has mixed parents', async () => {
      doc.querySelector('ConductingEquipment')!.appendChild(second);
      element.editCount += 1;
      await element.updateComplete;
      const onHover = spy();
      element.onHoverFunction = onHover;
      element
        .shadowRoot!.querySelector<SVGGElement>('g.function[role="button"]')!
        .dispatchEvent(new MouseEvent('mouseenter'));
      await element.updateComplete;
      expect(onHover).not.to.have.been.called;
      expect(element.shadowRoot!.querySelector('.function-stack-tooltip')).to
        .exist;
    });

    it('keeps the selected stack filled while hovered, and suppresses hover while open', async () => {
      const stack = element.shadowRoot!.querySelector<SVGGElement>(
        'g.function[role="button"]'
      )!;
      stack.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      const row = element.shadowRoot!.querySelector<SVGGElement>(
        '.function-stack-row[aria-label="F1"]'
      )!;
      row.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      element
        .shadowRoot!.querySelector<SVGGElement>('.function-stack-close')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      stack.dispatchEvent(new MouseEvent('mouseenter'));
      await element.updateComplete;
      const selectedFill = getComputedStyle(stack.querySelector('rect')!).fill;
      element.style.setProperty('--oscd-violet', 'var(--oscd-primary)');
      expect(getComputedStyle(stack.querySelector('rect')!).fill).not.to.equal(
        selectedFill
      );
      expect(
        Number(stack.querySelector('rect')!.getAttribute('stroke-width')) *
          element.gridSize
      ).to.equal(2);
      const card = element.shadowRoot!.querySelector<SVGRectElement>(
        '.function-stack-card'
      )!;
      expect(selectedFill).not.to.equal(getComputedStyle(card).fill);
      expect(
        Number(card.getAttribute('stroke-width')) * element.gridSize
      ).to.equal(1.5);
      expect(
        element.shadowRoot!.querySelector('.function-stack-tooltip')!
          .textContent
      ).to.include('F1');
      stack.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      expect(element.shadowRoot!.querySelector('.function-stack-tooltip')).to.be
        .null;
      expect(element.selectedFunctionElement).to.equal(first);
    });
  });

  describe('function link source selection', () => {
    beforeEach(async () => {
      const doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      element.doc = doc;
      element.selectingLinkSource = true;
      element.linkSourceCandidates = [
        doc.querySelector('Function[name="F1"]')!,
      ];
      await element.updateComplete;
    });

    it('highlights applicable source functions and dims non-applicable ones', async () => {
      const groups = Array.from(
        element.shadowRoot?.querySelectorAll('g.function') ?? []
      ) as SVGGElement[];

      const f1Group = groups.find(group =>
        group.textContent?.includes('F1')
      ) as SVGGElement;
      const f2Group = groups.find(group =>
        group.textContent?.includes('F2')
      ) as SVGGElement;

      expect(f1Group.classList.contains('source-candidate')).to.be.true;
      expect(f2Group.classList.contains('source-blocked')).to.be.true;
    });

    it('accepts selection only for highlighted source functions', async () => {
      const selectSourceSpy = spy();
      element.onSelectSourceFunction = selectSourceSpy;

      const groups = Array.from(
        element.shadowRoot?.querySelectorAll('g.function') ?? []
      ) as SVGGElement[];

      const f1Group = groups.find(group =>
        group.textContent?.includes('F1')
      ) as SVGGElement;
      const f2Group = groups.find(group =>
        group.textContent?.includes('F2')
      ) as SVGGElement;

      f2Group.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      f1Group.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;

      expect(selectSourceSpy.calledOnce).to.be.true;
      expect(selectSourceSpy.firstCall.args[0].getAttribute('name')).to.equal(
        'F1'
      );
    });
  });
});
