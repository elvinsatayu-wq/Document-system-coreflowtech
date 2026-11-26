// App settings read from the environment (.env.local). Server-side only.

/**
 * The Facebook page customers contact to activate or renew after the free trial.
 * Defaults to the CoreFlow Tech page; FACEBOOK_PAGE_URL in .env.local overrides it.
 */
export const FACEBOOK_PAGE_URL = process.env.FACEBOOK_PAGE_URL?.trim() || "https://www.facebook.com/coreflowtech";

/**
 * Where the "pay for a plan" button goes, shown instead of the free trial when a tax ID has
 * already had one. PAYMENT_URL in .env.local sets it; until then it is the Facebook page.
 */
export const PAYMENT_URL = process.env.PAYMENT_URL?.trim() || FACEBOOK_PAGE_URL;
