import { ErrorCode, Errors } from '../constants'

type Annotation = { type: string, description?: string }

type PlaywrightTestMock = { test: { info: () => { annotations: Annotation[] } } }

const mockFs = {
  existsSync: jest.fn(),
  readFileSync: jest.fn(),
  writeFileSync: jest.fn(),
  renameSync: jest.fn(),
  unlinkSync: jest.fn(),
}

jest.mock('fs', () => mockFs)

const mockLoadModuleBuiltin = jest.fn()
const mockCreateRequire = jest.fn()

jest.mock('module', () => {
  mockLoadModuleBuiltin()
  return { createRequire: mockCreateRequire }
})

const tempFileName = `degraded.json.${process.pid}.tmp`

function loadMarkCheckAsDegraded (): typeof import('../degraded').markCheckAsDegraded {
  return require('../degraded').markCheckAsDegraded
}

function playwrightTestWith (annotations: Annotation[]): PlaywrightTestMock {
  return { test: { info: () => ({ annotations }) } }
}

describe('degraded', () => {
  const originalEnv = process.env

  beforeEach(() => {
    jest.resetModules()
    jest.resetAllMocks()
    process.env = { ...originalEnv }
    delete process.env.TEST_WORKER_INDEX
  })

  afterEach(() => {
    process.env = originalEnv
  })

  it('should generate degraded.json with message', () => {
    const customMessage = 'custom message'
    const markCheckAsDegraded = loadMarkCheckAsDegraded()

    mockFs.existsSync.mockReturnValueOnce(false)

    markCheckAsDegraded(customMessage)

    expect(mockFs.writeFileSync).toHaveBeenCalledWith(tempFileName, JSON.stringify({
      messages: [customMessage]
    }))
    expect(mockFs.renameSync).toHaveBeenCalledWith(tempFileName, 'degraded.json')
    expect(mockFs.writeFileSync.mock.invocationCallOrder[0]).toBeLessThan(mockFs.renameSync.mock.invocationCallOrder[0])
  })

  it('should cumulate messages when called multiple times', () => {
    const customMessage = 'custom message'
    const extraCustomMessage = 'extra custom message'
    const markCheckAsDegraded = loadMarkCheckAsDegraded()

    mockFs.existsSync
      .mockReturnValueOnce(false)
      .mockReturnValue(true)
    mockFs.readFileSync.mockImplementation(() => JSON.stringify({ messages: [customMessage] }))

    markCheckAsDegraded(customMessage)
    markCheckAsDegraded(extraCustomMessage)

    expect(mockFs.writeFileSync).toHaveBeenCalledTimes(2)
    expect(mockFs.writeFileSync).toHaveBeenLastCalledWith(tempFileName, JSON.stringify({
      messages: [customMessage, extraCustomMessage],
    }))
    expect(mockFs.renameSync).toHaveBeenCalledTimes(2)
  })

  it('should generate degraded without a message', () => {
    const markCheckAsDegraded = loadMarkCheckAsDegraded()

    mockFs.existsSync.mockReturnValueOnce(false)

    markCheckAsDegraded()

    expect(mockFs.writeFileSync).toHaveBeenCalledWith(tempFileName, JSON.stringify({
      messages: []
    }))
    expect(mockFs.renameSync).toHaveBeenCalledWith(tempFileName, 'degraded.json')
  })

  it('should replace a corrupt degraded.json with the new message', () => {
    const markCheckAsDegraded = loadMarkCheckAsDegraded()

    mockFs.existsSync.mockReturnValue(true)
    mockFs.readFileSync.mockReturnValue('{"messages":["first"]}"second"]}')

    expect(() => markCheckAsDegraded('custom message')).not.toThrow()
    expect(mockFs.writeFileSync).toHaveBeenCalledWith(tempFileName, JSON.stringify({
      messages: ['custom message']
    }))
    expect(mockFs.renameSync).toHaveBeenCalledWith(tempFileName, 'degraded.json')
  })

  it('should log, not throw and remove the temporary file when the rename fails', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const markCheckAsDegraded = loadMarkCheckAsDegraded()

    mockFs.existsSync.mockReturnValueOnce(false)
    mockFs.renameSync.mockImplementation(() => { throw new Error('EACCES') })

    expect(() => markCheckAsDegraded('custom message')).not.toThrow()
    expect(consoleError).toHaveBeenCalledWith(Errors[ErrorCode.FAILED_TO_WRITE], expect.any(Error))
    expect(mockFs.unlinkSync).toHaveBeenCalledWith(tempFileName)

    consoleError.mockRestore()
  })

  it('should not throw when the write fails before the temporary file exists', () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    const markCheckAsDegraded = loadMarkCheckAsDegraded()

    mockFs.existsSync.mockReturnValueOnce(false)
    mockFs.writeFileSync.mockImplementation(() => { throw new Error('ENOSPC') })
    mockFs.unlinkSync.mockImplementation(() => { throw new Error('ENOENT') })

    expect(() => markCheckAsDegraded('custom message')).not.toThrow()

    consoleError.mockRestore()
  })

  it('should throw if message is too big', () => {
    const longCustomMessage = 'Lorem Ipsum is simply dummy text of the printing and typesetting industry. Lorem Ipsum has been the industrys standard dummy text ever since the 1500s, when an unknown printer took a galley of type and scrambled it to make a type specimen book. It has survived not only five centuries, but also the leap into electronic typesetting, remaining essentially unchanged. It was popularised in the 1960s with the release of Letraset sheets containing Lorem Ipsum passages, and more recently with desktop publishing software like Aldus PageMaker including versions of Lorem Ipsum.'
    const markCheckAsDegraded = loadMarkCheckAsDegraded()

    expect(() => markCheckAsDegraded(longCustomMessage)).toThrow(Errors[ErrorCode.MESSAGE_TOO_BIG])
    expect(mockFs.writeFileSync).not.toHaveBeenCalled()
  })

  it('should measure the message limit in UTF-8 bytes', () => {
    const markCheckAsDegraded = loadMarkCheckAsDegraded()

    expect(() => markCheckAsDegraded('a'.repeat(99))).not.toThrow()
    expect(() => markCheckAsDegraded('é'.repeat(50))).toThrow(Errors[ErrorCode.MESSAGE_TOO_BIG])
  })

  it('should not load Playwright outside a Playwright Test worker', () => {
    const markCheckAsDegraded = loadMarkCheckAsDegraded()

    expect(() => markCheckAsDegraded('custom message')).not.toThrow()
    expect(mockLoadModuleBuiltin).not.toHaveBeenCalled()
    expect(mockCreateRequire).not.toHaveBeenCalled()
    expect(mockFs.renameSync).toHaveBeenCalledWith(tempFileName, 'degraded.json')
  })

  describe('inside a Playwright Test worker', () => {
    let annotations: Annotation[]
    let workerModules: Record<string, PlaywrightTestMock>

    beforeEach(() => {
      process.env.TEST_WORKER_INDEX = '0'
      annotations = []
      workerModules = { 'playwright/test': playwrightTestWith(annotations) }
      mockCreateRequire.mockImplementation(() => (id: string) => {
        if (!(id in workerModules)) {
          throw new Error(`Cannot find module '${id}'`)
        }
        return workerModules[id]
      })
    })

    it('should add a checkly-degraded annotation with the message', () => {
      const markCheckAsDegraded = loadMarkCheckAsDegraded()

      markCheckAsDegraded('custom message')

      expect(annotations).toStrictEqual([{ type: 'checkly-degraded', description: 'custom message' }])
      expect(mockFs.renameSync).toHaveBeenCalledWith(tempFileName, 'degraded.json')
    })

    it('should add a checkly-degraded annotation without a description when there is no message', () => {
      const markCheckAsDegraded = loadMarkCheckAsDegraded()

      markCheckAsDegraded()

      expect(annotations).toStrictEqual([{ type: 'checkly-degraded' }])
    })

    it('should resolve Playwright from the entry file of the running worker', () => {
      const markCheckAsDegraded = loadMarkCheckAsDegraded()

      markCheckAsDegraded('custom message')

      // Jest sets require.main of the modules it loads to this spec file.
      expect(mockCreateRequire).toHaveBeenCalledWith(__filename)
    })

    it('should use playwright/test when it resolves', () => {
      const legacyAnnotations: Annotation[] = []
      workerModules['@playwright/test'] = playwrightTestWith(legacyAnnotations)
      const markCheckAsDegraded = loadMarkCheckAsDegraded()

      markCheckAsDegraded('custom message')

      expect(annotations).toStrictEqual([{ type: 'checkly-degraded', description: 'custom message' }])
      expect(legacyAnnotations).toStrictEqual([])
    })

    it('should use @playwright/test when playwright/test does not resolve', () => {
      workerModules = { '@playwright/test': playwrightTestWith(annotations) }
      const markCheckAsDegraded = loadMarkCheckAsDegraded()

      markCheckAsDegraded('custom message')

      expect(annotations).toStrictEqual([{ type: 'checkly-degraded', description: 'custom message' }])
    })

    it('should not add an annotation when the message is too big', () => {
      const markCheckAsDegraded = loadMarkCheckAsDegraded()

      expect(() => markCheckAsDegraded('a'.repeat(100))).toThrow(Errors[ErrorCode.MESSAGE_TOO_BIG])
      expect(annotations).toStrictEqual([])
    })

    it('should add the annotation and remove the temporary file when the rename fails', () => {
      const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
      const markCheckAsDegraded = loadMarkCheckAsDegraded()

      mockFs.renameSync.mockImplementation(() => { throw new Error('EACCES') })

      expect(() => markCheckAsDegraded('custom message')).not.toThrow()
      expect(annotations).toStrictEqual([{ type: 'checkly-degraded', description: 'custom message' }])
      expect(mockFs.unlinkSync).toHaveBeenCalledWith(tempFileName)

      consoleError.mockRestore()
    })

    it('should still write degraded.json when test.info() throws', () => {
      workerModules = { 'playwright/test': { test: { info: () => { throw new Error('test.info() can only be called while test is running') } } } }
      const markCheckAsDegraded = loadMarkCheckAsDegraded()

      expect(() => markCheckAsDegraded('custom message')).not.toThrow()
      expect(mockFs.writeFileSync).toHaveBeenCalledWith(tempFileName, JSON.stringify({
        messages: ['custom message']
      }))
      expect(mockFs.renameSync).toHaveBeenCalledWith(tempFileName, 'degraded.json')
    })

    it('should still write degraded.json when Playwright cannot be loaded', () => {
      workerModules = {}
      const markCheckAsDegraded = loadMarkCheckAsDegraded()

      expect(() => markCheckAsDegraded('custom message')).not.toThrow()
      expect(mockFs.renameSync).toHaveBeenCalledWith(tempFileName, 'degraded.json')
    })
  })
})
