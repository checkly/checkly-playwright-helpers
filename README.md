# Checkly Playwright Helpers

`@checkly/playwright-helpers` is included in runtime 2023.09 and later, this library is only meant to be used within [Checkly](https://checklyhq.com) Multistep and Browser checks.

## Installation

`npm i @checkly/playwright-helpers`

## Methods

### markCheckAsDegraded

Marks a check as degraded if:

- The check is failing with soft assertions, or
- The check has no failures

```
import { markCheckAsDegraded } from '@checkly/playwright-helpers'

test("Checkly Multistep", async ({ request }) => {
  await test.step('Google', async () => {
    const response = await request.get('https://google.com')
    const data = await response.json()

    if (data.foo.length > 100) {
      markCheckAsDegraded('Foo is too long.')
    }
  })
})
```

From version 1.1.0, inside a Playwright test, `markCheckAsDegraded` also adds a `checkly-degraded` annotation to the running test. The annotation carries the reason as its description. It shows in the Playwright report.

#### Arguments

- `reason` String (optional). It is stored as the reason the check is degraded. Inside a Playwright test, it is also added to the `checkly-degraded` annotation as its description.

### getAPIResponseTime

Gets the request response time.

```
import { getAPIResponseTime } from '@checkly/playwright-helpers'

test("Checkly Multistep", async ({ request }) => {
  await test.step('Google', async () => {
    const response = await request.get('https://google.com')

    console.log(getAPIResponseTime(response))
  })
})
```

#### Arguments

- `response` [APIResponse](https://playwright.dev/docs/api/class-apiresponse) (required). A response from a Playwright API request.

#### Types

The package exports the `APIResponse` and `Timings` types that `getAPIResponseTime` uses.

```
import type { APIResponse, Timings } from '@checkly/playwright-helpers'
```

## Support

Feel free to reach out to our customer support if you have any questions [support@checklyhq.com](mailto:support@checklyhq.com).
