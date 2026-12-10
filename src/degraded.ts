import * as fs from 'fs'
import { ErrorCode, DegradedAnnotationType, DegradedFileName, Errors, MessageBodySizeLimit } from './constants'

interface TestAnnotation {
  type: string
  description?: string
}

interface PlaywrightTestModule {
  test: {
    info (): {
      annotations: TestAnnotation[]
    }
  }
}

interface DegradedFile {
  messages: string[]
}

function loadPlaywrightTest (): PlaywrightTestModule {
  // Some sandboxed runtimes do not allow the 'module' builtin. It is loaded only inside a Playwright Test worker.
  const { createRequire } = require('module') as typeof import('module')
  // Playwright refuses to load a second copy of itself. Resolving from the worker's entry file loads the copy that runs this worker.
  const requireFromWorker = require.main ? createRequire(require.main.filename) : require

  try {
    return requireFromWorker('playwright/test')
  } catch {
    return requireFromWorker('@playwright/test')
  }
}

function addDegradedAnnotation (message?: string) {
  if (process.env.TEST_WORKER_INDEX === undefined) {
    return
  }

  try {
    const { test } = loadPlaywrightTest()
    test.info().annotations.push(message ? { type: DegradedAnnotationType, description: message } : { type: DegradedAnnotationType })
  } catch {
    // Playwright cannot be loaded, or no test is running. degraded.json is still written.
  }
}

function readDegradedFile (): DegradedFile {
  try {
    if (fs.existsSync(DegradedFileName)) {
      return JSON.parse(fs.readFileSync(DegradedFileName, 'utf-8'))
    }
  } catch {
    // An unreadable file, such as one left half-written by an older version, is replaced by the next write.
  }

  return { messages: [] }
}

/**
 * Marks the check as degraded.
 *
 * The message is added to `degraded.json` in the current directory. Checkly reads this file after the check runs to report the check as degraded.
 *
 * Inside a Playwright test, the call also adds a `checkly-degraded` annotation to the running test. The annotation carries the message as its description. It shows in the Playwright report.
 *
 * @param message - The reason the check is degraded. It must be shorter than 100 bytes in UTF-8.
 * @throws {Error} When the message is 100 bytes or longer in UTF-8.
 * @example
 * ```ts
 * import { expect, test } from '@playwright/test'
 * import { markCheckAsDegraded } from '@checkly/playwright-helpers'
 *
 * test('product list', async ({ request }) => {
 *   const response = await request.get('https://api.example.com/products')
 *   expect(response.ok()).toBeTruthy()
 *
 *   const products = await response.json()
 *   if (products.length > 100) {
 *     markCheckAsDegraded('The product list has more than 100 items.')
 *   }
 * })
 * ```
 */
export function markCheckAsDegraded (message?: string) {
  const internalMessage = message && String(message)

  if (internalMessage && Buffer.byteLength(internalMessage, 'utf-8') >= MessageBodySizeLimit) {
    throw new Error(Errors[ErrorCode.MESSAGE_TOO_BIG])
  }

  addDegradedAnnotation(internalMessage)

  const content = readDegradedFile()
  // Parallel workers read degraded.json. The rename replaces it in one step.
  // Sandboxed runtimes map relative paths into the check directory. Both paths stay relative.
  const tempFileName = `${DegradedFileName}.${process.pid}.tmp`

  try {
    internalMessage && content.messages.push(internalMessage)
    fs.writeFileSync(tempFileName, JSON.stringify(content))
    fs.renameSync(tempFileName, DegradedFileName)
  } catch (e) {
    console.error(Errors[ErrorCode.FAILED_TO_WRITE], e)
    // Sandboxed runtimes map unlinkSync into the check directory. They do not map rmSync.
    try {
      fs.unlinkSync(tempFileName)
    } catch {
      // The temporary file was never created.
    }
  }
}
