// Workflow test skeleton. Execute with Playwright once the test runner is configured.
// It intentionally uses a fresh context so real business data is never touched.
const { test, expect } = require('@playwright/test');

test.describe('MycoFlow isolated business workflow', () => {
  test('onboarding starts with an empty business', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(process.env.MYCOFLOW_URL || 'http://127.0.0.1:8765/onboarding.html');
    await expect(page).toHaveTitle(/MycoFlow|Nutrikapz/i);
    await context.close();
  });
});
