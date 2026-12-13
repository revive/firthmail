/**
 * 标签可选的调色板。
 *
 * 不用自由取色：给一组区分度够、在白底和深色字下都能看清的颜色，
 * 用户点一下就换。顺序按色相排，前几个是最常用的红/橙/蓝/绿。
 */
export const LABEL_COLORS: string[] = [
  '#d13438',
  '#a4262c',
  '#e81123',
  '#c239b3',
  '#881798',
  '#b146c2',
  '#5c2d91',
  '#7b3fbf',
  '#6b69d6',
  '#3b3b98',
  '#0078d4',
  '#005a9e',
  '#2b88d8',
  '#00b7c3',
  '#038387',
  '#00b294',
  '#107c10',
  '#498205',
  '#6a9955',
  '#7a7574',
  '#c19c00',
  '#986f0b',
  '#ca5010',
  '#d83b01',
  '#ff8c00',
  '#e3008c',
  '#69797e',
  '#4a5459',
  '#8e562e',
  '#b4009e',
];

/** 校验一个颜色值，非法时返回默认灰蓝。 */
export function normalizeLabelColor(color: string | null | undefined): string {
  const value = (color ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : '#6b7280';
}
