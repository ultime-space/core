declare module 'apca-w3' {
  /**
   * APCA 0.1.9（W3 版本，内建 loBoWoffset 0.027）。
   * 返回带符号 Lc：浅底深字为正、深底浅字为负；目标按量级比较。
   */
  export function calcAPCA(textColor: string | number[], backgroundColor: string | number[]): number
  export const APCAcontrast: typeof calcAPCA
}
