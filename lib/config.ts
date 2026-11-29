// App settings read from the environment (.env.local). Server-side only.

/**
 * The LINE Official Account customers message to activate the real (paid) plan or renew
 * after the free trial. LINE_OA_URL in .env.local overrides it.
 */
export const LINE_OA_URL = process.env.LINE_OA_URL?.trim() || "https://lin.ee/WyTpcis";

/**
 * Where the "pay for a plan" button goes, shown instead of the free trial when a tax ID has
 * already had one. PAYMENT_URL in .env.local sets it; until then it is the LINE OA.
 */
export const PAYMENT_URL = process.env.PAYMENT_URL?.trim() || LINE_OA_URL;
