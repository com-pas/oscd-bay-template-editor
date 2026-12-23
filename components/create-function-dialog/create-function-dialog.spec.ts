/* eslint-disable no-unused-expressions */
import { fixture, expect, html, waitUntil } from '@open-wc/testing';
import sinon, { spy } from 'sinon';
import { OscdFilledTextField } from '@omicronenergy/oscd-ui/textfield/OscdFilledTextField.js';
import {
  CreateFunctionDialog,
  CreateFunctionDialogStep,
} from './create-function-dialog.js';
import { emptyDoc } from '../../testfiles.js';
import type { SubFunctionData } from '../../util.js';

if (!customElements.get('create-function-dialog')) {
  customElements.define('create-function-dialog', CreateFunctionDialog);
}

describe('CreateFunctionDialog', () => {
  let element: CreateFunctionDialog;
  let doc: XMLDocument;

  beforeEach(async () => {
    doc = new DOMParser().parseFromString(emptyDoc, 'application/xml');
    element = await fixture(
      html`<create-function-dialog></create-function-dialog>`
    );
    await element.updateComplete;
  });

  it('renders dialog and form fields', () => {
    expect(element.shadowRoot?.querySelector('oscd-dialog')).to.exist;
    expect(
      element.shadowRoot?.querySelector('oscd-filled-text-field[name="name"]')
    ).to.exist;
    expect(
      element.shadowRoot?.querySelector(
        'oscd-scl-text-field[name="description"]'
      )
    ).to.exist;
    expect(
      element.shadowRoot?.querySelector('oscd-scl-text-field[name="type"]')
    ).to.exist;
  });

  it('shows error if name is empty on submit', async () => {
    element.show();
    await element.updateComplete;
    const nextBtn = element.shadowRoot?.querySelector(
      'oscd-filled-button[data-testid="next-button"]'
    ) as HTMLElement;
    nextBtn.click();
    await element.updateComplete;
    const nameField = element.shadowRoot?.querySelector(
      'oscd-filled-text-field[name="name"]'
    ) as any;
    expect(nameField?.error).to.be.true;
    expect(nameField?.errorText).to.equal('Name is required');
  });

  it('shows the function name, description and type when editing', async () => {
    const functionElement = doc.createElement('Function');
    functionElement.setAttribute('name', 'Protection');
    functionElement.setAttribute('desc', 'Function description');
    functionElement.setAttribute('type', 'Test type');
    element.functionElement = functionElement;
    await element.updateComplete;

    element.show();
    await element.updateComplete;

    expect(element.nameField.value).to.equal('Protection');
    expect(element.descriptionField.value).to.equal('Function description');
    expect(element.typeField.value).to.equal('Test type');
  });

  it('shows error if duplicate name exists in parent', async () => {
    const parent = doc.createElement('Bay');
    const child1 = doc.createElement('Function');
    child1.setAttribute('name', 'F1');
    parent.appendChild(child1);
    element.parent = parent;
    element.name = 'F1';
    await element.updateComplete;
    element.show();
    await element.updateComplete;
    const nextBtn = element.shadowRoot?.querySelector(
      'oscd-filled-button[data-testid="next-button"]'
    ) as HTMLElement;
    nextBtn.click();
    await element.updateComplete;
    const nameField = element.shadowRoot?.querySelector(
      'oscd-filled-text-field[name="name"]'
    ) as OscdFilledTextField;
    expect(nameField?.error).to.be.true;
    expect(nameField?.errorText).to.equal(
      'A Function with the name "F1" already exists'
    );
  });

  it('dispatches save event with correct details', async () => {
    const dispatchSpy = spy(element, 'dispatchEvent');
    element.name = 'F2';
    element.description = null;
    element.type = null;
    element.show();
    await element.updateComplete;
    const nextBtn = element.shadowRoot?.querySelector(
      'oscd-filled-button[data-testid="next-button"]'
    ) as HTMLElement;
    nextBtn.click();
    await element.updateComplete;
    await waitUntil(
      () => element.step === CreateFunctionDialogStep.FunctionContent,
      'Step did not advance to Function Content'
    );

    const saveBtn = element.shadowRoot?.querySelector(
      'oscd-filled-button[data-testid="save-button"]'
    ) as HTMLElement;
    saveBtn.click();
    await element.updateComplete;

    expect(dispatchSpy.calledWithMatch(sinon.match.has('type', 'save'))).to.be
      .true;
    const saveEvent = dispatchSpy
      .getCalls()
      .find(call => call.args[0].type === 'save')?.args[0] as CustomEvent;
    expect(saveEvent?.detail).to.deep.equal({
      name: 'F2',
      description: null,
      type: null,
      subFunctions: [],
      lnodes: [],
      functionElement: null,
    });
  });

  it('dispatches cancel event on close', async () => {
    const dispatchSpy = spy(element, 'dispatchEvent');
    element.show();
    await element.updateComplete;
    (element as any).handleClosed();
    await element.updateComplete;
    expect(dispatchSpy.calledWithMatch(sinon.match.has('type', 'cancel'))).to.be
      .true;
  });

  it('closes dialog on Cancel confirmation', async () => {
    element.show();
    await element.updateComplete;
    const cancelBtn = element.shadowRoot?.querySelector(
      'oscd-filled-button[data-testid="cancel-button-step1"]'
    ) as HTMLElement;
    cancelBtn.click();
    await element.updateComplete;

    const confirmDialog = element.shadowRoot?.querySelector(
      'confirm-dialog'
    ) as any;
    expect(confirmDialog).to.exist;

    await confirmDialog.updateComplete;
    expect(confirmDialog.headline).to.equal('Cancel without saving?');
    expect(confirmDialog.variant).to.equal('danger');
    expect(confirmDialog.confirmLabel).to.equal('Yes, cancel');

    const confirmBtn = confirmDialog?.shadowRoot?.querySelector(
      'oscd-filled-button[data-testid="confirm-button"]'
    ) as HTMLElement;
    confirmBtn.click();
    await element.updateComplete;

    const mainDialog = element.shadowRoot?.querySelector(
      'oscd-dialog[id="create-function-dialog"]'
    ) as any;
    await waitUntil(
      () => !mainDialog.open,
      'Main dialog did not close after cancellation'
    );
    expect(mainDialog.open).to.be.false;
  });

  it('resets fields on close', async () => {
    element.name = 'F3';
    element.description = null;
    element.type = null;
    (element as any).handleClosed();
    await element.updateComplete;
    expect(element.name).to.equal('');
    expect(element.description).to.equal(null);
    expect(element.type).to.equal(null);
    const nameField = element.shadowRoot?.querySelector(
      'oscd-filled-text-field[name="name"]'
    ) as any;
    expect(nameField?.error).to.be.false;
    expect(nameField?.errorText).to.equal('');
  });

  it('deletes selected subfunction', async () => {
    element.name = 'F4';
    element.show();
    await element.updateComplete;

    element.subFunctions = [
      {
        id: 'sf1',
        name: 'SF1',
        description: null,
        type: null,
        subFunctions: [],
        lnodes: [],
      },
      {
        id: 'sf2',
        name: 'SF2',
        description: null,
        type: null,
        subFunctions: [],
        lnodes: [],
      },
    ];
    const nextBtn = element.shadowRoot?.querySelector(
      'oscd-filled-button[data-testid="next-button"]'
    ) as HTMLElement;
    nextBtn.click();
    await element.updateComplete;
    await waitUntil(
      () => element.step === CreateFunctionDialogStep.FunctionContent,
      'Step did not advance to Function Content'
    );

    const subFunctionsEditList = element.shadowRoot?.querySelector(
      'edit-list[title="SubFunctions"]'
    );

    const firstSubfunctionElement =
      subFunctionsEditList?.shadowRoot?.querySelector(
        'oscd-list-item[data-testid="edit-list-item-0"]'
      ) as HTMLElement;
    firstSubfunctionElement.click();
    await new Promise(r => {
      setTimeout(r, 0);
    });

    const deleteBtn = subFunctionsEditList?.shadowRoot?.querySelector(
      'oscd-icon-button[data-testid="edit-list-delete-button"]'
    ) as HTMLElement;
    deleteBtn.click();
    await element.updateComplete;

    const confirmBtn = element.confirmDialog.shadowRoot?.querySelector(
      'oscd-filled-button[data-testid="confirm-button"]'
    ) as HTMLElement;
    confirmBtn.click();
    await element.updateComplete;
    expect(element.subFunctions).to.deep.equal([
      {
        id: 'sf2',
        name: 'SF2',
        description: null,
        type: null,
        subFunctions: [],
        lnodes: [],
      },
    ]);
  });

  describe('editing an existing SubFunction from the SubFunction card', () => {
    async function advanceToFunctionContent(): Promise<SubFunctionData[]> {
      element.show();
      await element.updateComplete;
      const nextBtn = element.shadowRoot?.querySelector(
        'oscd-filled-button[data-testid="next-button"]'
      ) as HTMLElement;
      nextBtn.click();
      await element.updateComplete;
      await waitUntil(
        () => element.step === CreateFunctionDialogStep.FunctionContent,
        'Step did not advance to Function Content'
      );
      return element.subFunctions;
    }

    it('opens the SubFunction dialog prefilled when clicking its edit icon', async () => {
      const editDoc = new DOMParser().parseFromString(
        `<?xml version="1.0"?><SCL xmlns="http://www.iec.ch/61850/2003/SCL"><Substation name="S1"><VoltageLevel name="V1"><Bay name="B1"><Function name="F5"><SubFunction name="SF1" desc="d" type="t" /></Function></Bay></VoltageLevel></Substation></SCL>`,
        'application/xml'
      );
      const functionElement = editDoc.querySelector('Function[name="F5"]')!;
      element.functionElement = functionElement;
      element.parent = functionElement.parentElement;
      await advanceToFunctionContent();
      const subFunctionsEditList = element.shadowRoot?.querySelector(
        'edit-list[title="SubFunctions"]'
      ) as any;
      await subFunctionsEditList.updateComplete;

      const editBtn = subFunctionsEditList?.shadowRoot?.querySelector(
        'oscd-icon-button[data-testid="edit-list-item-edit-button-0"]'
      ) as HTMLElement;
      editBtn.click();
      await element.updateComplete;

      expect(element.createSubfunctionDialog.editingSubFunction).to.deep.equal(
        element.subFunctions[0]
      );
    });

    it('saves a nested dialog only into its direct parent and preserves the document until Function save', async () => {
      const editDoc = new DOMParser().parseFromString(
        '<SCL><Substation name="S"><Function name="F"><SubFunction name="A"><SubFunction name="B"><SubFunction name="C"/></SubFunction></SubFunction></Function></Substation></SCL>',
        'application/xml'
      );
      const functionElement = editDoc.querySelector('Function')!;
      element.functionElement = functionElement;
      element.parent = functionElement.parentElement;
      await advanceToFunctionContent();
      const originalXml = new XMLSerializer().serializeToString(editDoc);
      (element as any).handleEditSubFunction(element.subFunctions[0]);
      const outer = element.createSubfunctionDialog;
      await outer.updateComplete;
      (
        outer.shadowRoot!.querySelector(
          '[data-testid="next-button"]'
        ) as HTMLElement
      ).click();
      await outer.updateComplete;
      const nestedList = outer.shadowRoot!.querySelector('edit-list')!;
      nestedList.dispatchEvent(
        new CustomEvent('edit-item', {
          detail: { item: outer.subFunctions[0] },
        })
      );
      const middle = outer.createSubfunctionDialog;
      await middle.updateComplete;
      (
        middle.shadowRoot!.querySelector(
          '[data-testid="next-button"]'
        ) as HTMLElement
      ).click();
      await middle.updateComplete;
      const innerList = middle.shadowRoot!.querySelector('edit-list')!;
      innerList.dispatchEvent(
        new CustomEvent('edit-item', {
          detail: { item: middle.subFunctions[0] },
        })
      );
      const inner = middle.createSubfunctionDialog;
      await inner.updateComplete;
      inner.name = 'C2';
      await inner.updateComplete;
      (
        inner.shadowRoot!.querySelector(
          '[data-testid="next-button"]'
        ) as HTMLElement
      ).click();
      await inner.updateComplete;
      (
        inner.shadowRoot!.querySelector(
          '[data-testid="save-button"]'
        ) as HTMLElement
      ).click();
      await middle.updateComplete;

      expect(middle.subFunctions[0].name).to.equal('C2');
      expect(outer.subFunctions[0].subFunctions[0].name).to.equal('C');
      expect(
        element.subFunctions[0].subFunctions[0].subFunctions[0].name
      ).to.equal('C');
      expect(element.subFunctions.length).to.equal(1);
      expect(new XMLSerializer().serializeToString(editDoc)).to.equal(
        originalXml
      );
      (
        middle.shadowRoot!.querySelector(
          '[data-testid="save-button"]'
        ) as HTMLElement
      ).click();
      await outer.updateComplete;
      expect(outer.subFunctions[0].subFunctions[0].name).to.equal('C2');
      expect(
        element.subFunctions[0].subFunctions[0].subFunctions[0].name
      ).to.equal('C');
      (
        outer.shadowRoot!.querySelector(
          '[data-testid="save-button"]'
        ) as HTMLElement
      ).click();
      await element.updateComplete;
      expect(
        element.subFunctions[0].subFunctions[0].subFunctions[0].name
      ).to.equal('C2');
      expect(new XMLSerializer().serializeToString(editDoc)).to.equal(
        originalXml
      );
    });

    it('updates the SubFunction in place (preserving order) when saved with LNodes', async () => {
      element.name = 'F6';
      await advanceToFunctionContent();
      element.subFunctions = [
        {
          id: 'sf1',
          name: 'SF1',
          description: null,
          type: null,
          subFunctions: [],
          lnodes: [],
        },
        {
          id: 'sf2',
          name: 'SF2',
          description: null,
          type: null,
          subFunctions: [],
          lnodes: [],
        },
      ];
      await element.updateComplete;

      (element as any).handleEditSubFunction(element.subFunctions[0]);
      await element.updateComplete;

      const lnodeType = doc.createElement('LNodeType');
      lnodeType.setAttribute('id', 'T1');

      element.createSubfunctionDialog.dispatchEvent(
        new CustomEvent('save-subfunction', {
          bubbles: true,
          composed: true,
          detail: {
            id: 'sf1',
            name: 'SF1-renamed',
            description: null,
            type: null,
            subFunctions: [],
            lnodes: [lnodeType],
            element: null,
          },
        })
      );
      await element.updateComplete;

      expect(element.subFunctions.length).to.equal(2);
      expect(element.subFunctions[0].name).to.equal('SF1-renamed');
      expect(element.subFunctions[1].name).to.equal('SF2');
    });

    it('adds a new SubFunction without LNodes without asking to delete it', async () => {
      element.name = 'F10';
      await advanceToFunctionContent();
      const confirmSpy = spy(element.confirmDialog, 'show');

      element.createSubfunctionDialog.dispatchEvent(
        new CustomEvent('save-subfunction', {
          bubbles: true,
          composed: true,
          detail: {
            id: 'new-sf',
            name: 'SF1',
            description: null,
            type: null,
            subFunctions: [],
            lnodes: [],
            element: null,
          },
        })
      );
      await element.updateComplete;

      expect(confirmSpy.called).to.be.false;
      expect(element.subFunctions.map(sf => sf.id)).to.deep.equal(['new-sf']);
    });

    it('does not offer to delete a SubFunction with children when its LNodes are removed', async () => {
      element.name = 'F';
      await advanceToFunctionContent();
      const child: SubFunctionData = {
        id: 'child',
        name: 'Child',
        description: null,
        type: null,
        lnodes: [],
        subFunctions: [],
      };
      const existing = {
        ...child,
        id: 'parent',
        name: 'Parent',
        lnodes: [doc.createElement('LNodeType')],
        subFunctions: [child],
      };
      element.subFunctions = [existing];
      const confirmSpy = spy(element.confirmDialog, 'show');
      element.createSubfunctionDialog.dispatchEvent(
        new CustomEvent('save-subfunction', {
          bubbles: true,
          composed: true,
          detail: { ...existing, lnodes: [] },
        })
      );
      expect(confirmSpy.called).to.be.false;
      expect(element.subFunctions[0].subFunctions).to.deep.equal([child]);
    });

    it('asks whether to delete a SubFunction that ends up with no LNodes, and removes it on confirm', async () => {
      const editDoc = new DOMParser().parseFromString(
        `<?xml version="1.0"?><SCL xmlns="http://www.iec.ch/61850/2003/SCL"><Substation name="S1"><VoltageLevel name="V1"><Bay name="B1"><Function name="F7"><SubFunction name="SF1"><LNode lnClass="XCBR" lnInst="1"/></SubFunction></Function></Bay></VoltageLevel></Substation></SCL>`,
        'application/xml'
      );
      const functionElement = editDoc.querySelector('Function[name="F7"]')!;
      element.functionElement = functionElement;
      element.parent = functionElement.parentElement;
      await element.updateComplete;

      const [editing] = await advanceToFunctionContent();
      (element as any).handleEditSubFunction(editing);
      await element.updateComplete;

      element.createSubfunctionDialog.dispatchEvent(
        new CustomEvent('save-subfunction', {
          bubbles: true,
          composed: true,
          detail: { ...editing, lnodes: [] },
        })
      );
      await element.updateComplete;

      const confirmBtn = element.confirmDialog.shadowRoot?.querySelector(
        'oscd-filled-button[data-testid="confirm-button"]'
      ) as HTMLElement;
      confirmBtn.click();
      await element.updateComplete;

      expect(element.subFunctions).to.deep.equal([]);
    });

    it('keeps an empty SubFunction when the user declines to delete it', async () => {
      const editDoc = new DOMParser().parseFromString(
        `<?xml version="1.0"?><SCL xmlns="http://www.iec.ch/61850/2003/SCL"><Substation name="S1"><VoltageLevel name="V1"><Bay name="B1"><Function name="F8"><SubFunction name="SF1"><LNode lnClass="XCBR" lnInst="1"/></SubFunction></Function></Bay></VoltageLevel></Substation></SCL>`,
        'application/xml'
      );
      const functionElement = editDoc.querySelector('Function[name="F8"]')!;
      element.functionElement = functionElement;
      element.parent = functionElement.parentElement;
      await element.updateComplete;

      const [editing] = await advanceToFunctionContent();
      (element as any).handleEditSubFunction(editing);
      await element.updateComplete;

      element.createSubfunctionDialog.dispatchEvent(
        new CustomEvent('save-subfunction', {
          bubbles: true,
          composed: true,
          detail: { ...editing, lnodes: [] },
        })
      );
      await element.updateComplete;

      const cancelBtn = element.confirmDialog.shadowRoot?.querySelector(
        'oscd-filled-button[data-testid="cancel-button"]'
      ) as HTMLElement;
      cancelBtn.click();
      await element.updateComplete;

      expect(element.subFunctions.length).to.equal(1);
      expect(element.subFunctions[0].id).to.equal(editing.id);
      expect(element.subFunctions[0].element).to.equal(editing.element);
      expect(element.subFunctions[0].lnodes).to.deep.equal([]);
    });
  });
});
