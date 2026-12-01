# Creator Data Onboarding & Secure Opt-In Guide

This guide explains how **micro and emerging creators** can safely authorize read-only platform metrics for **YouShop Creator Match**, why doing so helps smaller creators grow, and what security, privacy, and compliance guarantees protect their accounts.

---

## 1. Why Voluntary Data Sharing Helps Smaller Creators Grow

Platform APIs restrict access to performance metrics by default. Because **YouShop Creator Match** strictly refuses to use scraping, unofficial endpoints, or invented metrics (`null` never becomes `0`), channels without authorized data—especially on Instagram and TikTok—show up as **Unavailable · Requires OAuth 2.0**.

Without verified engagement data, brands default to well-known, high-follower profiles. When a micro or emerging creator voluntarily authorizes read-only metrics:

- **Audience quality beats vanity follower counts:** Ranking and evaluation highlight genuine engagement, niche fit, and consistency rather than raw follower volume.
- **Fairer discovery for smaller channels:** Emerging creators with high-trust, focused audiences become visible to relevant campaigns alongside larger profiles.
- **Account safety is preserved:** Using official OAuth 2.0 APIs protects creators from the shadowbans, rate-limit blocks, and Terms of Service violations caused by third-party scrapers or password-sharing tools.

> **Important:** Connecting an account is **100% optional (opt-in)** and intended for eligible creators under each platform's terms (18+ or with applicable legal representation). Authorizing data improves match visibility and accuracy, but does not imply endorsement or guarantee campaign selection.

---

## 2. What Is Accessed vs. What Is Never Accessed

YouShop Creator Match follows the **principle of least privilege** and requests only read-only analytical data:

| Accessed (Read-Only, Authorized) | Never Accessed |
|---|---|
| Aggregate profile and content metrics (views, reach, likes, comments, posting cadence) | Account passwords or login credentials |
| Public list of recent videos or posts | Direct messages (DMs), drafts, or private media |
| Aggregate topic themes derived from public content and anonymized comment samples | Personal commenter identifiers or follower PII |
| — | Write permissions (posting, editing, commenting, or deleting content) |
| — | Financial, payout, or billing details on the social platform |

---

## 3. Security, Privacy & LGPD Guarantees

The integration architecture (`web/lib/etl/providers/oauth-providers.ts` and `web/app/api/oauth/[platform]/`) is designed around verifiable safeguards:

- **Official OAuth 2.0 Authentication:** Creators sign in directly on Google, Meta, or TikTok. YouShop never sees or handles the creator's password.
- **One-Time CSRF Protection (`state`):** Every authorization flow validates a single-use `state` token in `GET /api/oauth/[platform]/callback` before exchanging tokens.
- **Server-Only Token Storage:** Access and refresh tokens remain exclusively server-side (`TokenStore`) and are never exposed to the browser or client-side bundles.
- **Strict Data Minimization & Purpose Limitation (LGPD):** Data is collected solely for campaign fit evaluation. Comment samples sent for semantic analysis are minimized and stripped of commenter identifiers.
- **No Sensitive Trait Inference:** The platform never infers sensitive personal traits or demographics of creators or commenters; audience insights are restricted to aggregate topic interests.
- **One-Click Revocation:** Creators can revoke access at any time—either inside YouShop or directly from their Google, Meta/Instagram, or TikTok connected-apps settings. Once revoked, tokens can no longer retrieve data.

---

## 4. Preparing Your Account (Overcoming Platform Bureaucracy)

Most onboarding friction comes from platform-specific prerequisites required by official APIs. Completing these steps in advance makes authorization seamless:

### YouTube (YouTube Data API v3 / Future YouTube Analytics OAuth)
- Keep your channel public and ensure public subscriber/video statistics are visible so baseline public metrics can be observed without extra setup.
- For deeper first-party metrics (such as retention or CTR) when OAuth is enabled, authorize read-only YouTube Analytics scopes via Google OAuth.

### Instagram (Meta Graph API)
Meta does not expose creator insights for standard personal accounts. To connect via official OAuth:
1. Switch your Instagram account to a **Professional Account → Creator** (free, reversible in Instagram settings).
2. Link the Instagram Creator account to a **Facebook Page** (a mandatory Meta Graph API requirement).
3. Complete the official Meta OAuth consent screen granting only read-only insights scopes.

### TikTok (TikTok Display API / Login Kit)
- Authorize via TikTok's official OAuth flow using minimal read-only scopes (e.g., `user.info.basic`, `video.list`).
- Ensure your profile and target videos are set to public so performance signals can be evaluated accurately.

---

## 5. Summary for Reviewers & Partners

By documenting a transparent, opt-in onboarding path instead of resorting to scraping:
- **Creators** retain full ownership, revocable consent, and account safety while gaining fair exposure based on real performance.
- **Brands & Operations** receive auditable, provenance-labeled metrics (`Observed via Official API` vs. `Unavailable · Requires OAuth 2.0`), reducing campaign mismatch and regulatory risk.
