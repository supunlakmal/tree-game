/**
 * Round away the digits in which JavaScript engines may disagree. The grid is
 * binary and shifted so that ordinary decimal values never sit on an edge,
 * where the smallest difference would still change the result.
 */
export const settled = (value: number, scale = 2 ** 23) =>
  Math.floor(value * scale + 0.6180339887) / scale;
