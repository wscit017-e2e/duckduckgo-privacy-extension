import { test, expect } from './helpers/playwrightHarness';
import backgroundWait from './helpers/backgroundWait';
import { routeFromLocalhost } from './helpers/testPages';
import { overridePrivacyConfig } from './helpers/testConfig';

const testSite = 'https://privacy-test-pages.site/privacy-protections/query-parameters/';

test('percent-encoded tracking parameter names bypass URL parameter stripping', async ({
    context,
    backgroundPage,
    page,
    backgroundNetworkContext,
}) => {
    // Make the test independent of the account's remote rollout/configuration.
    await overridePrivacyConfig(backgroundNetworkContext, 'url-parameters.json');
    await backgroundWait.forExtensionLoaded(context);
    await backgroundWait.forAllConfiguration(backgroundPage);
    await routeFromLocalhost(page);

    // Control: an unencoded name is removed by the extension.
    const plainUrl = new URL(testSite);
    plainUrl.search = '?fbclid=DDG_PLAIN_CANARY';
    await page.goto(plainUrl.href, { waitUntil: 'domcontentloaded' });

    const plainFinalUrl = new URL(page.url());
    expect(plainFinalUrl.searchParams.has('fbclid')).toBe(false);

    // Percent-encoded names are retained by the extension's raw string
    // comparison. The destination's URLSearchParams parser decodes them back
    // to the configured tracking parameter names.
    const encodedCases = [
        {
            description: 'first character encoded',
            query: '?%66bclid=DDG_ENCODED_FIRST_CANARY',
            parameter: 'fbclid',
            expectedValue: 'DDG_ENCODED_FIRST_CANARY',
            rawName: '%66bclid',
        },
        {
            description: 'entire name encoded',
            query: '?%66%62%63%6c%69%64=DDG_ENCODED_FULL_CANARY',
            parameter: 'fbclid',
            expectedValue: 'DDG_ENCODED_FULL_CANARY',
            rawName: '%66%62%63%6c%69%64',
        },
        {
            description: 'underscore encoded',
            query: '?utm%5Fsource=DDG_ENCODED_UTM_CANARY',
            parameter: 'utm_source',
            expectedValue: 'DDG_ENCODED_UTM_CANARY',
            rawName: 'utm%5Fsource',
        },
    ];

    for (const testCase of encodedCases) {
        const encodedUrl = new URL(testSite);
        encodedUrl.search = testCase.query;
        await page.goto(encodedUrl.href, { waitUntil: 'domcontentloaded' });

        const finalUrl = new URL(page.url());
        expect(finalUrl.search, testCase.description).toContain(testCase.rawName);
        expect(
            await page.evaluate(
                ({ parameter }) => new URL(window.location.href).searchParams.get(parameter),
                { parameter: testCase.parameter },
            ),
            testCase.description + ' (decoded destination parameter)',
        ).toBe(testCase.expectedValue);
    }
});
