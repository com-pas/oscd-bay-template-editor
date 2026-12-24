/* eslint-disable no-unused-expressions */
import { LitElement, html } from 'lit';
import sinon, { spy } from 'sinon';
import { fixture, expect } from '@open-wc/testing';
import { FunctionsLayer } from './functions-layer.js';
import { SELECTED_PSR_HIGHLIGHT_STYLE } from '../../const.js';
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

      describe('hovering with multiple function links', () => {
        beforeEach(async () => {
          const doc = element.doc!;
          const source = doc.querySelector('Function[name="Source"]')!;
          const sink = doc.querySelector('Function[name="Sink"]')!;
          const other = sink.cloneNode(true) as Element;
          other.setAttribute('name', 'Other');
          const sourceRef = other.querySelector('SourceRef')!;
          const additionalRef = sourceRef.cloneNode(true) as Element;
          sourceRef.setAttribute('source', 'S1/V1/B1/Sink/CSWI1.Pos.stVal');
          sourceRef.setAttribute('service', 'SMV');
          additionalRef.setAttribute('service', 'Internal');
          sourceRef.parentElement!.appendChild(additionalRef);
          const isolated = source.cloneNode(true) as Element;
          isolated.setAttribute('name', 'Isolated');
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

    it('closes the details panel when the document changes', async () => {
      const functionGroup = element.shadowRoot!.querySelector(
        'g.function'
      ) as SVGGElement;
      functionGroup.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      expect(element.shadowRoot!.querySelector('function-content-panel')).to
        .exist;

      const onSelectFunction = spy();
      element.onSelectFunction = onSelectFunction;
      element.doc = new DOMParser().parseFromString(
        docWithBayAndFunctions,
        'application/xml'
      );
      await element.updateComplete;
      await element.updateComplete;

      expect(element.selectedFunctionElement).to.be.undefined;
      expect(element.shadowRoot!.querySelector('function-content-panel')).not.to
        .exist;
      expect(onSelectFunction.calledOnceWithExactly(null)).to.be.true;
    });

    it('keeps the details panel open when the current document is edited', async () => {
      const functionGroup = element.shadowRoot!.querySelector(
        'g.function'
      ) as SVGGElement;
      functionGroup.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await element.updateComplete;
      const selected = element.selectedFunctionElement;

      element.editCount += 1;
      await element.updateComplete;

      expect(element.selectedFunctionElement).to.equal(selected);
      expect(element.shadowRoot!.querySelector('function-content-panel')).to
        .exist;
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
        SELECTED_PSR_HIGHLIGHT_STYLE.fill
      );
      expect(rect?.getAttribute('stroke')).to.equal(
        SELECTED_PSR_HIGHLIGHT_STYLE.stroke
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
      expect(rect?.getAttribute('fill')).to.equal(
        SELECTED_PSR_HIGHLIGHT_STYLE.fill
      );
      expect(rect?.getAttribute('stroke')).to.equal(
        SELECTED_PSR_HIGHLIGHT_STYLE.stroke
      );
      expect(rect?.getAttribute('fill')).to.equal(
        SELECTED_PSR_HIGHLIGHT_STYLE.fill
      );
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
