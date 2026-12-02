/**
 * Canon AE-1 inspired palette: black leatherette body, brushed chrome top plate
 * and a small LCD-style display with green/orange readouts.
 */
export const colors = {
  // Body
  body: '#0A0A0B',
  bodyRaised: '#151517',
  leatherette: '#1C1C1F',
  divider: '#2A2A2E',

  // Chrome (silver) top plate and knobs
  chrome: '#C7CACF',
  chromeLight: '#ECEEF1',
  chromeMid: '#A9ADB3',
  chromeDark: '#7D8187',
  chromeEdge: '#55585D',

  // LCD display
  lcdBackground: '#0B100C',
  lcdBorder: '#2B2F2C',
  lcdGreen: '#5CFF7A',
  lcdOrange: '#FF9A2E',
  lcdDim: '#3F4A41',

  // Accents
  shutterRed: '#D3242F',
  levelOk: '#3DFF6E',
  levelOff: '#F2F2F2',
  gridLine: 'rgba(255, 255, 255, 0.28)',

  // Text
  textPrimary: '#F2F2F2',
  textSecondary: '#9A9DA3',
  textOnChrome: '#141416',

  // Misc
  black: '#000000',
  overlay: 'rgba(0, 0, 0, 0.55)',
  transparent: 'transparent',
} as const;

export type ColorName = keyof typeof colors;
