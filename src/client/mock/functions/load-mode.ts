export function isLocalMode(): boolean {
  return process.env.EVAL_MOCK !== 'empty';
}
