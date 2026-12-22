/* eslint-disable import/no-extraneous-dependencies */
/* eslint-disable @typescript-eslint/no-unused-vars */
import { LitElement, html, css, svg, nothing } from 'lit';
import { property, state, query } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { createRef, Ref, ref } from 'lit/directives/ref.js';
import { ScopedElementsMixin } from '@open-wc/scoped-elements/lit-element.js';
import { newEditEventV2 } from '@openscd/oscd-api/utils.js';
import { OscdMenu } from '@omicronenergy/oscd-ui/menu/OscdMenu.js';
import { OscdMenuItem } from '@omicronenergy/oscd-ui/menu/OscdMenuItem.js';
import { OscdIcon } from '@omicronenergy/oscd-ui/icon/OscdIcon.js';
import { OscdFilledButton } from '@omicronenergy/oscd-ui/button/OscdFilledButton.js';
import {
  getSLDAttributes,
  updateSLDAttributes,
  getSldSvgs,
  isFunctionEmpty,
} from '../../util.js';
import {
  buildFunctionLinks,
  buildSourceRefKey,
  buildFunctionLinkPath,
  type FunctionLink,
  FunctionBoxGeometry,
} from './function-links.js';
import {
  FunctionContentPanel,
  type LNodeSelectionContext,
} from './function-content-panel.js';
import { buildRemoveSourceRefEdits } from '../function-link-dialog/link-edits.js';
import {
  FunctionLinkOverview,
  type FunctionLinkOverviewSaveDetail,
} from './function-link-overview.js';
import { groupFunctionsByPosition } from './function-stacks.js';
import {
  LINK_SERVICE_COLORS,
  FUNCTION_DIAGRAM_HOVER_WIDTH_PX,
  FUNCTION_DIAGRAM_SELECTED_WIDTH_PX,
  FUNCTION_DIAGRAM_HIGHLIGHT_COLOR,
  SOURCE_CANDIDATE_HIGHLIGHT_STYLE,
  EMPTY_FUNCTION_STYLE,
} from '../../const.js';

type Point = [number, number];

const STACK_SELECTED_FILL =
  'color-mix(in srgb, var(--oscd-violet) 35%, var(--oscd-base3))';

const LINK_SERVICES = Object.keys(LINK_SERVICE_COLORS).sort((a, b) =>
  a.localeCompare(b)
);

type FunctionData = {
  element: Element;
  name: string;
  x: number;
  y: number;
  parent?: Element | null;
};

type HoverTarget = {
  kind: 'function' | 'stack' | 'row';
  fn: FunctionData;
  group?: FunctionData[];
};

function getFunctionStackKey(group: FunctionData[]): string {
  return `${group[0].x}:${group[0].y}`;
}

export class FunctionsLayer extends ScopedElementsMixin(LitElement) {
  static get scopedElements() {
    return {
      'function-content-panel': FunctionContentPanel,
      'function-link-overview': FunctionLinkOverview,
      'oscd-menu': OscdMenu,
      'oscd-menu-item': OscdMenuItem,
      'oscd-icon': OscdIcon,
      'oscd-filled-button': OscdFilledButton,
    };
  }

  @state()
  selectedFunctionElement?: Element;

  @state()
  private contextMenu?: { element: Element; x: number; y: number };

  private readonly FUNCTION_BOX = {
    HEIGHT: 0.9,
    ICON_SIZE: 0.45,
    ICON_WIDTH: 0.45,
    FONT_SIZE: 0.45,
    CHAR_WIDTH: 0.27,
    PADDING: 0.3,
    SPACING: 0.05,
    MIN_WIDTH: 1.5,
    BORDER_RADIUS: 0.15,
    STROKE_WIDTH: 0.04,
    NORMAL_STROKE_WIDTH: 0.02,
  } as const;

  private readonly FUNCTION_COLORS = {
    NORMAL_FILL: 'white',
    PREVIEW_FILL: 'rgba(33, 150, 243, 0.1)',
    PREVIEW_STROKE: '#2196f3',
    STROKE: 'currentColor',
  } as const;

  @property({ attribute: false })
  doc?: XMLDocument;

  @property({ attribute: false })
  substation?: Element;

  @property({ type: Number })
  editCount: number = -1;

  @property({ type: Number })
  gridSize: number = 24;

  @property({ type: Boolean })
  disabled: boolean = false;

  @property({ type: String })
  nsp: string = 'eosld';

  @property({ attribute: false })
  placing?: Element;

  @property({ attribute: false })
  placingOffset: Point = [0, 0];

  @property({ attribute: false })
  onStartPlaceFunction?: (element: Element, offset: Point) => void;

  @property({ attribute: false })
  onDonePlaceFunction?: () => void;

  @property({ attribute: false })
  onHoverFunction?: (funcElement: Element | null) => void;

  @property({ attribute: false })
  onSelectFunction?: (element: Element | null) => void;

  @property({ attribute: false })
  onContextMenuFunction?: (element: Element | null) => void;

  @property({ attribute: false })
  resolveFunctionParent?: (element: Element) => Element | null;

  @property({ attribute: false })
  onCreateFunctionLink?: (context: LNodeSelectionContext) => void;

  @property({ attribute: false })
  onCancelCreateFunctionLink?: () => void;

  @property({ attribute: false })
  onSelectSourceFunction?: (sourceFunction: Element) => void;

  @property({ attribute: false })
  onEditFunction?: (functionElement: Element) => void;

  @property({ attribute: false })
  linkSourceCandidates: Element[] = [];

  @property({ type: Boolean })
  selectingLinkSource = false;

  @property({ type: Boolean })
  showLinks = true;

  @state()
  functions: FunctionData[] = [];

  private functionGroups: FunctionData[][] = [];

  @state()
  mouseX = 0;

  @state()
  mouseY = 0;

  @state()
  sldOffsetTop = 0;

  @state()
  sldOffsetLeft = 0;

  @state()
  private hoveredTarget: HoverTarget | null = null;

  @state()
  private focusedTarget: HoverTarget | null = null;

  private reportedHover: Element | null = null;

  @state()
  private focusedFunction: Element | null = null;

  @state()
  private keyboardFocusedSelfLink: string | null = null;

  @state()
  private selectedLink: string | null = null;

  @state()
  private expandedOverviewDetails = true;

  @state()
  private expandedStackKey?: string;

  @query('svg')
  svg!: SVGSVGElement;

  @query('#functions-context-menu-anchor')
  private readonly menuAnchor!: HTMLSpanElement;

  coordinatesRef: Ref<HTMLElement> = createRef();

  private contextMenuRef: Ref<any> = createRef();

  private readonly handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && this.selectedFunctionElement) {
      this.selectedFunctionElement = undefined;
      this.onCancelCreateFunctionLink?.();
    }
  };

  private readonly handleResize = () => this.calculateSldOffset();

  connectedCallback() {
    super.connectedCallback();
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('resize', this.handleResize);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('resize', this.handleResize);
  }

  firstUpdated() {
    this.calculateSldOffset();
  }

  updated(changedProperties: Map<string, any>) {
    super.updated(changedProperties);

    if (changedProperties.has('selectedFunctionElement'))
      this.onSelectFunction?.(this.selectedFunctionElement ?? null);
    if (changedProperties.has('contextMenu'))
      this.onContextMenuFunction?.(this.contextMenu?.element ?? null);

    if (
      changedProperties.has('doc') ||
      changedProperties.has('substation') ||
      changedProperties.has('gridSize') ||
      changedProperties.has('editCount')
    ) {
      this.functions = this.extractFunctions();
      this.functionGroups = groupFunctionsByPosition(this.functions);
      if (
        this.expandedStackKey &&
        !this.functionGroups.some(
          group =>
            group.length > 1 &&
            getFunctionStackKey(group) === this.expandedStackKey
        )
      )
        this.expandedStackKey = undefined;
    }

    if (
      changedProperties.has('doc') ||
      changedProperties.has('substation') ||
      changedProperties.has('gridSize')
    ) {
      requestAnimationFrame(() => this.calculateSldOffset());
    }

    if (
      this.selectedLink &&
      (changedProperties.has('doc') ||
        changedProperties.has('substation') ||
        changedProperties.has('editCount')) &&
      !this.getSelectedLink(this.getFunctionLinks())
    ) {
      this.closeLinkOverview();
    }

    const hover = this.getHoverTarget();
    let parentFunction = hover?.fn.element ?? null;
    if (hover?.kind === 'stack' && hover.group) {
      const parents = hover.group.map(item =>
        this.resolveFunctionParent
          ? this.resolveFunctionParent(item.element)
          : item.element.parentElement
      );
      if (!parents[0] || parents.some(parent => parent !== parents[0]))
        parentFunction = null;
    }
    if (parentFunction !== this.reportedHover) {
      this.reportedHover = parentFunction;
      this.onHoverFunction?.(parentFunction);
    }
  }

  private calculateSldOffset() {
    const parent = this.parentElement;
    if (!parent) return;

    const sldEditor = parent.querySelector('sld-editor');
    const svgs = sldEditor ? getSldSvgs(sldEditor) : [];
    const substations = Array.from(
      (this.substation?.ownerDocument ?? this.doc)?.querySelectorAll(
        ':root > Substation'
      ) ?? []
    );
    const idx = this.substation ? substations.indexOf(this.substation) : 0;
    const sldSvg = svgs[idx] ?? null;

    if (!sldSvg) {
      console.warn(
        '[FunctionsLayer] Could not find SVG for substation. SLD offset calculation skipped.'
      );
      return;
    }

    const sldRect = sldSvg.getBoundingClientRect();
    const hostRect = this.getBoundingClientRect();
    this.sldOffsetTop = sldRect.top - hostRect.top;
    this.sldOffsetLeft = sldRect.left - hostRect.left;
  }

  private svgCoordinates(clientX: number, clientY: number): [number, number] {
    if (!this.svg) return [0, 0];
    const pt = this.svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const { x, y } = pt.matrixTransform(this.svg.getScreenCTM()!.inverse());
    return [x, y];
  }

  positionCoordinates(e: MouseEvent) {
    const coordinatesDiv = this.coordinatesRef?.value;
    if (coordinatesDiv) {
      coordinatesDiv.style.top = `${e.clientY}px`;
      coordinatesDiv.style.left = `${e.clientX + 16}px`;
    }
  }

  private extractFunctions(): FunctionData[] {
    if (!this.doc) return [];

    const scope: Element | Document = this.substation ?? this.doc;
    const functions = Array.from(
      scope.querySelectorAll('Function, EqFunction')
    );
    const result: FunctionData[] = [];

    functions.forEach(fn => {
      const xAttr = getSLDAttributes(fn, 'x');
      const yAttr = getSLDAttributes(fn, 'y');

      if (!xAttr || !yAttr) return;

      const x = Number.parseFloat(xAttr);
      const y = Number.parseFloat(yAttr);

      if (!Number.isFinite(x) || !Number.isFinite(y)) return;

      result.push({
        element: fn,
        name: fn.getAttribute('name') || 'Unknown',
        x,
        y,
        parent: fn.parentElement || null,
      });
    });

    return result;
  }

  private getFunctionGroups(): FunctionData[][] {
    return this.functionGroups;
  }

  private getFunctionGroup(fn: FunctionData): FunctionData[] {
    return (
      this.getFunctionGroups().find(group =>
        group.some(item => item.element === fn.element)
      ) ?? [fn]
    );
  }

  private getStackTop(group: FunctionData[]): FunctionData {
    return (
      group.find(fn => fn.element === this.selectedFunctionElement) ??
      group[group.length - 1]
    );
  }

  private getExpandedStackLayout(group: FunctionData[]) {
    const { width, height } = this.getSvgDimensions();
    const rowHeight = 1.15;
    const headerHeight = 1;
    const panelHeight = headerHeight + group.length * rowHeight;
    const panelWidth = 5.4;
    const { y } = group[0];
    const stack = this.getCollapsedStackGeometry(group);
    const hostWidth = this.getBoundingClientRect().width;
    const visibleLeft = Math.max(0, -this.sldOffsetLeft / this.gridSize);
    const visibleRight = hostWidth
      ? Math.min(width, (hostWidth - this.sldOffsetLeft) / this.gridSize)
      : width;
    const left =
      visibleRight - stack.right >= stack.left - visibleLeft
        ? stack.right + 0.35
        : stack.left - panelWidth - 0.35;
    const top = Math.max(
      0,
      Math.min(y - panelHeight / 2, height - panelHeight)
    );

    return {
      left,
      top,
      width: panelWidth,
      height: panelHeight,
      headerHeight,
      rowHeight,
    };
  }

  private getExpandedRowGeometry(
    group: FunctionData[],
    fn: FunctionData
  ): FunctionBoxGeometry {
    const layout = this.getExpandedStackLayout(group);
    const index = group.indexOf(fn);
    const x = layout.left + layout.width / 2;
    const y =
      layout.top + layout.headerHeight + (index + 0.5) * layout.rowHeight;

    return {
      x,
      y,
      width: layout.width,
      height: layout.rowHeight,
      left: layout.left,
      right: layout.left + layout.width,
      top: y - layout.rowHeight / 2,
      bottom: y + layout.rowHeight / 2,
    };
  }

  private getSvgDimensions(): { width: number; height: number } {
    const substation =
      this.substation ?? this.doc?.querySelector(':root > Substation');
    const w = substation
      ? Number.parseFloat(getSLDAttributes(substation, 'w') ?? '0')
      : 0;
    const h = substation
      ? Number.parseFloat(getSLDAttributes(substation, 'h') ?? '0')
      : 0;
    return {
      width: Math.max(1, w),
      height: Math.max(1, h),
    };
  }

  private calculateFunctionBoxWidth(name: string): number {
    const { ICON_WIDTH, CHAR_WIDTH, PADDING, SPACING, MIN_WIDTH } =
      this.FUNCTION_BOX;
    const textWidth = name.length * CHAR_WIDTH;
    return Math.max(MIN_WIDTH, ICON_WIDTH + SPACING + textWidth + PADDING);
  }

  private calculateStackCounterWidth(group: FunctionData[]): number {
    const counter = `+${group.length - 1}`;
    return counter.length * this.FUNCTION_BOX.CHAR_WIDTH + 0.3;
  }

  private finalizeFunctionPlacement(fn: FunctionData): void {
    const x = this.mouseX - this.placingOffset[0];
    const y = this.mouseY - this.placingOffset[1];

    const edit = updateSLDAttributes(fn.element, this.nsp, {
      x: x.toString(),
      y: y.toString(),
    });
    this.dispatchEvent(newEditEventV2(edit));
    this.onDonePlaceFunction?.();
  }

  private handleMouseMove(e: MouseEvent) {
    if (this.disabled) return;
    const [x, y] = this.svgCoordinates(e.clientX, e.clientY);
    this.mouseX = Math.floor(x);
    this.mouseY = Math.floor(y);
    this.positionCoordinates(e);
  }

  private handleFunctionClick(fn: FunctionData, e: MouseEvent) {
    if (this.disabled) return;

    e.stopPropagation();

    if (this.selectingLinkSource) {
      this.expandedStackKey = undefined;
      if (this.linkSourceCandidates.includes(fn.element)) {
        this.onSelectSourceFunction?.(fn.element);
      }
      return;
    }

    if (this.placing === fn.element) {
      this.finalizeFunctionPlacement(fn);
      return;
    }

    // Ctrl/Cmd + click to start placing, regular click to select
    if (e.ctrlKey || e.metaKey) {
      this.expandedStackKey = undefined;
      this.startPlacingFunction(fn);
    } else {
      const group = this.getFunctionGroup(fn);
      if (
        this.expandedStackKey &&
        this.expandedStackKey !== getFunctionStackKey(group)
      )
        this.expandedStackKey = undefined;
      this.selectedFunctionElement = fn.element;
    }
  }

  private handleStackClick(group: FunctionData[], e: MouseEvent) {
    if (this.disabled) return;
    e.stopPropagation();

    if (e.ctrlKey || e.metaKey) {
      this.expandedStackKey = undefined;
      this.startPlacingFunction(this.getStackTop(group));
      return;
    }

    this.toggleStack(group);
  }

  private toggleStack(group: FunctionData[]) {
    const key = getFunctionStackKey(group);
    this.expandedStackKey = this.expandedStackKey === key ? undefined : key;
  }

  private handleStackKeyDown(group: FunctionData[], e: KeyboardEvent) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation();
    if (!this.disabled) this.toggleStack(group);
  }

  private handleStackContextMenu(group: FunctionData[], e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    this.expandedStackKey = getFunctionStackKey(group);
  }

  private handleStackRowClick(fn: FunctionData, e: MouseEvent) {
    e.stopPropagation();
    if (this.disabled) return;
    if (this.selectingLinkSource) {
      if (this.linkSourceCandidates.includes(fn.element))
        this.onSelectSourceFunction?.(fn.element);
      return;
    }
    this.selectedFunctionElement = fn.element;
  }

  private handleStackRowKeyDown(fn: FunctionData, e: KeyboardEvent) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation();
    if (this.disabled) return;
    if (this.selectingLinkSource) {
      if (this.linkSourceCandidates.includes(fn.element))
        this.onSelectSourceFunction?.(fn.element);
      return;
    }
    this.selectedFunctionElement = fn.element;
  }

  private handleStackRowContextMenu(fn: FunctionData, e: MouseEvent) {
    this.selectedFunctionElement = fn.element;
    this.handleFunctionContextMenu(fn, e);
  }

  private handleFunctionContextMenu(fn: FunctionData, e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const group = this.getFunctionGroup(fn);
    if (
      this.expandedStackKey &&
      this.expandedStackKey !== getFunctionStackKey(group)
    )
      this.expandedStackKey = undefined;
    this.contextMenu = { element: fn.element, x: e.clientX, y: e.clientY };
    requestAnimationFrame(() => {
      this.menuAnchor.style.left = `${e.clientX}px`;
      this.menuAnchor.style.top = `${e.clientY}px`;
      this.contextMenuRef.value?.show();
    });
  }

  private closeContextMenu() {
    this.contextMenu = undefined;
  }

  private startPlacingFunction(fn: FunctionData) {
    const offset: Point = [this.mouseX - fn.x, this.mouseY - fn.y];
    this.onStartPlaceFunction?.(fn.element, offset);
  }

  private handleMoveFunction() {
    const el = this.contextMenu?.element;
    if (!el) return;
    const fn = this.functions.find(f => f.element === el);
    if (!fn) return;
    this.startPlacingFunction(fn);
    this.closeContextMenu();
  }

  private handleEditFunction(functionElement: Element | undefined) {
    this.closeContextMenu();
    if (functionElement) this.onEditFunction?.(functionElement);
  }

  private handleContainerClick(e: MouseEvent) {
    if (this.placing) {
      const placingFn = this.functions.find(fn => fn.element === this.placing);
      if (placingFn) {
        this.finalizeFunctionPlacement(placingFn);
      }
    }
  }

  private handleCanvasClick(e: MouseEvent) {
    e.stopPropagation();
    this.expandedStackKey = undefined;
    this.handleContainerClick(e);
  }

  private getHoverTarget(): HoverTarget | null {
    let target = this.hoveredTarget ?? this.focusedTarget;
    if (this.contextMenu || this.placing || !target) return null;
    const targetElement = target.fn.element;
    if (!this.functions.some(fn => fn.element === targetElement)) return null;
    if (target.kind === 'stack') {
      const group = this.getFunctionGroup(target.fn);
      if (group.length < 2) return null;
      target = { ...target, group };
    }
    if (
      target.kind === 'stack' &&
      target.group &&
      this.expandedStackKey === getFunctionStackKey(target.group)
    )
      return null;
    if (
      target.kind === 'row' &&
      !this.functionGroups.some(
        group =>
          group.length > 1 &&
          getFunctionStackKey(group) === this.expandedStackKey &&
          group.some(fn => fn.element === targetElement)
      )
    )
      return null;
    return target;
  }

  private handleFunctionMouseEnter(
    fn: FunctionData,
    kind: HoverTarget['kind'],
    group?: FunctionData[]
  ) {
    if (!this.placing && !this.contextMenu)
      this.hoveredTarget = { fn, kind, group };
  }

  private handleFunctionMouseLeave() {
    this.hoveredTarget = null;
  }

  private handleFunctionFocusIn(
    fn: FunctionData,
    kind: HoverTarget['kind'],
    e: FocusEvent,
    group?: FunctionData[]
  ) {
    this.focusedFunction = fn.element;
    this.keyboardFocusedSelfLink =
      e.target instanceof Element && e.target.matches(':focus-visible')
        ? e.target.getAttribute('data-link-id')
        : null;
    if (
      !this.contextMenu &&
      e.target instanceof Element &&
      e.target.matches(':focus-visible')
    )
      this.focusedTarget = { fn, kind, group };
  }

  private handleFunctionFocusOut(e: FocusEvent) {
    if (
      e.currentTarget instanceof SVGElement &&
      e.relatedTarget instanceof Node &&
      e.currentTarget.contains(e.relatedTarget)
    )
      return;
    this.focusedFunction = null;
    this.focusedTarget = null;
    this.keyboardFocusedSelfLink = null;
  }

  private getActiveStackRow(): Element | null {
    const group = this.functionGroups.find(
      items =>
        items.length > 1 && getFunctionStackKey(items) === this.expandedStackKey
    );
    if (!group) return null;
    const hover = this.getHoverTarget();
    if (
      hover?.kind === 'row' &&
      group.some(fn => fn.element === hover.fn.element)
    )
      return hover.fn.element;
    const selected = this.contextMenu?.element ?? this.selectedFunctionElement;
    return group.some(fn => fn.element === selected) ? selected ?? null : null;
  }

  private getLinkOpacity(link: FunctionLink): number | undefined {
    const group = this.functionGroups.find(
      items =>
        items.length > 1 && getFunctionStackKey(items) === this.expandedStackKey
    );
    if (!group) return undefined;
    const active = this.getActiveStackRow();
    if (active)
      return link.sourceFunction === active || link.sinkFunction === active
        ? 1
        : 0.1;
    return group.some(
      fn =>
        fn.element === link.sourceFunction || fn.element === link.sinkFunction
    )
      ? 1
      : 0.2;
  }

  private getFunctionOpacity(fn: FunctionData, links: FunctionLink[]): number {
    const active = this.getActiveStackRow();
    if (
      !active ||
      fn.element === active ||
      fn.element === this.selectedFunctionElement
    )
      return 1;
    return links.some(
      link =>
        (link.sourceFunction === active && link.sinkFunction === fn.element) ||
        (link.sinkFunction === active && link.sourceFunction === fn.element)
    )
      ? 1
      : 0.35;
  }

  private getFunctionLinks(): FunctionLink[] {
    const scope: Element | Document | null =
      this.substation ?? this.doc ?? null;
    return buildFunctionLinks(scope, this.doc);
  }

  private isLinkVisible(link: FunctionLink): boolean {
    return (
      this.showLinks ||
      link.id === this.selectedLink ||
      link.sourceFunction === this.getHoverTarget()?.fn.element ||
      link.sinkFunction === this.getHoverTarget()?.fn.element ||
      (link.sourceFunction === link.sinkFunction &&
        link.sourceFunction === this.focusedFunction)
    );
  }

  private getSelectedLink(
    functionLinks: FunctionLink[]
  ): FunctionLink | undefined {
    return functionLinks.find(link => link.id === this.selectedLink);
  }

  private getLinkOverviewTop(selectedLink: FunctionLink): number | undefined {
    const sourceFn = this.functions.find(
      fn => fn.element === selectedLink.sourceFunction
    );
    const sinkFn = this.functions.find(
      fn => fn.element === selectedLink.sinkFunction
    );
    if (!sourceFn || !sinkFn) return undefined;

    const lowestBottom = Math.max(
      this.getFunctionBoxGeometry(sourceFn).bottom,
      this.getFunctionBoxGeometry(sinkFn).bottom
    );
    return this.sldOffsetTop + lowestBottom * this.gridSize + 12;
  }

  private getFunctionChipGeometry(fn: FunctionData): FunctionBoxGeometry {
    const width = this.calculateFunctionBoxWidth(fn.name);
    return {
      x: fn.x,
      y: fn.y,
      width,
      height: this.FUNCTION_BOX.HEIGHT,
      left: fn.x - width / 2,
      right: fn.x + width / 2,
      top: fn.y - this.FUNCTION_BOX.HEIGHT / 2,
      bottom: fn.y + this.FUNCTION_BOX.HEIGHT / 2,
    };
  }

  private getFunctionBoxGeometry(fn: FunctionData): FunctionBoxGeometry {
    const group = this.getFunctionGroup(fn);
    if (group.length < 2) return this.getFunctionChipGeometry(fn);

    if (this.expandedStackKey === getFunctionStackKey(group))
      return this.getExpandedRowGeometry(group, fn);

    return this.getCollapsedStackGeometry(group);
  }

  private getCollapsedStackGeometry(
    group: FunctionData[]
  ): FunctionBoxGeometry {
    const top = this.getStackTop(group);
    const width =
      this.calculateFunctionBoxWidth(top.name) +
      this.calculateStackCounterWidth(group);
    return {
      x: top.x,
      y: top.y,
      width,
      height: this.FUNCTION_BOX.HEIGHT,
      left: top.x - width / 2,
      right: top.x + width / 2,
      top: top.y - this.FUNCTION_BOX.HEIGHT / 2,
      bottom: top.y + this.FUNCTION_BOX.HEIGHT / 2,
    };
  }

  private handleLinkClick(linkId: string) {
    this.selectedLink = linkId;
  }

  private closeLinkOverview() {
    this.selectedLink = null;
  }

  private toggleOverviewLinkDetails() {
    this.expandedOverviewDetails = !this.expandedOverviewDetails;
  }

  private saveLinkOverviewChanges(
    links: FunctionLink[],
    detail: FunctionLinkOverviewSaveDetail
  ) {
    if (!this.selectedLink) {
      this.closeLinkOverview();
      return;
    }

    const selectedLink = this.getSelectedLink(links);
    if (!selectedLink) {
      this.closeLinkOverview();
      return;
    }

    const removedSourceRefsByKey = new Map<string, Element>();

    selectedLink.sourceRefs.forEach(sourceRef => {
      const sourceRefKey = buildSourceRefKey(sourceRef);
      if (
        detail.deleteWholeLink ||
        detail.removedSourceRefKeys.includes(sourceRefKey)
      ) {
        removedSourceRefsByKey.set(sourceRefKey, sourceRef);
      }
    });

    const edits = buildRemoveSourceRefEdits(
      Array.from(removedSourceRefsByKey.values())
    );

    if (edits.length) {
      this.dispatchEvent(
        newEditEventV2(edits, {
          title: 'Update Function Links',
        })
      );
    }

    this.closeLinkOverview();
  }

  private renderFunctionLink(link: FunctionLink) {
    if (link.sourceFunction === link.sinkFunction) return nothing;

    const sourceFn = this.functions.find(
      fn => fn.element === link.sourceFunction
    );
    const sinkFn = this.functions.find(fn => fn.element === link.sinkFunction);

    if (!sourceFn || !sinkFn) return nothing;

    const sourceBox = this.getFunctionBoxGeometry(sourceFn);
    const sinkBox = this.getFunctionBoxGeometry(sinkFn);
    const laneOffset =
      (link.parallelIndex - (link.parallelCount - 1) / 2) * 0.35;
    const path = buildFunctionLinkPath(sourceBox, sinkBox, laneOffset);
    const color = LINK_SERVICE_COLORS[link.service];
    const selected = this.selectedLink === link.id;

    return svg`
      <g class="function-link ${selected ? 'selected' : ''}">
        <path
          class="function-link-visible"
          d="${path}"
          stroke="${color}"
          style="${
            this.getLinkOpacity(link) === undefined
              ? nothing
              : `opacity:${this.getLinkOpacity(link)}`
          }"
          marker-end="url(#function-link-arrow-${link.service})"
        ></path>
        <path
          class="function-link-hitbox"
          data-testid="function-link-hitbox"
          data-link-id="${link.id}"
          d="${path}"
          @click=${(e: MouseEvent) => {
            e.stopPropagation();
            this.handleLinkClick(link.id);
          }}
        ></path>
      </g>
    `;
  }

  private renderSelfLinkBadge(
    fn: FunctionData,
    link: FunctionLink,
    overlay = false,
    box = this.getFunctionChipGeometry(fn),
    accessible = false
  ) {
    const cx = accessible
      ? box.right - 0.45 - link.parallelIndex * 0.55
      : box.right + link.parallelIndex * 0.65;
    const cy = accessible ? box.y : box.top;
    const color = LINK_SERVICE_COLORS[link.service];
    const keyboardFocused = overlay && this.keyboardFocusedSelfLink === link.id;
    const blocked =
      overlay &&
      this.selectingLinkSource &&
      !this.linkSourceCandidates.includes(fn.element);
    return svg`
      <g
        class="self-link ${overlay ? 'self-link-overlay' : ''} ${
      this.selectedLink === link.id ? 'selected' : ''
    } ${keyboardFocused ? 'keyboard-focused' : ''} ${
      blocked ? 'source-blocked' : ''
    }"
        data-testid="${overlay ? 'self-link-overlay' : 'self-link'}"
        data-link-id="${link.id}"
        style="${
          this.getLinkOpacity(link) === undefined
            ? nothing
            : `opacity:${this.getLinkOpacity(link)}`
        }"
        role="${overlay && !accessible ? nothing : 'button'}"
        tabindex="${overlay && !accessible ? nothing : '0'}"
        aria-hidden="${overlay && !accessible ? 'true' : nothing}"
        aria-label="${
          overlay && !accessible
            ? nothing
            : `${link.service} self-link for ${fn.name}`
        }"
        @mouseenter=${
          overlay
            ? () =>
                this.handleFunctionMouseEnter(
                  fn,
                  accessible ? 'row' : 'function'
                )
            : nothing
        }
        @mouseleave=${overlay ? () => this.handleFunctionMouseLeave() : nothing}
        @focusin=${
          overlay
            ? (e: FocusEvent) =>
                this.handleFunctionFocusIn(
                  fn,
                  accessible ? 'row' : 'function',
                  e
                )
            : nothing
        }
        @focusout=${
          overlay ? (e: FocusEvent) => this.handleFunctionFocusOut(e) : nothing
        }
        @contextmenu=${
          overlay
            ? (e: MouseEvent) => this.handleFunctionContextMenu(fn, e)
            : nothing
        }
        @click=${(e: MouseEvent) => {
          e.stopPropagation();
          this.handleLinkClick(link.id);
        }}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          e.stopPropagation();
          this.handleLinkClick(link.id);
        }}
      >
        <circle class="self-link-indicator" cx="${cx}" cy="${cy}" r="0.28"
          fill="var(--oscd-base3)" stroke="${color}" stroke-width="0.06"></circle>
        <circle class="self-link-focus" cx="${cx}" cy="${cy}" r="0.36"
          fill="none" stroke="${color}" stroke-width="0.05"></circle>
        <text x="${cx}" y="${cy}" text-anchor="middle"
          dominant-baseline="central" alignment-baseline="central"
          font-family="Material Symbols Outlined" font-size="0.4px"
          fill="${color}">repeat</text>
        <title>${link.service} self-link</title>
      </g>
    `;
  }

  private renderFunction(
    fn: FunctionData,
    preview: boolean,
    selfLinks: FunctionLink[],
    geometry: FunctionBoxGeometry | undefined,
    stackGroup: FunctionData[] | undefined,
    links: FunctionLink[]
  ) {
    if (this.placing === fn.element && !preview) {
      return nothing;
    }
    const isPlacing = this.placing === fn.element;
    const functionGeometry = geometry ?? this.getFunctionChipGeometry(fn);
    let { x, y } = functionGeometry;

    if (isPlacing) {
      x = this.mouseX - this.placingOffset[0];
      y = this.mouseY - this.placingOffset[1];
    }

    const {
      HEIGHT,
      ICON_SIZE,
      ICON_WIDTH,
      FONT_SIZE,
      PADDING,
      SPACING,
      BORDER_RADIUS,
      STROKE_WIDTH,
      NORMAL_STROKE_WIDTH,
    } = this.FUNCTION_BOX;
    const { NORMAL_FILL, PREVIEW_FILL, PREVIEW_STROKE, STROKE } =
      this.FUNCTION_COLORS;

    const boxWidth = functionGeometry.width;
    const rectX = x - boxWidth / 2;
    const rectY = y - HEIGHT / 2;

    const hover = this.getHoverTarget();
    const isHovered = stackGroup
      ? hover?.kind === 'stack' &&
        !!hover.group &&
        getFunctionStackKey(hover.group) === getFunctionStackKey(stackGroup)
      : hover?.kind === 'function' && hover.fn.element === fn.element;
    const isSelected = stackGroup
      ? stackGroup.some(
          item =>
            item.element === this.selectedFunctionElement ||
            item.element === this.contextMenu?.element
        )
      : fn.element === this.selectedFunctionElement ||
        fn.element === this.contextMenu?.element;
    const isOpen =
      !!stackGroup && this.expandedStackKey === getFunctionStackKey(stackGroup);
    let classAttr = 'function';
    if (preview) classAttr += ' preview';
    if (isPlacing) classAttr += ' placing';
    const isSourceCandidate = this.linkSourceCandidates.includes(fn.element);
    if (this.selectingLinkSource && isSourceCandidate)
      classAttr += ' source-candidate';
    if (this.selectingLinkSource && !isSourceCandidate)
      classAttr += ' source-blocked';
    if (isSelected) classAttr += ' selected';

    let fill: string;
    let stroke: string;
    let strokeWidth: number;
    if (isSelected) {
      fill = stackGroup
        ? STACK_SELECTED_FILL
        : FUNCTION_DIAGRAM_HIGHLIGHT_COLOR;
      stroke = FUNCTION_DIAGRAM_HIGHLIGHT_COLOR;
      strokeWidth = FUNCTION_DIAGRAM_SELECTED_WIDTH_PX / this.gridSize;
    } else if (isHovered) {
      fill = NORMAL_FILL;
      stroke = FUNCTION_DIAGRAM_HIGHLIGHT_COLOR;
      strokeWidth = FUNCTION_DIAGRAM_HOVER_WIDTH_PX / this.gridSize;
    } else if (isOpen) {
      fill = NORMAL_FILL;
      stroke = 'var(--oscd-primary)';
      strokeWidth = STROKE_WIDTH;
    } else if (this.selectingLinkSource && isSourceCandidate) {
      fill = SOURCE_CANDIDATE_HIGHLIGHT_STYLE.fill;
      stroke = SOURCE_CANDIDATE_HIGHLIGHT_STYLE.stroke;
      strokeWidth = STROKE_WIDTH * 1.5;
    } else if (preview) {
      fill = PREVIEW_FILL;
      stroke = PREVIEW_STROKE;
      strokeWidth = STROKE_WIDTH;
    } else if (isFunctionEmpty(fn.element)) {
      fill = EMPTY_FUNCTION_STYLE.fill;
      stroke = EMPTY_FUNCTION_STYLE.stroke;
      strokeWidth = STROKE_WIDTH;
    } else {
      fill = NORMAL_FILL;
      stroke = STROKE;
      strokeWidth = NORMAL_STROKE_WIDTH;
    }

    const centerY = rectY + HEIGHT / 2;
    const stackLabel = stackGroup
      ? `${stackGroup.length} functions at this position: ${stackGroup
          .map(item => item.name)
          .join(', ')}`
      : '';
    const tooltip = stackGroup
      ? `${stackGroup
          .map(item => item.name)
          .join(', ')}. Click to choose a function`
      : fn.name;
    const counter = stackGroup ? `+${stackGroup.length - 1}` : '';
    const counterWidth = stackGroup
      ? this.calculateStackCounterWidth(stackGroup)
      : 0;
    const right = rectX + boxWidth;
    const inset = strokeWidth / 2;
    const radius = Math.max(0, BORDER_RADIUS - inset);
    const counterLeft = right - counterWidth;
    const counterRight = right - inset;
    const counterTop = rectY + inset;
    const counterBottom = rectY + HEIGHT - inset;
    let counterFill = 'currentColor';
    if (isOpen) counterFill = 'var(--oscd-primary)';
    if (isSelected) counterFill = FUNCTION_DIAGRAM_HIGHLIGHT_COLOR;
    let textColor = 'light-dark(var(--oscd-base03), var(--oscd-base3))';
    if (isSelected)
      textColor = stackGroup
        ? 'var(--oscd-base03)'
        : 'light-dark(var(--oscd-base3), var(--oscd-base03))';

    return svg`<g class="${classAttr}"
         role="${stackGroup ? 'button' : nothing}"
         aria-label="${stackGroup ? stackLabel : nothing}"
         aria-expanded="${
           stackGroup
             ? this.expandedStackKey === getFunctionStackKey(stackGroup)
             : nothing
         }"
         tabindex="0"
         @click=${(e: MouseEvent) =>
           stackGroup
             ? this.handleStackClick(stackGroup, e)
             : this.handleFunctionClick(fn, e)}
         @keydown=${(e: KeyboardEvent) =>
           stackGroup ? this.handleStackKeyDown(stackGroup, e) : nothing}
         style="opacity:${
           stackGroup ? 1 : this.getFunctionOpacity(fn, links)
         };color:${textColor}"
         @mouseenter=${() =>
           this.handleFunctionMouseEnter(
             fn,
             stackGroup ? 'stack' : 'function',
             stackGroup
           )}
         @mouseleave=${() => this.handleFunctionMouseLeave()}
         @focusin=${(e: FocusEvent) =>
           this.handleFunctionFocusIn(
             fn,
             stackGroup ? 'stack' : 'function',
             e,
             stackGroup
           )}
         @focusout=${(e: FocusEvent) => this.handleFunctionFocusOut(e)}
         @contextmenu=${(e: MouseEvent) =>
           stackGroup
             ? this.handleStackContextMenu(stackGroup, e)
             : this.handleFunctionContextMenu(fn, e)}>
        <rect
          x="${rectX}"
          y="${rectY}"
          width="${boxWidth}"
          height="${HEIGHT}"
          fill="${fill}"
          stroke="${stroke}"
          stroke-width="${strokeWidth}"
          rx="${BORDER_RADIUS}"
          id="${fn.name}"
        />
        <text
          x="${rectX + PADDING / 2}"
          y="${rectY + ICON_SIZE / 2 + 0.08}"
          font-size="${ICON_SIZE}px"
          font-family="Material Symbols Outlined"
          dominant-baseline="central"
          alignment-baseline="central"
          fill="currentColor"
        >function</text>
        <text
          x="${rectX + PADDING / 2 + ICON_WIDTH + SPACING}"
          y="${centerY}"
          font-size="${FONT_SIZE}px"
          font-family="Roboto, sans-serif"
          dominant-baseline="central"
          alignment-baseline="central"
          fill="currentColor"
        >${fn.name}</text>
        ${
          stackGroup
            ? svg`<path
                class="function-stack-counter-background"
                d="M ${counterLeft} ${counterTop}
                   H ${counterRight - radius}
                   Q ${counterRight} ${counterTop} ${counterRight} ${
                counterTop + radius
              }
                   V ${counterBottom - radius}
                   Q ${counterRight} ${counterBottom} ${
                counterRight - radius
              } ${counterBottom}
                   H ${counterLeft} Z"
                fill="${counterFill}"
              ></path>
              <text
                class="function-stack-counter"
                x="${(counterLeft + counterRight) / 2}"
                y="${centerY}"
                text-anchor="middle"
                dominant-baseline="central"
                alignment-baseline="central"
                font-family="Roboto, sans-serif"
                font-size="${FONT_SIZE * 0.85}px"
                font-weight="700"
                fill="var(--oscd-base3)"
              >${counter}</text>`
            : nothing
        }
        ${stackGroup ? nothing : svg`<title>${tooltip}</title>`}
        ${LINK_SERVICES.map(service => {
          const link = selfLinks.find(item => item.service === service);
          if (!link || !this.isLinkVisible(link)) return nothing;
          return this.renderSelfLinkBadge(fn, link, false, functionGeometry);
        })}
      </g>`;
  }

  private renderFunctionStack(group: FunctionData[], links: FunctionLink[]) {
    const top = this.getStackTop(group);
    const geometry = this.getCollapsedStackGeometry(group);
    const selected = group.some(
      fn =>
        fn.element === this.selectedFunctionElement ||
        fn.element === this.contextMenu?.element
    );
    const hover = this.getHoverTarget();
    const hovered =
      hover?.kind === 'stack' &&
      !!hover.group &&
      getFunctionStackKey(hover.group) === getFunctionStackKey(group);
    const open = this.expandedStackKey === getFunctionStackKey(group);
    let stroke = open ? 'var(--oscd-primary)' : 'currentColor';
    if (selected || hovered) stroke = FUNCTION_DIAGRAM_HIGHLIGHT_COLOR;
    let strokeWidth = open
      ? this.FUNCTION_BOX.STROKE_WIDTH
      : this.FUNCTION_BOX.NORMAL_STROKE_WIDTH;
    if (hovered || selected)
      strokeWidth = FUNCTION_DIAGRAM_HOVER_WIDTH_PX / this.gridSize;

    const stackOpacity = Math.max(
      ...group.map(fn => this.getFunctionOpacity(fn, links))
    );
    return svg`<g class="function-stack" style="opacity:${stackOpacity}">
      ${group.slice(0, Math.min(group.length - 1, 2)).map((_, index, cards) => {
        const offset = (cards.length - index) * 0.12;
        return svg`<rect
          class="function-stack-card"
          x="${geometry.left + offset}"
          y="${geometry.top - offset}"
          width="${geometry.width - 2 * offset}"
          height="${geometry.height}"
          rx="${this.FUNCTION_BOX.BORDER_RADIUS}"
          stroke="${stroke}"
          stroke-width="${strokeWidth}"
        ></rect>`;
      })}
      ${this.renderFunction(top, false, [], geometry, group, links)}
    </g>`;
  }

  private renderStackTooltip() {
    const hover = this.getHoverTarget();
    if (hover?.kind !== 'stack' || !hover.group) return nothing;
    const top = this.getStackTop(hover.group);
    const names = [top, ...hover.group.filter(fn => fn !== top)].map(
      fn => fn.name
    );
    const lines = [...names, 'Click to choose a function'];
    const geometry = this.getCollapsedStackGeometry(hover.group);
    const width =
      Math.max(160, ...lines.map(line => line.length * 7 + 20)) / this.gridSize;
    const height = (lines.length * 18 + 12) / this.gridSize;
    const left = geometry.x - width / 2;
    const topY = geometry.top - height - 8 / this.gridSize;
    return svg`<g class="function-stack-tooltip" role="tooltip">
      <rect x="${left}" y="${topY}" width="${width}" height="${height}" rx="${
      4 / this.gridSize
    }"></rect>
      ${lines.map(
        (line, index) =>
          svg`<text class="${index === names.length ? 'instruction' : nothing}"
            x="${left + 10 / this.gridSize}" y="${
            topY + (17 + index * 18) / this.gridSize
          }">${line}</text>`
      )}
    </g>`;
  }

  private renderExpandedStack(group: FunctionData[], links: FunctionLink[]) {
    const layout = this.getExpandedStackLayout(group);
    const closeX = layout.left + layout.width - 0.48;
    const headerY = layout.top + layout.headerHeight / 2;
    const nameX = layout.left + 0.78;

    return svg`<g class="function-stack-list">
      <defs>
        ${group.map((fn, index) => {
          const selfLinkCount = links.filter(
            link =>
              link.sourceFunction === fn.element &&
              link.sinkFunction === fn.element
          ).length;
          const available = Math.max(
            0,
            layout.left + layout.width - nameX - 0.25 - selfLinkCount * 0.55
          );
          return svg`<clipPath id="function-stack-name-${index}">
            <rect x="${nameX}" y="${layout.top}"
              width="${available}" height="${layout.height}"></rect>
          </clipPath>`;
        })}
      </defs>
      <rect
        class="function-stack-list-background"
        x="${layout.left}"
        y="${layout.top}"
        width="${layout.width}"
        height="${layout.height}"
        rx="0.12"
      ></rect>
      <text
        class="function-stack-list-title"
        x="${layout.left + 0.3}"
        y="${headerY}"
        dominant-baseline="central"
      >${group.length} functions</text>
      <path class="function-stack-divider"
        d="M ${layout.left} ${layout.top + layout.headerHeight}
           H ${layout.left + layout.width}"></path>
      <g
        class="function-stack-close"
        role="button"
        tabindex="0"
        aria-label="Close function list"
        @click=${(e: MouseEvent) => {
          e.stopPropagation();
          this.expandedStackKey = undefined;
        }}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          e.stopPropagation();
          this.expandedStackKey = undefined;
        }}
      >
        <rect
          x="${closeX - 0.35}"
          y="${headerY - 0.35}"
          width="0.7"
          height="0.7"
          rx="0.08"
        ></rect>
        <text
          x="${closeX}"
          y="${headerY}"
          text-anchor="middle"
          dominant-baseline="central"
          font-family="Material Symbols Outlined"
        >close</text>
      </g>
      ${group.map((fn, index) => {
        const geometry = this.getExpandedRowGeometry(group, fn);
        const isSelected =
          this.selectedFunctionElement === fn.element ||
          this.contextMenu?.element === fn.element;
        const hover = this.getHoverTarget();
        const isHovered =
          hover?.kind === 'row' && hover.fn.element === fn.element;
        let borderPixels = isHovered ? 2 : 0;
        if (isSelected) borderPixels = FUNCTION_DIAGRAM_SELECTED_WIDTH_PX;
        const inset = borderPixels / (2 * this.gridSize);

        return svg`<g
          class="function-stack-row ${isSelected ? 'selected' : ''} ${
          isHovered && !isSelected ? 'hovered' : ''
        }"
          role="button"
          tabindex="0"
          aria-label="${fn.name}"
          @click=${(e: MouseEvent) => this.handleStackRowClick(fn, e)}
          @keydown=${(e: KeyboardEvent) => this.handleStackRowKeyDown(fn, e)}
          @mouseenter=${() => this.handleFunctionMouseEnter(fn, 'row')}
          @mouseleave=${() => this.handleFunctionMouseLeave()}
          @focusin=${(e: FocusEvent) =>
            this.handleFunctionFocusIn(fn, 'row', e)}
          @focusout=${(e: FocusEvent) => this.handleFunctionFocusOut(e)}
          @contextmenu=${(e: MouseEvent) =>
            this.handleStackRowContextMenu(fn, e)}
        >
          <rect
            x="${layout.left + inset}"
            y="${geometry.top + inset}"
            width="${layout.width - 2 * inset}"
            height="${layout.rowHeight - 2 * inset}"
          ></rect>
          ${
            index > 0
              ? svg`<path class="function-stack-divider"
                  d="M ${layout.left} ${geometry.top}
                     H ${layout.left + layout.width}"></path>`
              : nothing
          }
          <text
            class="function-stack-row-icon"
            x="${layout.left + 0.25}"
            y="${geometry.y}"
            dominant-baseline="central"
            font-family="Material Symbols Outlined"
          >function</text>
          <text
            class="function-stack-row-name"
            clip-path="url(#function-stack-name-${index})"
            x="${nameX}"
            y="${geometry.y}"
            dominant-baseline="central"
          >${fn.name}</text>
        </g>`;
      })}
    </g>`;
  }

  private renderSelfLinkOverlays(links: FunctionLink[], stackLinks: boolean) {
    return links
      .filter(
        link =>
          link.sourceFunction === link.sinkFunction &&
          link.sourceFunction !== this.placing &&
          this.isLinkVisible(link)
      )
      .map(link => {
        const fn = this.functions.find(
          item => item.element === link.sourceFunction
        );
        if (!fn) return nothing;

        const group = this.getFunctionGroup(fn);
        if (group.length > 1 !== stackLinks) return nothing;
        if (group.length > 1) {
          if (this.expandedStackKey !== getFunctionStackKey(group))
            return nothing;
          return this.renderSelfLinkBadge(
            fn,
            link,
            true,
            this.getExpandedRowGeometry(group, fn),
            true
          );
        }

        return this.renderSelfLinkBadge(
          fn,
          link,
          true,
          this.getFunctionChipGeometry(fn)
        );
      });
  }

  render() {
    const allFunctionLinks = this.getFunctionLinks();
    const functionLinks = allFunctionLinks.filter(link =>
      this.isLinkVisible(link)
    );
    const selectedLink = this.getSelectedLink(functionLinks);
    const placingFn = this.functions.find(fn => fn.element === this.placing);
    const { width, height } = this.getSvgDimensions();
    const orderedGroups = [...this.getFunctionGroups()].sort(
      (a, b) =>
        this.functions.findIndex(fn => fn.element === a[a.length - 1].element) -
        this.functions.findIndex(fn => fn.element === b[b.length - 1].element)
    );
    const renderedFunctions = orderedGroups.map(group => {
      if (group.length > 1)
        return this.renderFunctionStack(group, allFunctionLinks);

      const fn = group[0];
      return this.renderFunction(
        fn,
        false,
        allFunctionLinks.filter(
          link =>
            link.sourceFunction === fn.element &&
            link.sinkFunction === fn.element
        ),
        this.getFunctionChipGeometry(fn),
        undefined,
        allFunctionLinks
      );
    });
    const expandedStacks = orderedGroups
      .filter(
        group =>
          group.length > 1 &&
          this.expandedStackKey === getFunctionStackKey(group)
      )
      .map(group => this.renderExpandedStack(group, allFunctionLinks));

    let coordinates = html``;
    let hideCoordinateTooltip = true;

    if (this.placing && placingFn) {
      hideCoordinateTooltip = false;
      const x = this.mouseX - this.placingOffset[0];
      const y = this.mouseY - this.placingOffset[1];
      coordinates = html`${x},${y}`;
    }

    const coordinateTooltip = html`<div
      ${ref(this.coordinatesRef)}
      class="${classMap({ coordinates: true, hidden: hideCoordinateTooltip })}"
    >
      (${coordinates})
    </div>`;

    const gridPattern = this.placing
      ? svg`
          <defs>
            <pattern id="functions-grid" patternUnits="userSpaceOnUse" width="1" height="1">
              <rect width="1" height="1" fill="none" stroke="#888" stroke-opacity="0.3" stroke-width="0.06" />
            </pattern>
          </defs>
          <rect x="0" y="0" width="${width}" height="${height}" fill="url(#functions-grid)" />
        `
      : nothing;

    const placingTarget = this.placing
      ? svg`<rect x="0" y="0" width="${width}" height="${height}" fill="transparent"
               @click=${this.handleContainerClick} />`
      : nothing;

    const contextMenuTemplate = html`
      <div style="position:relative;pointer-events:auto;">
        <span
          id="functions-context-menu-anchor"
          style="position:fixed;pointer-events:none;"
        ></span>
        <oscd-menu
          ${ref(this.contextMenuRef)}
          anchor="functions-context-menu-anchor"
          positioning="fixed"
          @closed=${() => this.closeContextMenu()}
        >
          <oscd-menu-item
            @click=${() => {
              this.selectedFunctionElement = this.contextMenu?.element;
              this.closeContextMenu();
            }}
            ><span class="function-menu-item"
              ><oscd-icon>function</oscd-icon> Function details</span
            ></oscd-menu-item
          >
          <oscd-menu-item @click=${() => this.handleMoveFunction()}
            ><span class="function-menu-item"
              ><oscd-icon>open_with</oscd-icon> Move function</span
            ></oscd-menu-item
          >
          <oscd-menu-item
            @click=${() => this.handleEditFunction(this.contextMenu?.element)}
            ><span class="function-menu-item"
              ><oscd-icon>edit</oscd-icon> Edit function</span
            ></oscd-menu-item
          >
        </oscd-menu>
      </div>
    `;

    return html`
      <div style="display: flex; height: 100%;">
        <div style="flex: 1; position: relative;">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 ${width} ${height}"
            width="${width * this.gridSize}"
            height="${height * this.gridSize}"
            stroke-width="0.06"
            fill="none"
            style="position: absolute; top: ${this.sldOffsetTop}px; left: ${this
              .sldOffsetLeft}px;"
            @mousemove=${(e: MouseEvent) => this.handleMouseMove(e)}
            class="${classMap({
              placing: !!this.placing,
              disabled: this.disabled,
            })}"
          >
            <style>
              @import url('https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200');
              svg {
                overflow: visible;
                color: var(--oscd-base03);
              }
              .function {
                cursor: pointer;
                pointer-events: ${this.disabled ? 'none' : 'all'};
              }
              .function-stack {
                color: light-dark(var(--oscd-base03), var(--oscd-base3));
              }
              .function-stack-card {
                fill: white;
              }
              .function-stack-tooltip {
                pointer-events: none;
              }
              .function-stack-tooltip rect {
                fill: var(--oscd-base03);
                stroke: none;
              }
              .function-stack-tooltip text {
                fill: var(--oscd-base3);
                font: ${12 / this.gridSize}px Roboto, sans-serif;
              }
              .function-stack-tooltip text.instruction {
                fill: color-mix(
                  in srgb,
                  var(--oscd-base3) 75%,
                  var(--oscd-base03)
                );
                font-size: ${10 / this.gridSize}px;
              }
              .function-stack-list {
                pointer-events: ${this.disabled ? 'none' : 'all'};
              }
              .function-stack-list-background {
                fill: var(--oscd-base3);
                stroke: var(--oscd-primary);
                stroke-width: 0.04;
                filter: drop-shadow(
                  0.08px 0.08px 0.08px
                    color-mix(in srgb, var(--oscd-base03) 33%, transparent)
                );
              }
              .function-stack-list-title {
                font: 500 0.45px Roboto, sans-serif;
                fill: var(--oscd-base01);
              }
              .function-stack-divider {
                fill: none;
                stroke: var(--oscd-primary);
                stroke-width: 0.02;
                pointer-events: none;
              }
              .function-stack-close {
                cursor: pointer;
                fill: var(--oscd-base01);
              }
              .function-stack-close:focus {
                outline: none;
              }
              .function-stack-close rect {
                fill: transparent;
              }
              .function-stack-close:focus-visible rect {
                stroke: ${FUNCTION_DIAGRAM_HIGHLIGHT_COLOR};
                stroke-width: ${FUNCTION_DIAGRAM_HOVER_WIDTH_PX /
                this.gridSize};
              }
              .function-stack-close text {
                font-size: 0.48px;
                pointer-events: none;
              }
              .function-stack-row {
                cursor: pointer;
              }
              .function-stack-row:focus {
                outline: none;
              }
              .function-stack-row rect {
                fill: transparent;
                stroke: none;
              }
              .function-stack-row.selected rect {
                fill: ${STACK_SELECTED_FILL};
                stroke: ${FUNCTION_DIAGRAM_HIGHLIGHT_COLOR};
                stroke-width: ${FUNCTION_DIAGRAM_SELECTED_WIDTH_PX /
                this.gridSize};
              }
              .function-stack-row.hovered rect {
                fill: var(--oscd-base3);
                stroke: ${FUNCTION_DIAGRAM_HIGHLIGHT_COLOR};
                stroke-width: ${2 / this.gridSize};
              }
              .function-stack-row text {
                fill: currentColor;
                pointer-events: none;
                user-select: none;
              }
              .function-stack-row-name {
                font: 500 0.55px Roboto, sans-serif;
              }
              .function-stack-row-icon {
                font-size: 0.45px;
              }
              .diagram-background {
                pointer-events: ${this.expandedStackKey && !this.disabled
                  ? 'all'
                  : 'none'};
              }
              .function.placing {
                cursor: move;
              }
              .function.source-blocked {
                opacity: 0.45;
                cursor: not-allowed;
              }
              .function.preview {
                opacity: 0.7;
              }
              svg:not(:hover) .preview {
                visibility: hidden;
              }
              .function:focus {
                outline: none;
              }
              .function rect {
                user-select: none;
              }
              .function text {
                user-select: none;
                pointer-events: none;
              }
              .function-link {
                pointer-events: none;
              }
              .function-link-visible {
                fill: none;
                stroke-width: 0.08;
                stroke-linecap: round;
                stroke-linejoin: round;
                opacity: 0.9;
              }
              .function-link-hitbox {
                fill: none;
                stroke: transparent;
                stroke-width: 0.35;
                pointer-events: all;
                cursor: pointer;
              }
              .function-link.selected .function-link-visible {
                opacity: 1;
                stroke-width: 0.12;
              }
              .self-link {
                cursor: pointer;
              }
              .self-link-overlay {
                pointer-events: ${this.disabled ? 'none' : 'all'};
              }
              .self-link-overlay.source-blocked {
                opacity: 0.45;
              }
              .self-link text {
                user-select: none;
                pointer-events: none;
              }
              .self-link:focus {
                outline: none;
              }
              .self-link-focus {
                display: none;
                pointer-events: none;
              }
              .self-link:focus-visible .self-link-focus,
              .self-link.keyboard-focused .self-link-focus {
                display: inline;
              }
              .self-link.selected .self-link-indicator {
                stroke-width: 0.1;
              }
            </style>
            <defs>
              ${Object.entries(LINK_SERVICE_COLORS).map(
                ([service, color]) => svg`
                  <marker
                    id="function-link-arrow-${service}"
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="4"
                    markerHeight="4"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="${color}"></path>
                  </marker>
                `
              )}
            </defs>
            <rect
              class="diagram-background"
              width="100%"
              height="100%"
              fill="transparent"
              @click=${this.handleCanvasClick}
              @keydown=${(e: KeyboardEvent) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  this.expandedStackKey = undefined;
                }
              }}
            />
            ${gridPattern} ${placingTarget}
            ${functionLinks.map(link => this.renderFunctionLink(link))}
            ${renderedFunctions}
            ${placingFn
              ? this.renderFunction(
                  placingFn,
                  true,
                  [],
                  undefined,
                  undefined,
                  allFunctionLinks
                )
              : nothing}
            ${this.renderSelfLinkOverlays(allFunctionLinks, false)}
            ${expandedStacks}
            ${this.renderSelfLinkOverlays(allFunctionLinks, true)}
            ${this.renderStackTooltip()}
          </svg>
          ${coordinateTooltip}
        </div>
        ${contextMenuTemplate}
        <function-link-overview
          .selectedLink=${selectedLink}
          .overviewTop=${selectedLink
            ? this.getLinkOverviewTop(selectedLink)
            : undefined}
          .expandedDetails=${this.expandedOverviewDetails}
          @close=${() => this.closeLinkOverview()}
          @toggle-details=${() => this.toggleOverviewLinkDetails()}
          @save=${(e: CustomEvent<FunctionLinkOverviewSaveDetail>) =>
            this.saveLinkOverviewChanges(functionLinks, e.detail)}
        ></function-link-overview>
        ${this.selectedFunctionElement
          ? html`<div class="sidebar">
              <function-content-panel
                .functionElement=${this.selectedFunctionElement}
                .editCount=${this.editCount}
                .selectingLinkSource=${this.selectingLinkSource}
                @start-create-function-link=${(
                  e: CustomEvent<LNodeSelectionContext>
                ) => this.onCreateFunctionLink?.(e.detail)}
                @cancel-create-function-link=${() =>
                  this.onCancelCreateFunctionLink?.()}
                @close=${() => {
                  this.selectedFunctionElement = undefined;
                }}
                @edit-function=${(
                  e: CustomEvent<{ functionElement: Element }>
                ) => this.handleEditFunction(e.detail.functionElement)}
              ></function-content-panel>
            </div>`
          : nothing}
      </div>
    `;
  }

  static styles = css`
    :host {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      pointer-events: none;
      z-index: 2;
    }

    svg {
      pointer-events: none;
    }

    svg.placing {
      pointer-events: auto;
    }

    svg.disabled {
      opacity: 0.5;
    }

    .coordinates {
      position: fixed;
      pointer-events: none;
      font-size: 16px;
      font-family: var(--oscd-text-font, 'Roboto'), sans-serif;
      padding: 8px;
      border-radius: 16px;
      background: var(--oscd-base3);
      color: var(--oscd-base00);
      z-index: 1000;
    }

    .coordinates.hidden {
      display: none;
    }

    .sidebar {
      pointer-events: auto;
      height: 100%;
      position: relative;
      z-index: 1;
    }

    oscd-menu {
      --md-menu-container-color: var(--oscd-base3);
    }

    oscd-menu-item {
      --md-menu-item-label-text-color: var(--oscd-base01);
    }

    .function-menu-item {
      display: flex;
      align-items: center;
      gap: 8px;
    }
  `;
}
