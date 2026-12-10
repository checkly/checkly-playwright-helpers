export const MessageBodySizeLimit = 100

export const DegradedFileName = 'degraded.json'

export const DegradedAnnotationType = 'checkly-degraded'

export const ErrorCode = {
  MESSAGE_TOO_BIG: 'MESSAGE_TOO_BIG',
  FAILED_TO_WRITE: 'FAILED_TO_WRITE',
}

export const Errors = {
  [ErrorCode.MESSAGE_TOO_BIG]: `Message is too big. It must be shorter than ${MessageBodySizeLimit} bytes in UTF-8.`,
  [ErrorCode.FAILED_TO_WRITE]: 'Failed to write degraded state in memory.',
}
