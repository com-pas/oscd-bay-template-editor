/** Highlight style shape used for element highlights on the SLD */
export type HighlightStyle = {
  stroke: string;
  strokeWidth: number;
  fill: string;
  fillOpacity?: number;
  opacity?: number;
};

/** PSR element tags that are valid parents for a Function element */
export const PSR_TAGS = [
  'ConductingEquipment',
  'PowerTransformer',
  'Bay',
  'VoltageLevel',
  'Substation',
] as const;

/** Highlight style applied to all selectable PSRs when adding a Function */
export const PSR_HIGHLIGHT_STYLE = {
  stroke: '#7821c9',
  strokeWidth: 0.12,
  fill: 'none',
} as const;

/** Highlight style applied to the PSR selected as parent of the new Function */
export const SELECTED_PSR_HIGHLIGHT_STYLE = {
  stroke: '#7821c9',
  strokeWidth: 0.1,
  fill: '#d3b9ec',
  opacity: 0.5,
} as const;

export const FUNCTION_DIAGRAM_HOVER_WIDTH_PX = 1.5;
export const FUNCTION_DIAGRAM_SELECTED_WIDTH_PX = 2;
export const FUNCTION_DIAGRAM_HIGHLIGHT_COLOR = 'var(--oscd-violet)';

/** Highlight style applied to the Function when selecting a source for Link */
export const SOURCE_CANDIDATE_HIGHLIGHT_STYLE = {
  stroke: '#1a7f37',
  fill: '#d9f2e3',
} as const;

/** Style applied to the Function when it is empty */
export const EMPTY_FUNCTION_STYLE = {
  stroke: '#c62828',
  fill: '#FFC2C2',
} as const;

/** Colours associated with each LinkService type */
export const LINK_SERVICE_COLORS = {
  GOOSE: '#2e7d32',
  SMV: '#c62828',
  Internal: '#1565c0',
};

/** Confirmation shown before removing an LNode that takes part in a function link */
export const REMOVE_LINKED_LNODE_CONFIRMATION = {
  headline: 'Delete LNode?',
  description:
    'This LNode is used as a source and/or sink in an existing function link. Deleting it will remove the associated link(s). Are you sure you want to continue?',
  icon: 'warning',
  variant: 'danger',
  confirmLabel: 'Delete',
  cancelLabel: 'Cancel',
} as const;
