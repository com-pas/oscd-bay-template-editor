/* eslint-disable import/no-extraneous-dependencies */
import { fixture, html, expect } from '@open-wc/testing';
import { visualDiff } from '@web/test-runner-visual-regression';
import { sendKeys, sendMouse } from '@web/test-runner-commands';

import { FunctionsLayer } from './functions-layer.js';
import { FunctionLinkOverview } from './function-link-overview.js';
import BayTemplatePlugin from '../../bay-template-editor.js';
import { docWithBayAndFunctions2, docWithSourceRef } from '../../testfiles.js';

window.customElements.define('functions-layer', FunctionsLayer);
if (!window.customElements.get('oscd-editor-bay-template')) {
  window.customElements.define('oscd-editor-bay-template', BayTemplatePlugin);
}

describe('FunctionsLayer component', () => {
  let editor: FunctionsLayer;
  const themeTokens = new Map<string, string>();

  before(async () => {
    const theme = await fixture<BayTemplatePlugin>(
      html`<oscd-editor-bay-template></oscd-editor-bay-template>`
    );
    const style = getComputedStyle(theme);
    [
      '--oscd-base3',
      '--oscd-base03',
      '--oscd-base01',
      '--oscd-primary',
      '--oscd-violet',
    ].forEach(token => themeTokens.set(token, style.getPropertyValue(token)));
    theme.remove();
  });

  function getFunctionPixelCoordinates(
    _editor: FunctionsLayer,
    functionName: string
  ) {
    const fn = _editor.functions.find(f => f.name === functionName);
    if (!fn) throw new Error(`Function ${functionName} not found`);
    const x = fn.x * _editor.gridSize;
    const y = fn.y * _editor.gridSize;
    return [x, y];
  }

  describe('with an SCL document with bays and functions', () => {
    beforeEach(async () => {
      const parser = new DOMParser();
      const doc = parser.parseFromString(
        docWithBayAndFunctions2,
        'application/xml'
      );
      const props = {
        doc,
        editCount: -1,
        gridSize: 24,
        nsp: 'eosld',
        placing: false,
        placingOffset: [0, 0],
        onStartPlaceFunction: () => {},
      };
      editor = await fixture(
        html`<functions-layer
          .doc=${props.doc}
          .editCount=${props.editCount}
          .gridSize=${props.gridSize}
          .nsp=${props.nsp}
          .placing=${props.placing}
          .placingOffset=${props.placingOffset}
          .onStartPlaceFunction=${props.onStartPlaceFunction}
        ></functions-layer>`
      );
      themeTokens.forEach((value, token) =>
        editor.style.setProperty(token, value)
      );
      document.body.prepend(editor);
      await editor.updateComplete;
      await document.fonts.ready;
    });

    afterEach(() => {
      editor.remove();
    });

    it('renders the functions layer correctly', async () => {
      await visualDiff(editor, `functions-layer/#1 Render functions.png`);
    });

    it('renders a collapsed stack with a counter and card edges', async () => {
      const doc = editor.doc!;
      const meas = doc.querySelector('Function[name="F1"]')!;
      meas.setAttribute('name', 'Meas');
      const p51 = meas.cloneNode(true) as Element;
      p51.setAttribute('name', 'P51');
      const p51n = meas.cloneNode(true) as Element;
      p51n.setAttribute('name', 'P51N');
      meas.before(p51n, p51);
      editor.editCount += 1;
      await editor.updateComplete;
      await editor.updateComplete;
      await sendMouse({ type: 'move', position: [0, 0] });
      await visualDiff(editor, 'functions-layer/#6 Collapsed stack.png');
      editor.svg
        .querySelector<SVGGElement>('g.function[role="button"]')!
        .dispatchEvent(new MouseEvent('mouseenter'));
      await editor.updateComplete;
      await visualDiff(editor, 'functions-layer/#9 Hovered stack.png');
    });

    it('renders the expanded stack as a compact function list', async () => {
      const doc = editor.doc!;
      const meas = doc.querySelector('Function[name="F1"]')!;
      meas.setAttribute('name', 'Meas');
      meas.querySelector('LNode')!.setAttribute('lnClass', 'MMXU');
      const p51 = meas.cloneNode(true) as Element;
      p51.setAttribute('name', 'P51');
      const p51n = meas.cloneNode(true) as Element;
      p51n.setAttribute('name', 'P51N');
      [p51, p51n].forEach((fn, index) => {
        fn.querySelector('LNode')!.setAttribute('lnClass', 'PTRC');
        for (let stage = 1; stage <= (index === 0 ? 4 : 2); stage += 1) {
          const subFunction = doc.createElementNS(
            doc.documentElement.namespaceURI,
            'SubFunction'
          );
          subFunction.setAttribute('name', `Stage${stage}`);
          const lnode = doc.createElementNS(
            doc.documentElement.namespaceURI,
            'LNode'
          );
          lnode.setAttribute('lnClass', 'PTOC');
          lnode.setAttribute('lnInst', '1');
          subFunction.appendChild(lnode);
          fn.appendChild(subFunction);
        }
        const sourceRef = doc.createElementNS(
          'http://www.iec.ch/61850/2019/SCL/6-100',
          'SourceRef'
        );
        sourceRef.setAttribute(
          'source',
          `S1/V1/B1/${fn.getAttribute('name')}/Stage1/PTOC1.Op.general`
        );
        sourceRef.setAttribute('service', index === 0 ? 'Internal' : 'GOOSE');
        fn.querySelector('LNode')!.appendChild(sourceRef);
      });
      meas.before(p51n, p51);
      editor.gridSize = 48;
      editor.editCount += 1;
      await editor.updateComplete;
      await editor.updateComplete;
      await sendMouse({ type: 'move', position: [0, 0] });
      editor.svg
        .querySelector<SVGGElement>('g.function[role="button"]')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await editor.updateComplete;
      await visualDiff(
        editor.shadowRoot!.querySelector('.function-stack-list')!,
        'functions-layer/#7 Expanded stack.png'
      );
      const hoveredRow = editor.svg.querySelector<SVGGElement>(
        '.function-stack-row[aria-label="P51N"]'
      )!;
      hoveredRow.dispatchEvent(new MouseEvent('mouseenter'));
      await editor.updateComplete;
      await visualDiff(
        editor.shadowRoot!.querySelector('.function-stack-list')!,
        'functions-layer/#10 Hovered stack row.png'
      );
      hoveredRow.dispatchEvent(new MouseEvent('mouseleave'));
      await editor.updateComplete;
      const selectedRow = editor.svg.querySelector<SVGGElement>(
        '.function-stack-row[aria-label="P51"]'
      )!;
      const rowBounds = selectedRow.getBoundingClientRect();
      await sendMouse({
        type: 'click',
        position: [
          Math.round(rowBounds.left + rowBounds.width / 3),
          Math.round(rowBounds.top + rowBounds.height / 2),
        ],
      });
      await editor.updateComplete;
      expect(getComputedStyle(selectedRow).outlineStyle).to.equal('none');
      await visualDiff(
        editor.shadowRoot!.querySelector('.function-stack-list')!,
        'functions-layer/#8 Selected stack row.png'
      );
      editor.gridSize = 32;
      await editor.updateComplete;
      await editor.updateComplete;
      await visualDiff(
        editor,
        'functions-layer/#12 Selected stack and list.png'
      );

      editor.gridSize = 24;
      await editor.updateComplete;
      await editor.updateComplete;
      const firstRow = editor.svg.querySelector<SVGGElement>(
        '.function-stack-row'
      )!;
      firstRow.focus();
      await sendKeys({ press: 'Shift+Tab' });
      const close = editor.svg.querySelector<SVGGElement>(
        '.function-stack-close'
      )!;
      expect(editor.shadowRoot!.activeElement).to.equal(close);
      expect(close.matches(':focus-visible')).to.equal(true);
      expect(getComputedStyle(close).outlineStyle).to.equal('none');
      expect(
        getComputedStyle(close.querySelector('rect')!).stroke
      ).not.to.equal('none');

      const closeBounds = close.getBoundingClientRect();
      await sendMouse({
        type: 'move',
        position: [
          Math.round(closeBounds.left + closeBounds.width / 2),
          Math.round(closeBounds.top + closeBounds.height / 2),
        ],
      });
      await sendMouse({ type: 'down' });
      expect(getComputedStyle(close).outlineStyle).to.equal('none');
      await sendMouse({ type: 'up' });
      await editor.updateComplete;
      expect(editor.svg.querySelector('.function-stack-list')).to.equal(null);
      expect(editor.selectedFunctionElement).to.equal(p51);
    });

    it('renders a compact arrow on a function link', async () => {
      editor.doc = new DOMParser().parseFromString(
        docWithSourceRef,
        'application/xml'
      );
      await editor.updateComplete;
      await editor.updateComplete;
      await sendMouse({ type: 'move', position: [0, 0] });
      await visualDiff(editor, 'functions-layer/#11 Function link arrow.png');
    });

    it('renders a self-link badge on the function', async () => {
      const doc = new DOMParser().parseFromString(
        docWithSourceRef,
        'application/xml'
      );
      doc
        .querySelector('SourceRef')!
        .setAttribute('source', 'S1/V1/B1/Sink/CSWI1.Pos.stVal');
      editor.doc = doc;
      await editor.updateComplete;
      await editor.updateComplete;
      await visualDiff(editor, 'functions-layer/#3 Render self-link.png');

      const badge = editor.shadowRoot!.querySelector(
        '[data-testid="self-link"] circle'
      )!;
      const bounds = badge.getBoundingClientRect();
      const position: [number, number] = [
        Math.round(bounds.x + bounds.width / 2),
        Math.round(bounds.y + bounds.height / 2),
      ];
      await sendMouse({ type: 'move', position });
      await editor.updateComplete;
      await sendMouse({ type: 'click', position });
      await editor.updateComplete;
      const overview = editor.shadowRoot!.querySelector(
        'function-link-overview'
      ) as FunctionLinkOverview;
      await overview.updateComplete;
      expect(overview.selectedLink).not.to.equal(undefined);
      expect(getComputedStyle(badge.parentElement!).outlineStyle).to.equal(
        'none'
      );
      await visualDiff(editor, 'functions-layer/#4 Selected self-link.png');

      badge.closest<SVGGElement>('g.function')!.focus();
      await sendKeys({ press: 'Tab' });
      await editor.updateComplete;
      const focusRing = badge.parentElement!.querySelector('.self-link-focus')!;
      expect(getComputedStyle(focusRing).display).not.to.equal('none');
      const raisedFocusRing = editor.shadowRoot!.querySelector(
        '.self-link-overlay.keyboard-focused .self-link-focus'
      )!;
      expect(getComputedStyle(raisedFocusRing).display).not.to.equal('none');
    });

    it('raises an overlapping self-link when its function is hovered', async () => {
      const doc = new DOMParser().parseFromString(
        docWithSourceRef,
        'application/xml'
      );
      doc
        .querySelector('SourceRef')!
        .setAttribute('source', 'S1/V1/B1/Sink/CSWI1.Pos.stVal');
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
      editor.doc = doc;
      editor.showLinks = false;
      await editor.updateComplete;
      await editor.updateComplete;
      await sendMouse({ type: 'move', position: [0, 0] });

      const box = editor.svg.querySelector('#Sink')!.getBoundingClientRect();
      await sendMouse({
        type: 'move',
        position: [Math.round(box.left + 3), Math.round(box.bottom - 3)],
      });
      await editor.updateComplete;
      const badge = editor.svg.querySelector(
        '[data-testid="self-link-overlay"] circle'
      )!;
      const bounds = badge.getBoundingClientRect();
      await visualDiff(editor, 'functions-layer/#5 Raised self-link.png');
      await sendMouse({
        type: 'click',
        position: [
          Math.round(bounds.x + bounds.width / 2),
          Math.round(bounds.y + bounds.height / 2),
        ],
      });
      await editor.updateComplete;
      const overview = editor.shadowRoot!.querySelector(
        'function-link-overview'
      ) as FunctionLinkOverview;
      expect(
        overview.selectedLink?.sourceFunction.getAttribute('name')
      ).to.equal('Sink');
      await sendMouse({ type: 'move', position: [0, 0] });
    });

    it.skip('renders the function coordinates tooltip correctly when placing a function', async () => {
      const [fx, fy] = getFunctionPixelCoordinates(editor, 'F1');
      editor.placing = editor.functions[0].element;
      await editor.updateComplete;
      const fnRect = editor.svg.querySelector('rect#F1');
      fnRect?.dispatchEvent(
        new MouseEvent('click', { clientX: fx, clientY: fy, bubbles: true })
      );
      fnRect?.dispatchEvent(
        new MouseEvent('mousemove', { clientX: fx, clientY: fy, bubbles: true })
      );
      await editor.updateComplete;
      await visualDiff(
        editor,
        `functions-layer/#2 Render function coordinates tooltip.png`
      );
    });
  });
});
