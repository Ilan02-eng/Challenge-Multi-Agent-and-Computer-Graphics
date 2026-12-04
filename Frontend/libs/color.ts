/*
 * Types and functions to represent colors.
 */

export type Color = [number, number, number, number];

export function randomColor(): Color {
    return [ Math.random(), Math.random(), Math.random(), 1 ];
}
