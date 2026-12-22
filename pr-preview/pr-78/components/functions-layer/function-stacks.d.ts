export type PositionedFunction = {
    x: number;
    y: number;
};
export declare function groupFunctionsByPosition<T extends PositionedFunction>(functions: T[]): T[][];
