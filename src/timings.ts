import { APIResponse, Timings } from './types'

/**
 * Returns the total response time of a Playwright API request.
 *
 * The timing data comes from Checkly.
 *
 * @param response - A response from a Playwright API request.
 * @returns The `total` value of the response timings, or `null` when the response has no timing data.
 * @example
 * ```ts
 * import { test } from '@playwright/test'
 * import { getAPIResponseTime } from '@checkly/playwright-helpers'
 *
 * test('product list', async ({ request }) => {
 *   const response = await request.get('https://api.example.com/products')
 *   console.log(getAPIResponseTime(response))
 * })
 * ```
 */
export function getAPIResponseTime (response: APIResponse): number | null {
  const timings: Timings = response?.timings?.() ?? {}
  return timings?.total ?? null
}
