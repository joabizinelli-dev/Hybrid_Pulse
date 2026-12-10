# Security Summary

**Reviewed Files**: 24
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Cross-Origin & Rate-Limit Protection on API Routes | `server.ts`, `api/coach.ts`, `api/nutrition-plan.ts`, `api/adjust-workout.ts`, `api/checkout.ts`, `api/stripe/verify.ts`, `api/stripe/portal.ts` | 144–615 (`server.ts`), 52–100 (`api/*.ts`) | API routes accepted arbitrary `Origin` headers, had no per-IP request throttling, and relied on unbounded JSON body reads in serverless handlers. | Medium | Fixed | Added `assertSafeApiOrigin`, sliding-window `checkRateLimit` (HTTP 429 + `Retry-After`), `100kb`/`64kb` JSON payload caps, and `verifyOptionalFirebaseBearerToken` on AI endpoints. |
| Missing HTTP Security Headers | `server.ts`, `lib/security.ts`, `api/health.ts`, `api/stripe/*.ts` | 20–32 (`lib/security.ts`), 88–99 (`server.ts`) | Express leaked `X-Powered-By` and responses lacked baseline browser hardening headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cache-Control: no-store` on `/api/*`). | Low | Fixed | Disabled `x-powered-by` and applied `applySecurityHeaders` / `applyApiSecurityHeaders` across Express and Vercel handlers while preserving iframe preview compatibility. |
| Prototype Pollution & Corrupted Local Storage Reads | `src/hooks/usePersistentState.ts`, `lib/security.ts` | 5–30 (`usePersistentState.ts`), 117–165 (`lib/security.ts`) | `JSON.parse` on browser `localStorage` and raw serverless HTTP bodies did not strip `__proto__`, `constructor`, or `prototype` keys. | Medium | Fixed | Introduced `safeStorageParse` on client persistence and `safeJsonParse` inside `readBoundedJsonBody` on server/serverless routes. |
| Unvalidated External Stripe Redirect URL | `src/components/PlansModal.tsx` | 24–33, 173, 211 | Checkout and Billing Portal URLs returned from the API were passed directly to `window.location.assign` without validating protocol or hostname. | Medium | Fixed | Added `assertSafeStripeRedirectUrl` requiring `https:` and a hostname ending in `.stripe.com` before navigating. |
| Prompt Context & Field Validation Bounds | `server.ts`, `api/coach.ts`, `api/nutrition-plan.ts`, `api/adjust-workout.ts` | 268–560 (`server.ts`), 65–170 (`api/*.ts`) | Control characters, oversized strings, and out-of-range numbers in AI prompts could inflate token usage or bypass client form constraints. | Low | Fixed | Added `sanitizePlainText` and `clampNumber` across message arrays, nutrition targets, student profiles, and workout adjustment items. |
| Community `get` Visibility & Strict Schema Regexes | `firestore.rules`, `firebase-blueprint.json`, `src/hooks/useCloudSync.ts`, `src/components/CommunityView.tsx` | 47–135, 449–550 (`firestore.rules`) | `allow get` on public community collections did not verify `visibility == 'community'`, and handles, emails, Stripe IDs, and workout plan item structures lacked strict format/field checks. | Medium | Fixed | Enforced `existing().visibility == 'community'` on `get`, added `isValidHandle`, email and Stripe ID regexes, full `isValidPlanItem` field validation, ESLint rule validation, and live rules deployment. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Billing Secrets | `lib/gemini.ts`, `lib/stripe.ts` | `GEMINI_API_KEY`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET` are read exclusively on the server via `process.env` and never bundled into client code. |
| Stripe Webhook Signature Verification | `server.ts`, `api/stripe/webhook.ts` | Reads raw request bytes (capped at 128 KB) and verifies `stripe-signature` via `stripe.webhooks.constructEvent`. |
| Stripe Checkout & Portal Authorization | `lib/stripe.ts`, `server.ts`, `api/checkout.ts`, `api/stripe/verify.ts`, `api/stripe/portal.ts` | Requires a verified Firebase Bearer ID token (`email_verified == true`), checks session ownership (`metadata.uid === uid`), and validates customer ownership before creating a portal session. |
| Private Trainer & Student Data Isolation | `firestore.rules` | All `/users/{userId}` documents and subcollections (`students`, `workoutPlans`, `loads`, `runs`, `exercises`, `challenges`, `coachMessages`, `following`) require `request.auth.uid == userId`, `email_verified == true`, `ownerId == userId`, and server timestamps (`request.time`). |
| Strict Safe Client Rendering | `src/components/*.tsx` | React JSX rendering is used throughout without `dangerouslySetInnerHTML`, `eval`, or `window.open`/`window.alert`. |

---

## PoC Verification

### 1. Cross-Origin API Abuse & Rate-Limit Exhaustion
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Origin Request Acceptance & Missing API Throttling |
| Impact | Medium |
| Affected File | `lib/security.ts:44-115`, `server.ts:262-266`, `api/coach.ts:62-71` |
| Test Scenario | `POST /api/coach` sent with forged cross-site `Origin: https://evil.example`, followed by burst calls exceeding 25 requests/minute from one IP. |

#### How It Was Fixed
Added `assertSafeApiOrigin(req)` to compare the browser `Origin` header against the trusted server host / `APP_URL`, rejecting mismatched origins with HTTP `403`, and added `checkRateLimit` per IP and endpoint scope returning HTTP `429` with `Retry-After`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request enters `POST /api/coach` (`server.ts:262` or `api/coach.ts:62`). | Handler runs `applyApiSecurityHeaders(res)`. |
| 2 | `assertSafeApiOrigin(req)` parses `Origin: https://evil.example` and checks `allowedOrigins` (`lib/security.ts:75-115`). | Throws `FORBIDDEN: Origem da requisição não autorizada.` -> HTTP `403`. |
| 3 | Same-origin burst beyond 25 req/min reaches `checkRateLimit` (`lib/security.ts:44-73`). | Throws `RATE_LIMIT:<sec>:...` -> HTTP `429` with `Retry-After` header. |

#### Conclusion
**Fix Verified** - Cross-origin browser calls and burst abuse are blocked at the route boundary before reaching Gemini or Stripe.

---

### 2. Forged Bearer Token Rejection on AI & Billing Routes
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unverified Token Handling |
| Impact | High |
| Affected File | `lib/security.ts:191-196`, `lib/stripe.ts`, `server.ts:266` |
| Test Scenario | `POST /api/coach` with header `Authorization: Bearer fake.jwt.token`. |

#### How It Was Fixed
`verifyOptionalFirebaseBearerToken` delegates any supplied `Authorization` header to `verifyFirebaseBearerToken` (which validates against Google Identity Toolkit), ensuring forged or expired tokens are immediately rejected with HTTP `401` while allowing unauthenticated preview requests when no `Authorization` header is sent.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/coach` passes `req.headers.authorization` to `verifyOptionalFirebaseBearerToken` (`lib/security.ts:191-196`). | Detects non-empty Bearer header. |
| 2 | `verifyFirebaseBearerToken` rejects invalid token against Firebase Auth (`lib/stripe.ts`). | Throws `UNAUTHORIZED:...` -> mapped to HTTP `401` (`lib/security.ts:211-213`). |

#### Conclusion
**Fix Verified** - Forged Bearer tokens cannot impersonate authenticated users on either billing or AI endpoints.

---

### 3. Prototype Pollution & Unsafe Redirect Protection on Client
#### Summary
| Field | Value |
|---|---|
| Issue Type | Prototype Pollution in Storage/JSON & Unvalidated External Redirect |
| Impact | Medium |
| Affected File | `src/hooks/usePersistentState.ts:5-30`, `lib/security.ts:117-165`, `src/components/PlansModal.tsx:24-33` |
| Test Scenario | Stored JSON `{"__proto__":{"polluted":true}}` in `localStorage`, or a spoofed redirect URL `https://evil.example/phish` returned to `PlansModal`. |

#### How It Was Fixed
Replaced raw `JSON.parse` with reviver-filtered `safeStorageParse` / `safeJsonParse`, and added `assertSafeStripeRedirectUrl` checking `parsed.protocol === 'https:'` and `(hostname === 'stripe.com' || hostname.endsWith('.stripe.com'))`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `usePersistentState` reads `localStorage` and runs `safeStorageParse` (`src/hooks/usePersistentState.ts:5-15`). | Reviver drops `__proto__`, `constructor`, and `prototype` keys (`return undefined`). |
| 2 | `PlansModal` receives a checkout/portal URL and calls `assertSafeStripeRedirectUrl(data.url)` (`src/components/PlansModal.tsx:24-33`). | Non-HTTPS or non-`stripe.com` URLs throw an error instead of navigating. |

#### Conclusion
**Fix Verified** - Poisoned JSON keys are stripped on parse and redirects outside `https://*.stripe.com` are blocked.

---

### 4. Hardened Firestore Community `get` & Schema Format Guards
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing `get` Visibility Check & Loose Field Validation |
| Impact | Medium |
| Affected File | `firestore.rules:47-135, 449-550` |
| Test Scenario | Verified user calling `getDoc` on a document without `visibility == 'community'`, or writing a malformed `handle` (`"invalid handle"`), `stripeCustomerId` (`"evil"`), or invalid workout plan item. |

#### How It Was Fixed
Updated `allow get` on `/athletes/{athleteId}`, `/communityPosts/{postId}`, and `/communityChat/{messageId}` to enforce `(resource == null || existing().visibility == 'community')`, added `isValidHandle` (`^@[a-zA-Z0-9._\-]+$`), email/Stripe ID format regexes, and `isValidPlanItem` validation, verified with `@firebase/eslint-plugin-security-rules` and deployed via `DeployRules`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Write arrives at `/users/{uid}` with `handle: "bad handle"` or `/users/{uid}/workoutPlans/{id}` with malformed `items[0]`. | `isValidHandle` or `isValidPlanItem` (`firestore.rules:47-120`) evaluates to `false` -> `PERMISSION_DENIED`. |
| 2 | `get` arrives at `/communityPosts/{postId}` where `visibility != 'community'`. | `existing().visibility == 'community'` (`firestore.rules:468`) evaluates to `false` -> `PERMISSION_DENIED`. |

#### Conclusion
**Fix Verified** - Deployed Firestore rules reject malformed payloads, non-community `get` reads, and unverified/cross-user access.
