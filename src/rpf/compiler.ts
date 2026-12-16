export type Compiler = typeof import('./compile-tsx').compileTsx
export class CompilerRequired extends Error {
  constructor() {
    super('TSXの変換が必要です')
  }
}

// Load the compiler only in a validation worker that encounters TSX.
// Both passes are read-only, including backup validation.
export async function withCompiler<T>(read: (compile?: Compiler) => T) {
  try {
    return read()
  } catch (error) {
    if (!(error instanceof CompilerRequired)) throw error
    const { compileTsx } = await import('./compile-tsx')
    return read(compileTsx)
  }
}
