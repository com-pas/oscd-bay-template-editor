import type { FunctionBoxGeometry } from './function-links.js';
export type ExpandedStackLayout = {
    left: number;
    top: number;
    width: number;
    height: number;
    headerHeight: number;
    rowHeight: number;
};
export type PositionedFunction = {
    x: number;
    y: number;
};
export declare function groupFunctionsByPosition<T extends PositionedFunction>(functions: T[]): T[][];
export declare function getExpandedStackLayout(stack: FunctionBoxGeometry, functionCount: number, bounds: {
    height: number;
    visibleLeft: number;
    visibleRight: number;
}): ExpandedStackLayout;
export declare function getExpandedRowGeometry(layout: ExpandedStackLayout, index: number): FunctionBoxGeometry;
