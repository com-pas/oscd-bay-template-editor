/* eslint-disable no-unused-expressions */
import { fixture, expect, html } from '@open-wc/testing';
import sinon from 'sinon';
import { LNodePicker } from './lnode-picker.js';
import { lnodeTypeLibrary } from '../../testfiles.js';

if (!customElements.get('lnode-picker')) {
  customElements.define('lnode-picker', LNodePicker);
}

describe('LNodePicker', () => {
  let element: LNodePicker;
  let doc: XMLDocument;

  beforeEach(async () => {
    doc = new DOMParser().parseFromString(lnodeTypeLibrary, 'application/xml');
    element = await fixture(
      html`<lnode-picker .doc=${doc} .existingIds=${[]}></lnode-picker>`
    );
    await element.updateComplete;
  });

  it('renders search field and list', () => {
    expect(element.shadowRoot?.querySelector('oscd-filled-text-field')).to
      .exist;
    expect(element.shadowRoot?.querySelector('oscd-list')).to.exist;
  });

  it('emits only selected LNodeType elements on confirm', async () => {
    const confirmSpy = sinon.spy();
    element.addEventListener('lnode-picker-confirm', confirmSpy);

    (element as any).selectedIds = new Set([
      'TVTR$oscd$_a0be960c8dfd3708',
      'TCTR$oscd$_defaa767081f017d',
    ]);

    (element as any).handleConfirm();

    expect(confirmSpy.calledOnce).to.be.true;

    const selected = confirmSpy.args[0][0].detail.lNodes;
    expect(selected).to.have.length(2);
    expect(
      selected.map((entry: Element) => entry.getAttribute('id'))
    ).to.deep.equal([
      'TVTR$oscd$_a0be960c8dfd3708',
      'TCTR$oscd$_defaa767081f017d',
    ]);
    expect(selected.every((entry: Element) => entry.tagName === 'LNodeType')).to
      .be.true;
    expect(
      selected.some(
        (entry: Element) =>
          entry.getAttribute('id') === 'XSWI$oscd$_74c3c9de7d5cdfad'
      )
    ).to.be.false;
  });

  it('filters entries based on search query', async () => {
    const searchField = element.shadowRoot?.querySelector(
      'oscd-filled-text-field'
    ) as any;
    searchField.value = 'Transformer';
    searchField.dispatchEvent(new Event('input'));
    await element.updateComplete;

    const listItems = element.shadowRoot?.querySelectorAll('oscd-list-item');
    expect(listItems?.length).to.equal(2);
    expect(listItems?.[0].textContent).to.include('Voltage Transformer');
    expect(listItems?.[1].textContent).to.include('Current Transformer');
  });

  it('does not allow selection of existing IDs', async () => {
    element.existingIds = ['TVTR$oscd$_a0be960c8dfd3708'];
    await element.updateComplete;

    const listItems = element.shadowRoot?.querySelectorAll('oscd-list-item');
    expect(listItems?.[0].hasAttribute('disabled')).to.be.true;
    expect(listItems?.[1].hasAttribute('disabled')).to.be.false;
  });

  it('shows no types when the opened document has no DataTypeTemplates', async () => {
    element.doc = new DOMParser().parseFromString(
      '<SCL><LNodeType id="outside" lnClass="XCBR" /></SCL>',
      'application/xml'
    );
    await element.updateComplete;

    expect(element.shadowRoot?.textContent).to.include(
      'No LNode types match your search'
    );
    expect(element.shadowRoot?.textContent).not.to.include('XCBR');
  });
});
