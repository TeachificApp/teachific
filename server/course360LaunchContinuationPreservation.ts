import { restoreCourse360LaunchReviewFixSource } from "./course360LaunchContinuationReviewFixPreservation";
import { createHash } from "node:crypto";
const hash=(source:string)=>createHash("sha256").update(source).digest("hex");
/** Independent exact continuation inverse to be560 before every retained final
 * inverse. Only explicitly pinned downstream historical states pass unchanged. */
export const COURSE360_CONTINUATION_INVERSES = [
  {
    "path": "client/src/App.tsx",
    "baselineSha256": "fba8ddbafed9499076ab249d52935511478071b37d45a57f3ee7961a013b4b1e",
    "approvedSha256": "999e346cb76fe4260972e3f4e1f521cfe8fd841dc2e35280bcb3f214c96c699d",
    "downstreamSha256": [
      "fba8ddbafed9499076ab249d52935511478071b37d45a57f3ee7961a013b4b1e"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { Course360GuestPurchaseCheckout, Course360GuestPurchaseReview, Course360GuestPurchasePending, Course360GuestPurchaseDownloads } from \"@/pages/Course360GuestPurchase\";\n"
      },
      {
        "start": 802,
        "end": 805,
        "before": "",
        "after": "function Course360GuestPurchaseRouter() {\n  return <Switch><Route path=\"/guest-purchase/checkout/:contentType/:slug\" component={Course360GuestPurchaseCheckout} /><Route path=\"/guest-purchase/review\" component={Course360GuestPurchaseReview} /><Route path=\"/guest-purchase/pending\" component={Course360GuestPurchasePending} /><Route path=\"/guest-purchase/downloads/:purchaseId\" component={Course360GuestPurchaseDownloads} /><Route component={NotFound} /></Switch>;\n}\n"
      },
      {
        "start": 806,
        "end": 807,
        "before": "",
        "after": "  if(window.location.pathname.startsWith(\"/guest-purchase/\"))return <Course360GuestPurchaseRouter />;\n"
      }
    ]
  },
  {
    "path": "client/src/components/Course360AppSkuSelector.tsx",
    "baselineSha256": "44d00ec3ff4a05397c9930b9212dc4f75ff1e8f719254ac4a9b4af360c75154a",
    "approvedSha256": "08d65d040b9b2353f0f71efc18c73f04164002f20f3b18373c715ad0bcc1efa3",
    "downstreamSha256": [
      "44d00ec3ff4a05397c9930b9212dc4f75ff1e8f719254ac4a9b4af360c75154a"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "import { useState } from \"react\";\n",
        "after": "import { useRef, useState } from \"react\";\n"
      },
      {
        "start": 8,
        "end": 12,
        "before": "",
        "after": "import { Course360CheckoutConsent } from \"./Course360CheckoutConsent\";\nimport { useCourse360CheckoutConsent } from \"@/hooks/useCourse360CheckoutConsent\";\nimport { isCourse360StripeCheckoutUrl } from \"./Course360CrossToolCheckout\";\nimport type { Course360CheckoutAcknowledgement } from \"@shared/course360CheckoutConsent\";\n"
      },
      {
        "start": 24,
        "end": 27,
        "before": "",
        "after": "  const consent = useCourse360CheckoutConsent(user ? { target: \"standalone\", product: app, selection: tier, interval, origin: window.location.origin } : null);\n  const lock = useRef(false);\n  const [error, setError] = useState<string | null>(null);\n"
      },
      {
        "start": 29,
        "end": 31,
        "before": "",
        "after": "    if (lock.current || !consent.accepted) return;\n    lock.current = true;\n"
      },
      {
        "start": 33,
        "end": 40,
        "before": "      const input = { accessTier: tier, interval, origin: window.location.origin };\n      const result = app === \"studio\" ? await studio.mutateAsync(input) : app === \"creator\" ? await creator.mutateAsync(input) : await quiz.mutateAsync(input);\n      if (!result.checkoutUrl) throw new Error(\"Secure app checkout did not return a URL.\");\n",
        "after": "      setError(null);\n      const billingAcknowledgement = await consent.prepare();\n      const input = { accessTier: tier, interval, origin: window.location.origin, billingAcknowledgement };\n      const mutation = app === \"studio\" ? studio : app === \"creator\" ? creator : quiz;\n      const submit = mutation.mutateAsync as (payload: { accessTier: Course360PurchaseTier; interval: \"monthly\" | \"annual\"; origin: string; billingAcknowledgement: Course360CheckoutAcknowledgement }) => ReturnType<typeof mutation.mutateAsync>;\n      const result = await submit(input);\n      if (!isCourse360StripeCheckoutUrl(result.checkoutUrl)) throw new Error(\"Secure app checkout did not return a safe Stripe URL.\");\n"
      },
      {
        "start": 41,
        "end": 42,
        "before": "    } catch (error) { toast.error(error instanceof Error ? error.message : \"App checkout is unavailable.\"); }\n    finally { setBusy(false); }\n",
        "after": "    } catch (error) { const message = error instanceof Error ? error.message : \"App checkout is unavailable.\"; setError(message); toast.error(message); lock.current = false; setBusy(false); }\n"
      },
      {
        "start": 47,
        "end": 48,
        "before": "        <select className=\"block rounded-lg bg-slate-900 border border-white/30 p-2 text-white\" value={tier} onChange={event => setTier(event.target.value as Course360PurchaseTier)}>\n",
        "after": "        <select disabled={busy} className=\"block rounded-lg bg-slate-900 border border-white/30 p-2 text-white\" value={tier} onChange={event => setTier(event.target.value as Course360PurchaseTier)}>\n"
      },
      {
        "start": 52,
        "end": 53,
        "before": "        <select className=\"block rounded-lg bg-slate-900 border border-white/30 p-2 text-white\" value={interval} onChange={event => setInterval(event.target.value as \"monthly\" | \"annual\")}>\n",
        "after": "        <select disabled={busy} className=\"block rounded-lg bg-slate-900 border border-white/30 p-2 text-white\" value={interval} onChange={event => setInterval(event.target.value as \"monthly\" | \"annual\")}>\n"
      },
      {
        "start": 57,
        "end": 58,
        "before": "      <Button className=\"bg-teal-700 hover:bg-teal-800 text-white\" disabled={busy} onClick={purchase}>{busy ? \"Opening checkout\u2026\" : user ? \"Continue with selected app access\" : \"Sign in to continue with selected app access\"}</Button>\n",
        "after": "      <Button className=\"bg-teal-700 hover:bg-teal-800 text-white\" disabled={busy || (!!user && (!consent.accepted || consent.loading))} onClick={purchase}>{busy ? \"Opening checkout\u2026\" : user ? \"Continue with selected app access\" : \"Sign in to continue with selected app access\"}</Button>\n"
      },
      {
        "start": 59,
        "end": 61,
        "before": "",
        "after": "    {user && <Course360CheckoutConsent consent={consent} disabled={busy} />}\n    {error && <p role=\"alert\" className=\"text-red-200\">{error}</p>}\n"
      }
    ]
  },
  {
    "path": "client/src/components/Course360CrossToolCheckout.tsx",
    "baselineSha256": "08c32b2d3d0f31b19d67c5f72b9bdd1962ae54a97406c5ea296bfdea845c413f",
    "approvedSha256": "a867952a267fed8a176f5017dc9dae0090bda511be0fb5c448504ebd9b8ea331",
    "downstreamSha256": [
      "08c32b2d3d0f31b19d67c5f72b9bdd1962ae54a97406c5ea296bfdea845c413f"
    ],
    "edits": [
      {
        "start": 7,
        "end": 10,
        "before": "",
        "after": "import { useCourse360CheckoutConsent } from \"@/hooks/useCourse360CheckoutConsent\";\nimport { Course360CheckoutConsent } from \"./Course360CheckoutConsent\";\nimport type { Course360CheckoutAcknowledgement } from \"@shared/course360CheckoutConsent\";\n"
      },
      {
        "start": 46,
        "end": 48,
        "before": "",
        "after": "  const validIdentity = name.trim().length > 0 && name.trim().length <= 100 && email.trim().length <= 320 && /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email.trim());\n  const consent = useCourse360CheckoutConsent(selection && validIdentity ? { target: \"package_new_school\", product: \"package\", selection: selection.offerKey, interval: selection.interval, name: name.trim(), email: email.trim(), origin: window.location.origin } : null);\n"
      },
      {
        "start": 94,
        "end": 97,
        "before": "      const result = await checkout.mutateAsync({\n",
        "after": "      const billingAcknowledgement = await consent.prepare();\n      const submitCheckout = checkout.mutateAsync as (input: { target: \"new_school\"; offer: NonNullable<typeof selection>[\"offerKey\"]; interval: \"monthly\" | \"annual\"; name: string; email: string; origin: string; billingAcknowledgement: Course360CheckoutAcknowledgement }) => ReturnType<typeof checkout.mutateAsync>;\n      const result = await submitCheckout({\n"
      },
      {
        "start": 103,
        "end": 104,
        "before": "",
        "after": "        billingAcknowledgement,\n"
      },
      {
        "start": 122,
        "end": 122,
        "before": "  const validIdentity = name.trim().length > 0 && name.trim().length <= 100 && email.trim().length <= 320 &&\n    /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email.trim());\n",
        "after": ""
      },
      {
        "start": 162,
        "end": 164,
        "before": "",
        "after": "          <Course360CheckoutConsent consent={consent} disabled={pending} />\n          <p className=\"text-xs text-slate-700\">The current server disclosure governs whether this purchase has an introductory trial. Prior trial history can mean a charge at Checkout; review the exact terms above before continuing.</p>\n"
      },
      {
        "start": 172,
        "end": 173,
        "before": "            <button type=\"submit\" disabled={pending || !ready || !validIdentity || !termsAccepted}\n",
        "after": "            <button type=\"submit\" disabled={pending || !ready || !validIdentity || !termsAccepted || !consent.accepted || consent.loading}\n"
      }
    ]
  },
  {
    "path": "client/src/pages/CreatorDashboardPage.tsx",
    "baselineSha256": "6fc51de5775538b9acd5fcaa845782419215e4cd2531bd4d26526bc1ccc5760a",
    "approvedSha256": "0aa61cb28a6f48eefa5ea4a7063314d232024e00c967f9ffa56227a422bc7ea9",
    "downstreamSha256": [
      "6fc51de5775538b9acd5fcaa845782419215e4cd2531bd4d26526bc1ccc5760a"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { Course360AppCheckoutReviewDialog } from \"@/components/Course360AppCheckoutReviewDialog\";\n"
      },
      {
        "start": 76,
        "end": 77,
        "before": "",
        "after": "  const [showCheckoutReview, setShowCheckoutReview] = useState(false);\n"
      },
      {
        "start": 425,
        "end": 426,
        "before": "              onClick={() => createCreatorSingleCheckout.mutate({\n                interval: upgradeInterval,\n                origin: window.location.origin,\n              })}\n",
        "after": "              onClick={() => setShowCheckoutReview(true)}\n"
      },
      {
        "start": 462,
        "end": 463,
        "before": "",
        "after": "      <Course360AppCheckoutReviewDialog open={showCheckoutReview} onOpenChange={setShowCheckoutReview} app=\"creator\" tier=\"desktop\" interval={upgradeInterval} onSubmit={input=>createCreatorSingleCheckout.mutateAsync(input)} />\n"
      }
    ]
  },
  {
    "path": "client/src/pages/CreatorLandingPage.tsx",
    "baselineSha256": "21a0761a02554a4961ce91e037412e2aff9e56cecbf5b5ab8176ce31a5952b0d",
    "approvedSha256": "7fba6710c601a9025b4aefb3ef9f66a2b670ed0b08abd5ab3fbc5e0b20af4a5e",
    "downstreamSha256": [
      "21a0761a02554a4961ce91e037412e2aff9e56cecbf5b5ab8176ce31a5952b0d",
      "483bf964c346f665020fb6999a658a06ba9ced0920452873694a78f610712fd5"
    ],
    "edits": [
      {
        "start": 3,
        "end": 5,
        "before": "",
        "after": "import { Course360AppCheckoutReviewDialog } from \"@/components/Course360AppCheckoutReviewDialog\";\nimport { isCourse360StripeCheckoutUrl } from \"@/components/Course360CrossToolCheckout\";\n"
      },
      {
        "start": 175,
        "end": 176,
        "before": "",
        "after": "  const [checkoutReviewOpen, setCheckoutReviewOpen] = useState(false);\n"
      },
      {
        "start": 179,
        "end": 180,
        "before": "      if (data.checkoutUrl) {\n",
        "after": "      if (isCourse360StripeCheckoutUrl(data.checkoutUrl)) {\n"
      },
      {
        "start": 181,
        "end": 183,
        "before": "        window.open(data.checkoutUrl, \"_blank\");\n      }\n",
        "after": "        window.open(data.checkoutUrl, \"_blank\", \"noopener,noreferrer\");\n      } else throw new Error(\"Secure Checkout returned an unsafe destination.\");\n"
      },
      {
        "start": 193,
        "end": 194,
        "before": "      checkout.mutate({ interval: billing, accessTier, origin: window.location.origin });\n",
        "after": "      setCheckoutReviewOpen(true);\n"
      },
      {
        "start": 201,
        "end": 202,
        "before": "",
        "after": "      <Course360AppCheckoutReviewDialog open={checkoutReviewOpen} onOpenChange={setCheckoutReviewOpen} app=\"creator\" tier={accessTier} interval={billing} onSubmit={input => checkout.mutateAsync(input)} />\n"
      },
      {
        "start": 228,
        "end": 229,
        "before": "                  onClick={() => checkout.mutate({ interval: billing, accessTier, origin: window.location.origin })}\n",
        "after": "                  onClick={() => handleCTA(\"pro\")}\n"
      }
    ]
  },
  {
    "path": "client/src/pages/StudioLandingPage.tsx",
    "baselineSha256": "01361f9a4dfbcc58454ca08bc4da58702055bec71bc8f99daaa6e22878cb0ccb",
    "approvedSha256": "1978c26c501f3e982bc07af33a4e786e6db4bcf76b9bc2095b8b854f5130df03",
    "downstreamSha256": [
      "01361f9a4dfbcc58454ca08bc4da58702055bec71bc8f99daaa6e22878cb0ccb",
      "f01c494420445254b36be672dfb140e6e5d3c632d70fc1a7a5bc1ba24bfc8476"
    ],
    "edits": [
      {
        "start": 3,
        "end": 5,
        "before": "",
        "after": "import { Course360AppCheckoutReviewDialog } from \"@/components/Course360AppCheckoutReviewDialog\";\nimport { isCourse360StripeCheckoutUrl } from \"@/components/Course360CrossToolCheckout\";\n"
      },
      {
        "start": 138,
        "end": 139,
        "before": "",
        "after": "  const [checkoutReviewOpen, setCheckoutReviewOpen] = useState(false);\n"
      },
      {
        "start": 142,
        "end": 143,
        "before": "      if (data.checkoutUrl) {\n",
        "after": "      if (isCourse360StripeCheckoutUrl(data.checkoutUrl)) {\n"
      },
      {
        "start": 144,
        "end": 146,
        "before": "        window.open(data.checkoutUrl, \"_blank\");\n      }\n",
        "after": "        window.open(data.checkoutUrl, \"_blank\", \"noopener,noreferrer\");\n      } else throw new Error(\"Secure Checkout returned an unsafe destination.\");\n"
      },
      {
        "start": 156,
        "end": 157,
        "before": "      checkout.mutate({ interval: billing, accessTier, origin: window.location.origin });\n",
        "after": "      setCheckoutReviewOpen(true);\n"
      },
      {
        "start": 164,
        "end": 165,
        "before": "",
        "after": "      <Course360AppCheckoutReviewDialog open={checkoutReviewOpen} onOpenChange={setCheckoutReviewOpen} app=\"studio\" tier={accessTier} interval={billing} onSubmit={input => checkout.mutateAsync(input)} />\n"
      },
      {
        "start": 191,
        "end": 192,
        "before": "                  onClick={() => checkout.mutate({ interval: billing, accessTier, origin: window.location.origin })}\n",
        "after": "                  onClick={() => handleCTA(\"pro\")}\n"
      }
    ]
  },
  {
    "path": "client/src/pages/auth/RegisterPage.tsx",
    "baselineSha256": "8c84ecdc0e96d4a7110fa4df5cf590d8d0f380252e448389bafab1686fef748d",
    "approvedSha256": "9b82f56adf54da25457a9e3da599daa5e7f4623cb95fba1c6d787e1d675e51f5",
    "downstreamSha256": [
      "8c84ecdc0e96d4a7110fa4df5cf590d8d0f380252e448389bafab1686fef748d"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "import { useState, useEffect } from \"react\";\n",
        "after": "import { useState, useEffect, useRef } from \"react\";\n"
      },
      {
        "start": 11,
        "end": 15,
        "before": "",
        "after": "import { useCourse360CheckoutConsent } from \"@/hooks/useCourse360CheckoutConsent\";\nimport { Course360CheckoutConsent } from \"@/components/Course360CheckoutConsent\";\nimport { isCourse360StripeCheckoutUrl } from \"@/components/Course360CrossToolCheckout\";\nimport type { Course360CheckoutAcknowledgement } from \"@shared/course360CheckoutConsent\";\n"
      },
      {
        "start": 75,
        "end": 79,
        "before": "",
        "after": "  const validCheckoutIdentity = name.trim().length > 0 && name.trim().length <= 100 && email.trim().length <= 320 && /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email.trim());\n  const consent = useCourse360CheckoutConsent(!isOrgSubdomain && validCheckoutIdentity ? { target: \"new_school\", product: \"platform\", selection: plan, interval, name: name.trim(), email: email.trim(), origin: window.location.origin, ...(blueprintToken ? { blueprintInstallToken: blueprintToken } : {}) } : null);\n  const checkoutLock = useRef(false);\n  const [checkoutBusy, setCheckoutBusy] = useState(false);\n"
      },
      {
        "start": 81,
        "end": 83,
        "before": "",
        "after": "    if (checkoutLock.current || !consent.accepted) return;\n    checkoutLock.current = true; setCheckoutBusy(true);\n"
      },
      {
        "start": 84,
        "end": 89,
        "before": "      const checkout = await startPlatformTrial.mutateAsync({\n        name,\n        email,\n",
        "after": "      const billingAcknowledgement = await consent.prepare();\n      const submit = startPlatformTrial.mutateAsync as (input: { name: string; email: string; plan: \"starter\" | \"builder\" | \"pro\"; interval: \"monthly\" | \"annual\"; origin: string; blueprintInstallToken?: string; billingAcknowledgement: Course360CheckoutAcknowledgement }) => ReturnType<typeof startPlatformTrial.mutateAsync>;\n      const checkout = await submit({\n        name: name.trim(),\n        email: email.trim(),\n"
      },
      {
        "start": 93,
        "end": 94,
        "before": "",
        "after": "        billingAcknowledgement,\n"
      },
      {
        "start": 95,
        "end": 96,
        "before": "      if (!checkout.url) throw new Error(\"Stripe checkout did not return a URL.\");\n",
        "after": "      if (!isCourse360StripeCheckoutUrl(checkout.url)) throw new Error(\"Stripe checkout did not return a safe URL.\");\n"
      },
      {
        "start": 100,
        "end": 101,
        "before": "",
        "after": "      checkoutLock.current = false; setCheckoutBusy(false);\n"
      },
      {
        "start": 401,
        "end": 403,
        "before": "",
        "after": "              <Course360CheckoutConsent consent={consent} disabled={checkoutBusy} />\n              <p className=\"text-xs text-slate-500\">Current server terms confirm any introductory trial for these exact details. Prior trial history can require a charge at Checkout. School student registration remains separate.</p>\n"
      },
      {
        "start": 406,
        "end": 407,
        "before": "              disabled={register.isPending || claimInstall.isPending || startPlatformTrial.isPending}\n",
        "after": "              disabled={register.isPending || claimInstall.isPending || startPlatformTrial.isPending || checkoutBusy || (!isOrgSubdomain && (!consent.accepted || consent.loading))}\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/CourseLanding.tsx",
    "baselineSha256": "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54",
    "approvedSha256": "fb2d0911c180996627d9b18b09f0985e07606d4c02159858e6dbf04f332d9573",
    "downstreamSha256": [
      "1963eeaa788c2f526f3d189615ba04a2107b6c0a1158a51a5ad75a8aee2089c0",
      "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54"
    ],
    "edits": [
      {
        "start": 1006,
        "end": 1007,
        "before": "",
        "after": "  const [guestTermsAccepted, setGuestTermsAccepted] = useState(false);\n"
      },
      {
        "start": 1123,
        "end": 1124,
        "before": "",
        "after": "    setGuestTermsAccepted(false);\n"
      },
      {
        "start": 1152,
        "end": 1153,
        "before": "    if (!slug || !guestName.trim() || !guestEmail.trim() || isDraft) return;\n",
        "after": "    if (!slug || !guestName.trim() || !guestEmail.trim() || isDraft || !guestTermsAccepted) return;\n"
      },
      {
        "start": 1155,
        "end": 1156,
        "before": "      await guestCheckoutRegister.mutateAsync({\n",
        "after": "      const result = await guestCheckoutRegister.mutateAsync({\n"
      },
      {
        "start": 1159,
        "end": 1160,
        "before": "",
        "after": "        termsAccepted: true,\n"
      },
      {
        "start": 1165,
        "end": 1170,
        "before": "",
        "after": "      const destination=result.checkoutUrl ?? result.reviewUrl;\n      if(destination)window.location.assign(destination);\n    } catch {\n      // Existing mutation error control renders the actionable failure. Do not\n      // leak the rejected submission as an unhandled browser promise.\n"
      },
      {
        "start": 1432,
        "end": 1433,
        "before": "",
        "after": "          <label className=\"flex items-start gap-2 text-sm\"><input type=\"checkbox\" checked={guestTermsAccepted} onChange={event=>setGuestTermsAccepted(event.target.checked)} />I reviewed the selected school price and terms and agree to mailbox verification and explicit recipient acceptance. This does not sign me in or change an existing account.</label>\n"
      },
      {
        "start": 1436,
        "end": 1437,
        "before": "            disabled={guestSubmitting}\n",
        "after": "            disabled={guestSubmitting || !guestTermsAccepted}\n"
      }
    ]
  },
  {
    "path": "client/src/pages/profile/BillingPage.tsx",
    "baselineSha256": "bad71bd8673cc5b6e4cc419ed83311105d2c03e9371fdd30e5266e3110cb6ec8",
    "approvedSha256": "7062fea8bca4299e3988f3a0f9847205a483b3ae8524ed2c8d593e37a6632484",
    "downstreamSha256": [
      "bad71bd8673cc5b6e4cc419ed83311105d2c03e9371fdd30e5266e3110cb6ec8"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "import { useState, useEffect } from \"react\";\n",
        "after": "import { useState, useEffect, useRef } from \"react\";\n"
      },
      {
        "start": 4,
        "end": 8,
        "before": "",
        "after": "import { useCourse360CheckoutConsent } from \"@/hooks/useCourse360CheckoutConsent\";\nimport { Course360CheckoutConsent } from \"@/components/Course360CheckoutConsent\";\nimport { isCourse360StripeCheckoutUrl } from \"@/components/Course360CrossToolCheckout\";\nimport type { Course360CheckoutAcknowledgement } from \"@shared/course360CheckoutConsent\";\n"
      },
      {
        "start": 156,
        "end": 161,
        "before": "",
        "after": "  const [checkoutPlan, setCheckoutPlan] = useState<\"starter\" | \"builder\" | \"pro\" | null>(null);\n  const [reviewBusy, setReviewBusy] = useState(false);\n  const [reviewError, setReviewError] = useState<string | null>(null);\n  const reviewLock = useRef(false);\n  const consent = useCourse360CheckoutConsent(checkoutPlan ? { target: \"school\", product: \"platform\", selection: checkoutPlan, interval: annual ? \"annual\" : \"monthly\", origin: window.location.origin } : null);\n"
      },
      {
        "start": 202,
        "end": 203,
        "before": "      if (data.url) {\n",
        "after": "      if (isCourse360StripeCheckoutUrl(data.url)) {\n"
      },
      {
        "start": 205,
        "end": 206,
        "before": "      }\n",
        "after": "      } else { setReviewError(\"Secure checkout returned an unsafe destination. No navigation occurred.\"); }\n"
      },
      {
        "start": 209,
        "end": 210,
        "before": "",
        "after": "      setReviewError(err.message);\n"
      },
      {
        "start": 308,
        "end": 321,
        "before": "    setLoadingPlan(plan);\n    createCheckout.mutate({\n      plan,\n      interval: annual ? \"annual\" : \"monthly\",\n      origin: window.location.origin,\n    });\n",
        "after": "    setCheckoutPlan(plan); setReviewError(null);\n  };\n\n  const submitReviewedCheckout = async () => {\n    if (!checkoutPlan || reviewLock.current || !consent.accepted || !subscription?.canManageBilling) return;\n    reviewLock.current = true;\n    setReviewBusy(true); setReviewError(null); setLoadingPlan(checkoutPlan);\n    try {\n      const billingAcknowledgement = await consent.prepare();\n      const submit = createCheckout.mutateAsync as (input: { plan: \"starter\" | \"builder\" | \"pro\"; interval: \"monthly\" | \"annual\"; origin: string; billingAcknowledgement: Course360CheckoutAcknowledgement }) => ReturnType<typeof createCheckout.mutateAsync>;\n      await submit({ plan: checkoutPlan, interval: annual ? \"annual\" : \"monthly\", origin: window.location.origin, billingAcknowledgement });\n    } catch (error) { setReviewError(error instanceof Error ? error.message : \"Checkout terms could not be confirmed.\"); }\n    finally { reviewLock.current = false; setReviewBusy(false); setLoadingPlan(null); }\n"
      },
      {
        "start": 801,
        "end": 810,
        "before": "",
        "after": "      <Dialog open={checkoutPlan !== null} onOpenChange={open => { if (!open && !reviewLock.current) setCheckoutPlan(null); }}>\n        <DialogContent className=\"max-w-lg max-h-[90dvh] overflow-y-auto\" showCloseButton={!reviewBusy} onEscapeKeyDown={event => { if (reviewLock.current) event.preventDefault(); }} onInteractOutside={event => { if (reviewLock.current) event.preventDefault(); }}>\n          <DialogHeader><DialogTitle>Review your school subscription Checkout</DialogTitle><DialogDescription>This starts a subscription for your selected school, not a school student purchase or an existing paid-plan change.</DialogDescription></DialogHeader>\n          <Course360CheckoutConsent consent={consent} disabled={reviewBusy} />\n          {reviewError && <p role=\"alert\" className=\"text-red-800 text-sm\">{reviewError}</p>}\n          <DialogFooter className=\"gap-2\"><Button variant=\"outline\" disabled={reviewBusy} onClick={() => setCheckoutPlan(null)}>Cancel / retain current billing</Button><Button disabled={reviewBusy || consent.loading || !consent.accepted} onClick={() => void submitReviewedCheckout()}>{reviewBusy ? \"Checking reviewed terms\u2026\" : \"Continue to reviewed Stripe Checkout\"}</Button></DialogFooter>\n        </DialogContent>\n      </Dialog>\n\n"
      }
    ]
  },
  {
    "path": "client/src/quiz-creator/components/EditorToolbar.tsx",
    "baselineSha256": "57873eb97b9b35d2e1b72e5d66d9f2252ccfe59c7e7cb234ea2318f480b30c5b",
    "approvedSha256": "4237fb61f4067b6b318fe71a7aee25d21dca82c372418ffb60331bc24d02c463",
    "downstreamSha256": [
      "11f0c4cfcb612ab9c58cd815332f63be9c210bd78d93caa12caa786a522668a4",
      "57873eb97b9b35d2e1b72e5d66d9f2252ccfe59c7e7cb234ea2318f480b30c5b"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "import { useEffect, useState } from \"react\";\n",
        "after": "import { useEffect, useRef, useState } from \"react\";\n"
      },
      {
        "start": 11,
        "end": 12,
        "before": "import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from \"@/components/ui/dialog\";\n",
        "after": "import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from \"@/components/ui/dialog\";\n"
      },
      {
        "start": 15,
        "end": 16,
        "before": "",
        "after": "import { Course360QuestionBankMergeReview, type Course360QuestionBankMergeReviewItem, type Course360QuestionBankMergeApproval } from \"./Course360QuestionBankMergeReview\";\n"
      },
      {
        "start": 38,
        "end": 42,
        "before": "",
        "after": "  const [mergeReview, setMergeReview] = useState<{ reviews: Course360QuestionBankMergeReviewItem[]; quizId: number; draft: string; controls: string } | null>(null);\n  const [bankError, setBankError] = useState<string | null>(null);\n  const [bankBusy, setBankBusy] = useState(false);\n  const bankLock = useRef(false);\n"
      },
      {
        "start": 67,
        "end": 72,
        "before": "",
        "after": "\n  const reviewControls = JSON.stringify([orgId, user?.id, quiz.meta.cloudId, targetBankId, targetFolderId, selectedQuestionIds, selectedTagIds]);\n  const latestReviewControls = useRef(reviewControls);\n  latestReviewControls.current = reviewControls;\n  useEffect(() => { setMergeReview(null); setBankError(null); }, [reviewControls, questionBankDialogOpen]);\n"
      },
      {
        "start": 158,
        "end": 160,
        "before": "    if (!quizId || !targetBankId || selectedQuestionIds.length === 0) return;\n",
        "after": "    if (bankLock.current || !quizId || !targetBankId || selectedQuestionIds.length === 0) return;\n    bankLock.current = true; setBankBusy(true); setBankError(null); setMergeReview(null);\n"
      },
      {
        "start": 162,
        "end": 177,
        "before": "",
        "after": "      await runQuestionBankExport(currentQuizId);\n    } catch (err) {\n      setBankError(\"Question Bank export failed: \" + (err as Error).message);\n    } finally { bankLock.current = false; setBankBusy(false); }\n  };\n\n  const bankInput = (quizId: number) => ({ quizId, targetBankId: Number(targetBankId), folderId: targetFolderId ? Number(targetFolderId) : undefined, questionIds: selectedQuestionIds, tagIds: selectedTagIds });\n  const runQuestionBankExport = async (quizId: number, approvals?: Course360QuestionBankMergeApproval[]) => {\n      const input = bankInput(quizId);\n      const draft = JSON.stringify(useQuizStore.getState().quiz);\n      if (!approvals) {\n        const preview = await exportToQuestionBank.mutateAsync({ ...input, previewMerge: true });\n        if (latestReviewControls.current !== reviewControls) throw new Error(\"Export selection changed. Review the current selection again.\");\n        if (preview.mergeReview?.length) { setMergeReview({ reviews: preview.mergeReview, quizId, draft, controls: reviewControls }); return; }\n      }\n"
      },
      {
        "start": 178,
        "end": 180,
        "before": "        quizId: currentQuizId,\n        targetBankId: Number(targetBankId),\n        folderId: targetFolderId ? Number(targetFolderId) : undefined,\n        questionIds: selectedQuestionIds,\n        tagIds: selectedTagIds,\n",
        "after": "        ...input,\n        ...(approvals ? { mergeApprovals: approvals } : {}),\n"
      },
      {
        "start": 187,
        "end": 196,
        "before": "",
        "after": "  };\n\n  const reloadQuestionBankReview = async () => {\n    if (bankLock.current || !mergeReview) return;\n    bankLock.current = true; setBankBusy(true); setBankError(null);\n    try {\n      // Read the saved server preview only. Never save/load/replace the editor draft on stale recovery.\n      const preview = await exportToQuestionBank.mutateAsync({ ...bankInput(mergeReview.quizId), previewMerge: true });\n      setMergeReview({ ...mergeReview, reviews: preview.mergeReview ?? [] });\n"
      },
      {
        "start": 197,
        "end": 206,
        "before": "      alert(\"Question Bank export failed: \" + (err as Error).message);\n    }\n",
        "after": "      setBankError(\"Saved preview could not be refreshed: \" + (err as Error).message);\n    } finally { bankLock.current = false; setBankBusy(false); }\n  };\n  const approveQuestionBankReview = async (approvals: Course360QuestionBankMergeApproval[]) => {\n    if (bankLock.current || !mergeReview || mergeReview.controls !== reviewControls || mergeReview.draft !== JSON.stringify(useQuizStore.getState().quiz)) return;\n    bankLock.current = true; setBankBusy(true); setBankError(null);\n    try { await runQuestionBankExport(mergeReview.quizId, approvals); }\n    catch (err) { setBankError(\"Existing questions were retained. \" + (err as Error).message + \" Reload the saved preview and review again; your editor draft is retained.\"); }\n    finally { bankLock.current = false; setBankBusy(false); }\n"
      },
      {
        "start": 377,
        "end": 379,
        "before": "      <Dialog open={questionBankDialogOpen} onOpenChange={setQuestionBankDialogOpen}>\n        <DialogContent className=\"max-w-lg\">\n",
        "after": "      <Dialog open={questionBankDialogOpen} onOpenChange={open => { if (!bankLock.current) setQuestionBankDialogOpen(open); }}>\n        <DialogContent className=\"max-w-lg max-h-[90dvh] overflow-y-auto\" showCloseButton={!bankBusy} onEscapeKeyDown={event => { if (bankLock.current) event.preventDefault(); }} onInteractOutside={event => { if (bankLock.current) event.preventDefault(); }}>\n"
      },
      {
        "start": 381,
        "end": 382,
        "before": "",
        "after": "            <DialogDescription>Preview duplicates and review exact saved content before approving replacement.</DialogDescription>\n"
      },
      {
        "start": 385,
        "end": 386,
        "before": "",
        "after": "            <p className=\"text-sm text-teal-800\">Existing content is retained by default. Duplicate questions require old-versus-proposed review and a fresh explicit replacement approval before any update.</p>\n"
      },
      {
        "start": 439,
        "end": 442,
        "before": "",
        "after": "          {mergeReview && <Course360QuestionBankMergeReview reviews={mergeReview.reviews} busy={bankBusy} error={bankError} draftChanged={mergeReview.draft !== JSON.stringify(quiz)} onApprove={approvals => void approveQuestionBankReview(approvals)} onReload={() => void reloadQuestionBankReview()} onCancel={() => { setMergeReview(null); setBankError(null); }} />}\n          {!mergeReview && bankError && <p role=\"alert\" className=\"text-red-800 text-sm\">{bankError}</p>}\n          {bankBusy && !mergeReview && <p role=\"status\">Checking selected saved questions\u2026</p>}\n"
      },
      {
        "start": 443,
        "end": 444,
        "before": "            <button type=\"button\" onClick={() => setQuestionBankDialogOpen(false)} className=\"rounded-md border px-4 py-2 text-sm\">Cancel</button>\n",
        "after": "            <button type=\"button\" disabled={bankBusy} onClick={() => setQuestionBankDialogOpen(false)} className=\"rounded-md border px-4 py-2 text-sm\">Cancel</button>\n"
      },
      {
        "start": 447,
        "end": 448,
        "before": "              disabled={!targetBankId || selectedQuestionIds.length === 0 || exportToQuestionBank.isPending}\n",
        "after": "              disabled={!targetBankId || selectedQuestionIds.length === 0 || exportToQuestionBank.isPending || bankBusy || !!mergeReview}\n"
      }
    ]
  },
  {
    "path": "drizzle/schema.ts",
    "baselineSha256": "070d11e01b7026711a72875fef11c7a9d9d1c56c335031122ec633973dddeef8",
    "approvedSha256": "a65fea9029e5193b196de50f7fd68ea71c1a1db7436a338f895d858d8eb7bdd5",
    "downstreamSha256": [
      "070d11e01b7026711a72875fef11c7a9d9d1c56c335031122ec633973dddeef8",
      "cffbd5f604fd5c3c469c9fd94fed118540feb731c978e3b5c70c92f5589de56f"
    ],
    "edits": [
      {
        "start": 6685,
        "end": 6690,
        "before": "",
        "after": "\n// CREATE-only continuation additions; parent owns installed parity.\nexport * from \"../server/lib/course360LaunchContinuationGuestTables\";\nexport * from \"../server/lib/course360LaunchContinuationDigitalBundleTables\";\nexport * from \"../server/lib/course360LaunchContinuationInboxTables\";\n"
      }
    ]
  },
  {
    "path": "server/course360AccountSetupEntry.test.tsx",
    "baselineSha256": "1a82a5d0ceb2cdfdde61c627145f7831af59862f1f8fa683bb7e8d0ff406486a",
    "approvedSha256": "dbd31a7e0ad2ea6bdd4b3b6d5dbd6774f2ad5c877243ead263f228a8cf0d79b4",
    "downstreamSha256": [
      "1a82a5d0ceb2cdfdde61c627145f7831af59862f1f8fa683bb7e8d0ff406486a"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { course360SyntheticDisclosureApi } from \"./course360LaunchContinuationConsentFixtures\";\n"
      },
      {
        "start": 27,
        "end": 28,
        "before": "  const billing = {\n",
        "after": "  const billing = { getCheckoutDisclosure: course360SyntheticDisclosureApi,\n"
      },
      {
        "start": 53,
        "end": 54,
        "before": "        billing: { listPaidSchoolClaims: { cancel: boundary.cancel, invalidate: boundary.invalidateClaims } },\n",
        "after": "        billing: { getCheckoutDisclosure: course360SyntheticDisclosureApi, listPaidSchoolClaims: { cancel: boundary.cancel, invalidate: boundary.invalidateClaims } },\n"
      }
    ]
  },
  {
    "path": "server/course360AppAccessUi.test.tsx",
    "baselineSha256": "0e655c2a2cc520e4e92a2a7663d35c9ebadde420af0a3a59ad63e6ff244c14bf",
    "approvedSha256": "327f7144e72e2453397b27869c328a6d639a5ee181f05359ae29748dcf797888",
    "downstreamSha256": [
      "0e655c2a2cc520e4e92a2a7663d35c9ebadde420af0a3a59ad63e6ff244c14bf"
    ],
    "edits": [
      {
        "start": 0,
        "end": 2,
        "before": "",
        "after": "import { course360ReviewSyntheticBilling } from \"./course360LaunchContinuationConsentActions\";\nimport { course360SyntheticDisclosureApi } from \"./course360LaunchContinuationConsentFixtures\";\n"
      },
      {
        "start": 14,
        "end": 15,
        "before": "  return { trpc: { billing: { getStudioSubscription: query(() => m.studio), getAllSubscriptions: query(() => m.subs), getDesktopDownloads: query(() => m.download), getAppBillingRecovery: query(() => ({ subscriptions: [] })), createAppPortalSession: { useMutation: () => ({ mutate: m.portal, isPending: false }) }, createStudioSingleCheckout: checkout, createCreatorSingleCheckout: checkout, createQuizCreatorCheckout: checkout }, quizCreator: { getMyRole: query(() => m.role) }, auth: { logout: { useMutation: () => ({ mutate: vi.fn() }) } } } };\n",
        "after": "  return { trpc: { billing: { getCheckoutDisclosure: course360SyntheticDisclosureApi, getStudioSubscription: query(() => m.studio), getAllSubscriptions: query(() => m.subs), getDesktopDownloads: query(() => m.download), getAppBillingRecovery: query(() => ({ subscriptions: [] })), createAppPortalSession: { useMutation: () => ({ mutate: m.portal, isPending: false }) }, createStudioSingleCheckout: checkout, createCreatorSingleCheckout: checkout, createQuizCreatorCheckout: checkout }, quizCreator: { getMyRole: query(() => m.role) }, auth: { logout: { useMutation: () => ({ mutate: vi.fn() }) } } } };\n"
      },
      {
        "start": 112,
        "end": 113,
        "before": "    await waitFor(() => expect(m.checkout).toHaveBeenCalledWith({ accessTier: \"bundle\", interval: \"annual\", origin: window.location.origin }));\n",
        "after": "    await course360ReviewSyntheticBilling(); fireEvent.click(screen.getByText(\"Continue with selected app access\")); await waitFor(() => expect(m.checkout).toHaveBeenCalledWith({ accessTier: \"bundle\", interval: \"annual\", origin: window.location.origin, billingAcknowledgement:expect.objectContaining({version:1,accepted:true,quoteToken:expect.any(String),disclosureHash:expect.any(String)}) }));\n"
      }
    ]
  },
  {
    "path": "server/course360AppBillingRoutes.test.ts",
    "baselineSha256": "d5ddaa49d0a0f143e034f9aa2471d96083a69a66ea4b33282c2c2748693be865",
    "approvedSha256": "342616920645780c51801bab63cafbf64732e801297b7fe68e011a446a394ec2",
    "downstreamSha256": [
      "d5ddaa49d0a0f143e034f9aa2471d96083a69a66ea4b33282c2c2748693be865"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { course360SyntheticAcknowledgement } from \"./course360LaunchContinuationConsentFixtures\";\n"
      },
      {
        "start": 24,
        "end": 25,
        "before": "      const input = { accessTier, interval, origin: \"https://course360.app\" };\n",
        "after": "      const input = { accessTier, interval, origin: \"https://course360.app\" , billingAcknowledgement: course360SyntheticAcknowledgement};\n"
      },
      {
        "start": 38,
        "end": 39,
        "before": "      await caller().createStudioSingleCheckout({ accessTier: \"bundle\", interval: \"annual\", origin });\n",
        "after": "      await caller().createStudioSingleCheckout({ accessTier: \"bundle\", interval: \"annual\", origin, billingAcknowledgement: course360SyntheticAcknowledgement });\n"
      },
      {
        "start": 41,
        "end": 42,
        "before": "    for (const origin of [\"https://other.course360.app\", \"https://other.example.test\", \"http://selected.example.test\", \"https://user:pass@selected.example.test\"]) await expect(caller().createStudioSingleCheckout({ accessTier: \"web\", interval: \"monthly\", origin })).rejects.toMatchObject({ code: \"BAD_REQUEST\" });\n",
        "after": "    for (const origin of [\"https://other.course360.app\", \"https://other.example.test\", \"http://selected.example.test\", \"https://user:pass@selected.example.test\"]) await expect(caller().createStudioSingleCheckout({ accessTier: \"web\", interval: \"monthly\", origin, billingAcknowledgement: course360SyntheticAcknowledgement })).rejects.toMatchObject({ code: \"BAD_REQUEST\" });\n"
      },
      {
        "start": 43,
        "end": 44,
        "before": "    await expect(caller().createStudioSingleCheckout({ accessTier: \"web\", interval: \"monthly\", origin: \"https://selected.example.test\" })).rejects.toMatchObject({ code: \"BAD_REQUEST\" });\n",
        "after": "    await expect(caller().createStudioSingleCheckout({ accessTier: \"web\", interval: \"monthly\", origin: \"https://selected.example.test\" , billingAcknowledgement: course360SyntheticAcknowledgement})).rejects.toMatchObject({ code: \"BAD_REQUEST\" });\n"
      },
      {
        "start": 46,
        "end": 48,
        "before": "    await expect(caller().createStudioSingleCheckout({ accessTier: \"fake\", interval: \"monthly\", origin: \"https://course360.app\" } as any)).rejects.toMatchObject({ code: \"BAD_REQUEST\" });\n    await expect(stripeRouter.createCaller({ user: null } as any).createStudioSingleCheckout({ accessTier: \"web\", interval: \"monthly\", origin: \"https://course360.app\" })).rejects.toMatchObject({ code: \"UNAUTHORIZED\" });\n",
        "after": "    await expect(caller().createStudioSingleCheckout({ accessTier: \"fake\", interval: \"monthly\", origin: \"https://course360.app\" , billingAcknowledgement: course360SyntheticAcknowledgement} as any)).rejects.toMatchObject({ code: \"BAD_REQUEST\" });\n    await expect(stripeRouter.createCaller({ user: null } as any).createStudioSingleCheckout({ accessTier: \"web\", interval: \"monthly\", origin: \"https://course360.app\" , billingAcknowledgement: course360SyntheticAcknowledgement})).rejects.toMatchObject({ code: \"UNAUTHORIZED\" });\n"
      }
    ]
  },
  {
    "path": "server/course360BillingRepairs.test.ts",
    "baselineSha256": "4dbb3f6ca4ef2eecc28913723748d8d9d55725b5bc86ffdeb79aeb8e805138cf",
    "approvedSha256": "817af39bf16aaaf3fcc5715aeb3e6cd568069f7f1c157759effa78d1c57df51c",
    "downstreamSha256": [
      "4cfb2024496b301ecae99473e315709e1168fd0ed2b0ea0c6c371137ebd1896c",
      "4dbb3f6ca4ef2eecc28913723748d8d9d55725b5bc86ffdeb79aeb8e805138cf"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { course360SyntheticAcknowledgement } from \"./course360LaunchContinuationConsentFixtures\";\n"
      },
      {
        "start": 39,
        "end": 40,
        "before": "import { organizations, orgMembers, userActiveOrg, users } from \"../drizzle/schema\";\n",
        "after": "import { organizations, orgMembers, userActiveOrg, users, orgSubscriptions } from \"../drizzle/schema\";\n"
      },
      {
        "start": 46,
        "end": 47,
        "before": "",
        "after": "  syntheticDb.seed(orgSubscriptions, state.sub?[{...state.sub,orgId:state.activeOrgId}]:[]);\n"
      },
      {
        "start": 96,
        "end": 97,
        "before": "      const match = /^price_(starter|builder|pro)_(monthly|annual)$/.exec(id);\n",
        "after": "      const match = /^price_(starter|builder|pro|studio_web|studio_desktop|studio_bundle|creator_web|creator_desktop|creator_bundle|quiz_creator_web|quiz_creator_desktop|quiz_creator_bundle)_(monthly|annual)$/.exec(id);\n"
      },
      {
        "start": 98,
        "end": 99,
        "before": "      const plan = match[1] as \"starter\" | \"builder\" | \"pro\", interval = match[2] as \"monthly\" | \"annual\";\n",
        "after": "      const plan = match[1] as keyof typeof COURSE360_PRICES, interval = match[2] as \"monthly\" | \"annual\";\n"
      },
      {
        "start": 124,
        "end": 125,
        "before": "const caller = () =>\n",
        "after": "const rawCaller = () =>\n"
      },
      {
        "start": 133,
        "end": 146,
        "before": "",
        "after": "const caller = () => {\n const api=rawCaller();\n return new Proxy(api,{get(target,name){\n const original=(target as any)[name];\n if(![\"createCheckoutSession\",\"createPlatformTrialCheckout\",\"createStudioCheckout\",\"createCreatorSingleCheckout\",\"createStudioSingleCheckout\",\"createQuizCreatorCheckout\"].includes(String(name)))return original;\n return async(input:any)=>{\n const product=String(name).includes(\"Platform\")||name===\"createCheckoutSession\"?\"platform\":String(name).includes(\"CreatorSingle\")?\"creator\":String(name).includes(\"Quiz\")?\"quiz_creator\":\"studio\";\n const request:any=name===\"createPlatformTrialCheckout\"?{target:\"new_school\",product:\"platform\",selection:input.plan,interval:input.interval,origin:input.origin,name:input.name,email:input.email}:{target:product===\"platform\"?\"school\":\"standalone\",product,selection:input.plan??input.accessTier??input.tier,interval:input.interval,origin:input.origin};\n let billingAcknowledgement=course360SyntheticAcknowledgement;\n try{const quote=await api.getCheckoutDisclosure(request);billingAcknowledgement={version:1,accepted:true,quoteToken:quote.quoteToken,disclosureHash:quote.disclosureHash};}catch{}\n return original({...input,billingAcknowledgement});};\n }});\n};\n"
      },
      {
        "start": 175,
        "end": 176,
        "before": "",
        "after": "  vi.stubEnv(\"JWT_SECRET\",\"synthetic-consent-not-a-real-secret\");\n"
      },
      {
        "start": 288,
        "end": 289,
        "before": "          }),\n",
        "after": "        billingAcknowledgement: course360SyntheticAcknowledgement,          }),\n"
      },
      {
        "start": 316,
        "end": 317,
        "before": "        })\n",
        "after": "        billingAcknowledgement: course360SyntheticAcknowledgement,        })\n"
      },
      {
        "start": 332,
        "end": 333,
        "before": "      });\n",
        "after": "        billingAcknowledgement: course360SyntheticAcknowledgement,      });\n"
      },
      {
        "start": 353,
        "end": 354,
        "before": "      });\n",
        "after": "        billingAcknowledgement: course360SyntheticAcknowledgement,      });\n"
      },
      {
        "start": 357,
        "end": 360,
        "before": "      await stripeRouter\n        .createCaller({ user: null } as any)\n        .createPlatformTrialCheckout({\n",
        "after": "      const anonymous = stripeRouter.createCaller({ user: null } as any);\n      const anonymousQuote = await anonymous.getCheckoutDisclosure({target:\"new_school\",product:\"platform\",selection:plan,interval:\"monthly\",origin,name:\"New owner\",email:\"new@example.test\"});\n      await anonymous.createPlatformTrialCheckout({\n"
      },
      {
        "start": 365,
        "end": 366,
        "before": "        });\n",
        "after": "        billingAcknowledgement: {version:1,accepted:true,quoteToken:anonymousQuote.quoteToken,disclosureHash:anonymousQuote.disclosureHash},        });\n"
      },
      {
        "start": 382,
        "end": 383,
        "before": "    };\n",
        "after": "        billingAcknowledgement: course360SyntheticAcknowledgement,    };\n"
      },
      {
        "start": 572,
        "end": 573,
        "before": "    });\n",
        "after": "        billingAcknowledgement: course360SyntheticAcknowledgement,    });\n"
      },
      {
        "start": 577,
        "end": 578,
        "before": "    });\n",
        "after": "        billingAcknowledgement: course360SyntheticAcknowledgement,    });\n"
      },
      {
        "start": 582,
        "end": 583,
        "before": "    });\n",
        "after": "        billingAcknowledgement: course360SyntheticAcknowledgement,    });\n"
      },
      {
        "start": 596,
        "end": 597,
        "before": "        origin: \"https://evil.test\",\n",
        "after": "        origin: \"https://evil.test\", billingAcknowledgement: course360SyntheticAcknowledgement,\n"
      }
    ]
  },
  {
    "path": "server/course360CreatorEditor.test.tsx",
    "baselineSha256": "25d090f186d2cc70a7f2fc133604b2f9f06587a103a528464863598488b9c775",
    "approvedSha256": "64cef8195b443504bcfe0777a789cefaa6033b06d7249b2987475c6ec25bc767",
    "downstreamSha256": [
      "25d090f186d2cc70a7f2fc133604b2f9f06587a103a528464863598488b9c775"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { course360SyntheticDisclosureApi } from \"./course360LaunchContinuationConsentFixtures\";\n"
      },
      {
        "start": 9,
        "end": 10,
        "before": " return{trpc:{authoring:{getProject:query(()=>state.project),listProjects:query(()=>[]),listSlides:query(()=>state.slides),getMyCreatorRole:query(()=>state.role),updateSlide:mutation(state.update),updateProject:mutation(state.updateProject),addSlide:mutation(vi.fn(async()=>({id:3}))),deleteSlide:mutation(vi.fn(async()=>({success:true}))),duplicateProject:mutation(vi.fn()),deleteProject:mutation(vi.fn()),createProject:mutation(state.create),exportPackage:mutation(state.export),previewPackage:{useQuery:()=>({refetch:state.preview})},generateAiDraft:exchange(),importPptxDraft:exchange(),previewExchangeDraft:exchange(),applyExchangeDraft:exchange(),exportPptx:exchange()},forms:{media:{list:{useQuery:(input:any)=>{state.queries.push(input);return{data:{items:state.media,total:state.media.length},isLoading:false}}}}},billing:{createCreatorSingleCheckout:mutation(vi.fn())},useUtils:()=>({authoring:{listSlides:{invalidate:vi.fn(),setData:vi.fn()},getProject:{invalidate:vi.fn()}}})}};\n",
        "after": " return{trpc:{authoring:{getProject:query(()=>state.project),listProjects:query(()=>[]),listSlides:query(()=>state.slides),getMyCreatorRole:query(()=>state.role),updateSlide:mutation(state.update),updateProject:mutation(state.updateProject),addSlide:mutation(vi.fn(async()=>({id:3}))),deleteSlide:mutation(vi.fn(async()=>({success:true}))),duplicateProject:mutation(vi.fn()),deleteProject:mutation(vi.fn()),createProject:mutation(state.create),exportPackage:mutation(state.export),previewPackage:{useQuery:()=>({refetch:state.preview})},generateAiDraft:exchange(),importPptxDraft:exchange(),previewExchangeDraft:exchange(),applyExchangeDraft:exchange(),exportPptx:exchange()},forms:{media:{list:{useQuery:(input:any)=>{state.queries.push(input);return{data:{items:state.media,total:state.media.length},isLoading:false}}}}},billing:{ getCheckoutDisclosure: course360SyntheticDisclosureApi,createCreatorSingleCheckout:mutation(vi.fn())},useUtils:()=>({authoring:{listSlides:{invalidate:vi.fn(),setData:vi.fn()},getProject:{invalidate:vi.fn()}}})}};\n"
      }
    ]
  },
  {
    "path": "server/course360CrossToolAccountSetupUi.test.tsx",
    "baselineSha256": "6c6bc91fc2a86311bbfc39565c397458da54db622831a8b999abc889be72b911",
    "approvedSha256": "350c11606b72a5cb40c53170594700c3921946c5ca70604437cfff68577806c5",
    "downstreamSha256": [
      "6c6bc91fc2a86311bbfc39565c397458da54db622831a8b999abc889be72b911"
    ],
    "edits": [
      {
        "start": 0,
        "end": 3,
        "before": "",
        "after": "import { course360ReviewSyntheticBilling } from \"./course360LaunchContinuationConsentActions\";\nimport { restoreCourse360LaunchContinuationSource } from \"./course360LaunchContinuationPreservation\";\nimport { course360SyntheticDisclosureApi } from \"./course360LaunchContinuationConsentFixtures\";\n"
      },
      {
        "start": 45,
        "end": 46,
        "before": "  billing: { createPlatformTrialCheckout: { useMutation: () => {\n",
        "after": "  billing: { getCheckoutDisclosure: course360SyntheticDisclosureApi, createPlatformTrialCheckout: { useMutation: () => {\n"
      },
      {
        "start": 137,
        "end": 138,
        "before": "",
        "after": "    await course360ReviewSyntheticBilling();\n"
      },
      {
        "start": 141,
        "end": 142,
        "before": "    expect(state.checkout).toHaveBeenCalledWith({ name: \"School Owner\", email: \"owner@example.test\", plan, interval, origin: window.location.origin });\n",
        "after": "    expect(state.checkout).toHaveBeenCalledWith({ name: \"School Owner\", email: \"owner@example.test\", plan, interval, origin: window.location.origin, billingAcknowledgement: expect.objectContaining({version:1,accepted:true,quoteToken:expect.any(String),disclosureHash:expect.any(String)}) });\n"
      },
      {
        "start": 301,
        "end": 302,
        "before": "  const source = () => readFileSync(resolve(process.cwd(), \"client/src/pages/auth/RegisterPage.tsx\"), \"utf8\");\n",
        "after": "  const source = () => restoreCourse360LaunchContinuationSource(\"client/src/pages/auth/RegisterPage.tsx\", readFileSync(resolve(process.cwd(), \"client/src/pages/auth/RegisterPage.tsx\"), \"utf8\"));\n"
      }
    ]
  },
  {
    "path": "server/course360CrossToolCaller.test.ts",
    "baselineSha256": "6b9c19f21473e2ca35d5e0c9a5a77481546d1f1756209e67d0735d5b11d5a94b",
    "approvedSha256": "747977a8cdaa29085115aa5d788d3a3f2a18bacc45c96045b92ea97fb55e3e5f",
    "downstreamSha256": [
      "6b9c19f21473e2ca35d5e0c9a5a77481546d1f1756209e67d0735d5b11d5a94b"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { course360SyntheticAcknowledgement } from \"./course360LaunchContinuationConsentFixtures\";\n"
      },
      {
        "start": 75,
        "end": 76,
        "before": "  origin: \"https://course360.app\",\n",
        "after": "  origin: \"https://course360.app\", billingAcknowledgement: course360SyntheticAcknowledgement,\n"
      },
      {
        "start": 163,
        "end": 164,
        "before": "        origin: \"https://course360.app\",\n",
        "after": "        origin: \"https://course360.app\", billingAcknowledgement: course360SyntheticAcknowledgement,\n"
      },
      {
        "start": 176,
        "end": 177,
        "before": "        origin: \"https://course360.app\",\n",
        "after": "        origin: \"https://course360.app\", billingAcknowledgement: course360SyntheticAcknowledgement,\n"
      },
      {
        "start": 246,
        "end": 247,
        "before": "              origin: \"https://course360.app\",\n",
        "after": "              origin: \"https://course360.app\", billingAcknowledgement: course360SyntheticAcknowledgement,\n"
      },
      {
        "start": 304,
        "end": 305,
        "before": "      origin: \"https://course360.app\",\n",
        "after": "      origin: \"https://course360.app\", billingAcknowledgement: course360SyntheticAcknowledgement,\n"
      },
      {
        "start": 321,
        "end": 322,
        "before": "        origin: \"https://foreign.course360.app\",\n",
        "after": "        origin: \"https://foreign.course360.app\", billingAcknowledgement: course360SyntheticAcknowledgement,\n"
      },
      {
        "start": 339,
        "end": 340,
        "before": "    await expect(guest().createCrossToolCheckout({ target: \"new_school\", offer: \"pro_creator_web\", interval: \"annual\", name: \"New\", email: \"new@example.test\", origin: \"https://course360.app\" })).rejects.toMatchObject({ code: \"PRECONDITION_FAILED\" });\n",
        "after": "    await expect(guest().createCrossToolCheckout({ target: \"new_school\", offer: \"pro_creator_web\", interval: \"annual\", name: \"New\", email: \"new@example.test\", origin: \"https://course360.app\" , billingAcknowledgement: course360SyntheticAcknowledgement})).rejects.toMatchObject({ code: \"PRECONDITION_FAILED\" });\n"
      }
    ]
  },
  {
    "path": "server/course360CrossToolCheckoutUi.test.tsx",
    "baselineSha256": "d4a65f4abb35962ca887d4e907366225d5a21f1b009c1251ab47cb7dbc5a6f4b",
    "approvedSha256": "9fdcfa536a957dc4a9e9c50700d3c0d597d1c835806d9abdde556d0e5ab94825",
    "downstreamSha256": [
      "d4a65f4abb35962ca887d4e907366225d5a21f1b009c1251ab47cb7dbc5a6f4b"
    ],
    "edits": [
      {
        "start": 0,
        "end": 2,
        "before": "",
        "after": "import { course360ReviewSyntheticBilling } from \"./course360LaunchContinuationConsentActions\";\nimport { course360SyntheticDisclosureApi } from \"./course360LaunchContinuationConsentFixtures\";\n"
      },
      {
        "start": 18,
        "end": 19,
        "before": "vi.mock(\"@/lib/trpc\", () => ({ trpc: { billing: {\n",
        "after": "vi.mock(\"@/lib/trpc\", () => ({ trpc: { billing: { getCheckoutDisclosure: course360SyntheticDisclosureApi,\n"
      },
      {
        "start": 46,
        "end": 51,
        "before": "function consent() { fireEvent.click(within(dialog()).getByRole(\"checkbox\")); }\n",
        "after": "async function consent() {\n const terms=within(dialog()).getByLabelText(/I agree to create a separate new school/);\n fireEvent.click(terms);\n if((terms as HTMLInputElement).checked && (within(dialog()).getByLabelText(\"Your name\") as HTMLInputElement).value && /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test((within(dialog()).getByLabelText(\"Email address\") as HTMLInputElement).value.trim()))await course360ReviewSyntheticBilling(dialog());\n}\n"
      },
      {
        "start": 122,
        "end": 123,
        "before": "    await select(\"pro\", \"annual\"); identity(); consent(); expect(submitButton().disabled).toBe(false);\n",
        "after": "    await select(\"pro\", \"annual\"); identity(); await consent(); expect(submitButton().disabled).toBe(false);\n"
      },
      {
        "start": 138,
        "end": 139,
        "before": "    await select(\"builder\", \"annual\"); identity(); consent(); fireEvent.click(submitButton());\n",
        "after": "    await select(\"builder\", \"annual\"); identity(); await consent(); fireEvent.click(submitButton());\n"
      },
      {
        "start": 151,
        "end": 152,
        "before": "    await select(\"pro\", \"annual\"); identity(); consent(); forceSubmit();\n",
        "after": "    await select(\"pro\", \"annual\"); identity(); await consent(); forceSubmit();\n"
      },
      {
        "start": 182,
        "end": 183,
        "before": "    identity(\"\", \"valid@example.invalid\"); consent(); forceSubmit(); expect(submitButton().disabled).toBe(true);\n",
        "after": "    identity(\"\", \"valid@example.invalid\"); await consent(); forceSubmit(); expect(submitButton().disabled).toBe(true);\n"
      },
      {
        "start": 184,
        "end": 185,
        "before": "    identity(); consent(); // remove previously checked consent\n",
        "after": "    identity(); await consent(); // remove previously checked consent\n"
      },
      {
        "start": 187,
        "end": 188,
        "before": "    consent(); expect(submitButton().disabled).toBe(false);\n",
        "after": "    await consent(); expect(submitButton().disabled).toBe(false);\n"
      },
      {
        "start": 197,
        "end": 198,
        "before": "    await select(key, interval); identity(); consent();\n",
        "after": "    await select(key, interval); identity(); await consent();\n"
      },
      {
        "start": 202,
        "end": 204,
        "before": "    expect(boundary.mutateAsync).toHaveBeenCalledWith({ target: \"new_school\", offer, interval, name: \"Avery School Owner\", email: \"avery@example.invalid\", origin: window.location.origin });\n    expect(Object.keys(boundary.mutateAsync.mock.calls[0][0]).sort()).toEqual([\"email\", \"interval\", \"name\", \"offer\", \"origin\", \"target\"]);\n",
        "after": "    expect(boundary.mutateAsync).toHaveBeenCalledWith({ target: \"new_school\", offer, interval, name: \"Avery School Owner\", email: \"avery@example.invalid\", origin: window.location.origin, billingAcknowledgement:expect.objectContaining({version:1,accepted:true,quoteToken:expect.any(String),disclosureHash:expect.any(String)}) });\n    expect(Object.keys(boundary.mutateAsync.mock.calls[0][0]).sort()).toEqual([\"billingAcknowledgement\", \"email\", \"interval\", \"name\", \"offer\", \"origin\", \"target\"]);\n"
      },
      {
        "start": 208,
        "end": 209,
        "before": "    render(<Course360CrossToolCheckout />); await select(\"pro\", \"annual\"); identity(); consent();\n",
        "after": "    render(<Course360CrossToolCheckout />); await select(\"pro\", \"annual\"); identity(); await consent();\n"
      },
      {
        "start": 215,
        "end": 216,
        "before": "    expect((within(dialog()).getByRole(\"checkbox\") as HTMLInputElement).checked).toBe(false);\n",
        "after": "    expect((within(dialog()).getByLabelText(/I agree to create a separate new school/) as HTMLInputElement).checked).toBe(false);\n"
      },
      {
        "start": 235,
        "end": 236,
        "before": "    await select(); identity(); consent();\n",
        "after": "    await select(); identity(); await consent();\n"
      },
      {
        "start": 255,
        "end": 256,
        "before": "    await select(\"pro\", \"annual\"); identity(); consent(); fireEvent.click(submitButton());\n",
        "after": "    await select(\"pro\", \"annual\"); identity(); await consent(); fireEvent.click(submitButton());\n"
      },
      {
        "start": 260,
        "end": 261,
        "before": "    expect((within(dialog()).getByRole(\"checkbox\") as HTMLInputElement).checked).toBe(true);\n",
        "after": "    expect((within(dialog()).getByLabelText(/I agree to create a separate new school/) as HTMLInputElement).checked).toBe(true);\n"
      },
      {
        "start": 264,
        "end": 270,
        "before": "    expect(boundary.mutateAsync.mock.calls[1][0]).toEqual(boundary.mutateAsync.mock.calls[0][0]);\n",
        "after": "    const firstRequest = boundary.mutateAsync.mock.calls[0][0], retryRequest = boundary.mutateAsync.mock.calls[1][0];\n    const { quoteToken: firstQuote, ...firstAck } = firstRequest.billingAcknowledgement;\n    const { quoteToken: retryQuote, ...retryAck } = retryRequest.billingAcknowledgement;\n    expect({ ...retryRequest, billingAcknowledgement: retryAck }).toEqual({ ...firstRequest, billingAcknowledgement: firstAck });\n    expect(firstQuote).toEqual(expect.any(String)); expect(retryQuote).toEqual(expect.any(String));\n    expect(retryQuote).not.toBe(firstQuote); // Every attempt uses newly issued expiry/signature, not stale token reuse.\n"
      },
      {
        "start": 275,
        "end": 276,
        "before": "    await select(); identity(); consent(); fireEvent.click(submitButton());\n",
        "after": "    await select(); identity(); await consent(); fireEvent.click(submitButton());\n"
      },
      {
        "start": 291,
        "end": 292,
        "before": "    await select(); identity(); consent(); fireEvent.click(submitButton());\n",
        "after": "    await select(); identity(); await consent(); fireEvent.click(submitButton());\n"
      },
      {
        "start": 300,
        "end": 301,
        "before": "    await select(); identity(); consent(); fireEvent.click(submitButton());\n",
        "after": "    await select(); identity(); await consent(); fireEvent.click(submitButton());\n"
      },
      {
        "start": 325,
        "end": 326,
        "before": "    identity(); consent(); fireEvent.click(submitButton());\n",
        "after": "    identity(); await consent(); fireEvent.click(submitButton());\n"
      },
      {
        "start": 327,
        "end": 328,
        "before": "    expect(boundary.mutateAsync).toHaveBeenCalledWith({ target: \"new_school\", offer: \"builder_creator_web\", interval: \"monthly\", name: \"Avery School Owner\", email: \"avery@example.invalid\", origin: window.location.origin });\n",
        "after": "    expect(boundary.mutateAsync).toHaveBeenCalledWith({ target: \"new_school\", offer: \"builder_creator_web\", interval: \"monthly\", name: \"Avery School Owner\", email: \"avery@example.invalid\", origin: window.location.origin, billingAcknowledgement:expect.objectContaining({version:1,accepted:true,quoteToken:expect.any(String),disclosureHash:expect.any(String)}) });\n"
      }
    ]
  },
  {
    "path": "server/course360CrossToolHomepageOrder.test.tsx",
    "baselineSha256": "864457b0fc4c9877389b7e3ba57e0b4775ab75a153d24183b9964a5d05710182",
    "approvedSha256": "725c534dfe9af8baea0569530066a856511b3690e652bfdbf7f3ce804543f9d9",
    "downstreamSha256": [
      "864457b0fc4c9877389b7e3ba57e0b4775ab75a153d24183b9964a5d05710182"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { course360SyntheticDisclosureApi } from \"./course360LaunchContinuationConsentFixtures\";\n"
      },
      {
        "start": 27,
        "end": 28,
        "before": "vi.mock(\"@/lib/trpc\", () => ({ trpc: { billing: {\n",
        "after": "vi.mock(\"@/lib/trpc\", () => ({ trpc: { billing: { getCheckoutDisclosure: course360SyntheticDisclosureApi,\n"
      }
    ]
  },
  {
    "path": "server/course360CrossToolMarketing.test.tsx",
    "baselineSha256": "65a98792ec895980869c84a94708034da0c3211edfe3037cc71a1b49ab0abde8",
    "approvedSha256": "a518427c29f36622b78f26c7ad925f4e10d9fa71266a67c4e24b2fff8026129a",
    "downstreamSha256": [
      "65a98792ec895980869c84a94708034da0c3211edfe3037cc71a1b49ab0abde8"
    ],
    "edits": [
      {
        "start": 0,
        "end": 2,
        "before": "",
        "after": "import { restoreCourse360LaunchContinuationSource } from \"./course360LaunchContinuationPreservation\";\nimport { course360SyntheticDisclosureApi } from \"./course360LaunchContinuationConsentFixtures\";\n"
      },
      {
        "start": 18,
        "end": 19,
        "before": "vi.mock(\"@/lib/trpc\", () => ({ trpc: { billing: {\n",
        "after": "vi.mock(\"@/lib/trpc\", () => ({ trpc: { billing: { getCheckoutDisclosure: course360SyntheticDisclosureApi,\n"
      },
      {
        "start": 28,
        "end": 29,
        "before": "const source = (path: string) => readFileSync(resolve(process.cwd(), path), \"utf8\");\n",
        "after": "const source = (path: string) => restoreCourse360LaunchContinuationSource(path, readFileSync(resolve(process.cwd(), path), \"utf8\"));\n"
      }
    ]
  },
  {
    "path": "server/course360CrossToolProcedures.ts",
    "baselineSha256": "22850f00a6f8ac7eeb0b29e3b07f9960a13ae8a9d83a8f2313b9878e00483a33",
    "approvedSha256": "f67060067b491eb530b35b27835be414b2fcb2e6a1e7aa9d8ab5553da68e4576",
    "downstreamSha256": [
      "22850f00a6f8ac7eeb0b29e3b07f9960a13ae8a9d83a8f2313b9878e00483a33",
      "936a054973ffb8e6c45daae93207a477a9a41f290a5b9d26c6d137420e499cc5"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { course360CheckoutAcknowledgementSchema } from \"../shared/course360CheckoutConsent\";\n"
      },
      {
        "start": 16,
        "end": 17,
        "before": "",
        "after": "  billingAcknowledgement: course360CheckoutAcknowledgementSchema,\n"
      },
      {
        "start": 154,
        "end": 155,
        "before": "",
        "after": "              billingConsent: {request:input.target===\"new_school\"?{target:\"package_new_school\",product:\"package\",selection:input.offer,interval:input.interval,origin:input.origin,name:input.name,email:input.email}:{target:\"package_existing_school\",product:\"package\",selection:input.offer,interval:input.interval,origin:input.origin},acknowledgement:input.billingAcknowledgement},\n"
      }
    ]
  },
  {
    "path": "server/course360LandingRendering.test.ts",
    "baselineSha256": "9139ec794891432d5f9039416d8f7fefce6d6e65dec0742d3addcb4d0b805833",
    "approvedSha256": "fbac2ffd1d7bbaf8aba45688c88b63e0eff92d6d75509ea60cc9b40bd2507689",
    "downstreamSha256": [
      "30a6d36b7059c9cabd8b5d657a1e76ecf56caff3dbc6edcf315a6e88c09d4718",
      "9139ec794891432d5f9039416d8f7fefce6d6e65dec0742d3addcb4d0b805833"
    ],
    "edits": [
      {
        "start": 266,
        "end": 267,
        "before": "",
        "after": "    mutation.mockResolvedValueOnce({type:\"free\",purchaseId:\"synthetic\",checkoutUrl:null,reviewUrl:null,state:\"paid_pending_proof\",requiresMailboxProof:true});\n"
      },
      {
        "start": 274,
        "end": 275,
        "before": "",
        "after": "    await act(async () => (host.querySelector(\"#gc-name\")!.closest(\"form\")!.querySelector(\"input[type=checkbox]\") as HTMLInputElement).click());\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchCorrectiveCommercePreservation.test.ts",
    "baselineSha256": "694706cad62edbb889e7cdfe33e8cc8c6bfc3786514ff1e45b8c07ed565013d9",
    "approvedSha256": "ae735102df28b6e18ddc5164c463653f4b4360b9a3b1c432f67ed50b00a04a16",
    "downstreamSha256": [],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { restoreCourse360LaunchContinuationSource } from \"./course360LaunchContinuationPreservation\";\n"
      },
      {
        "start": 9,
        "end": 10,
        "before": "    const current = readFileSync(record.path, \"utf8\");\n",
        "after": "    const current = restoreCourse360LaunchContinuationSource(record.path, readFileSync(record.path, \"utf8\"));\n"
      },
      {
        "start": 17,
        "end": 18,
        "before": "    const current = readFileSync(record.path, \"utf8\");\n",
        "after": "    const current = restoreCourse360LaunchContinuationSource(record.path, readFileSync(record.path, \"utf8\"));\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchOnboardingCaller.test.ts",
    "baselineSha256": "9a7ff0bf5263e0dca13cb82fbed7092b15226880aa7209bc0c7cb22322323a00",
    "approvedSha256": "5c86a5d2f324949837111af4d1d2b4763d65e6368782f513438a43c3c82c4dd0",
    "downstreamSha256": [],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { course360SyntheticAcknowledgement } from \"./course360LaunchContinuationConsentFixtures\";\n"
      },
      {
        "start": 35,
        "end": 36,
        "before": "    await expect(guest().createPlatformTrialCheckout({ name: \"Owner\", email: \"owner@example.test\", plan: plan as any, interval: \"monthly\", origin: \"https://course360.app\" })).rejects.toMatchObject({ code: \"PRECONDITION_FAILED\" });\n",
        "after": "    await expect(guest().createPlatformTrialCheckout({ name: \"Owner\", email: \"owner@example.test\", plan: plan as any, interval: \"monthly\", origin: \"https://course360.app\" , billingAcknowledgement: course360SyntheticAcknowledgement})).rejects.toMatchObject({ code: \"PRECONDITION_FAILED\" });\n"
      },
      {
        "start": 39,
        "end": 40,
        "before": "    expect(await guest().createPlatformTrialCheckout({ name: \"Owner\", email: \"OWNER@example.test\", plan, interval, origin: \"https://course360.app\" })).toEqual({ url: \"https://checkout.stripe.test/local\", billingDisclosure: { trialEligible: false, trialDays: 0, firstChargeTiming: \"at_checkout\" } });\n",
        "after": "    expect(await guest().createPlatformTrialCheckout({ name: \"Owner\", email: \"OWNER@example.test\", plan, interval, origin: \"https://course360.app\" , billingAcknowledgement: course360SyntheticAcknowledgement})).toEqual({ url: \"https://checkout.stripe.test/local\", billingDisclosure: { trialEligible: false, trialDays: 0, firstChargeTiming: \"at_checkout\" } });\n"
      },
      {
        "start": 45,
        "end": 47,
        "before": "    await expect(guest().createPlatformTrialCheckout({ name: \"Owner\", email: \"owner@example.test\", plan: \"pro\", interval: \"annual\", origin: \"https://course360.app\" })).rejects.toThrow(\"Price not found\");\n    await expect(guest().createPlatformTrialCheckout({ name: \"Owner\", email: \"owner@example.test\", plan: \"starter\", interval: \"monthly\", origin: \"https://foreign.course360.app\" })).rejects.toMatchObject({ code: \"BAD_REQUEST\" });\n",
        "after": "    await expect(guest().createPlatformTrialCheckout({ name: \"Owner\", email: \"owner@example.test\", plan: \"pro\", interval: \"annual\", origin: \"https://course360.app\" , billingAcknowledgement: course360SyntheticAcknowledgement})).rejects.toThrow(\"Price not found\");\n    await expect(guest().createPlatformTrialCheckout({ name: \"Owner\", email: \"owner@example.test\", plan: \"starter\", interval: \"monthly\", origin: \"https://foreign.course360.app\" , billingAcknowledgement: course360SyntheticAcknowledgement})).rejects.toMatchObject({ code: \"BAD_REQUEST\" });\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchPaidToolsOffers.test.tsx",
    "baselineSha256": "5df4d262d0a466fde30bd011218d3cae85134e59b683642914e55bb11baae9fa",
    "approvedSha256": "6d06a3fb6209654c32ae0cd3fec544b18da5456392223423138e5c3cc0520efc",
    "downstreamSha256": [],
    "edits": [
      {
        "start": 0,
        "end": 3,
        "before": "",
        "after": "import { fireEvent, screen } from \"@testing-library/react\";\nimport { course360ReviewSyntheticBilling } from \"./course360LaunchContinuationConsentActions\";\nimport { course360SyntheticDisclosureApi } from \"./course360LaunchContinuationConsentFixtures\";\n"
      },
      {
        "start": 9,
        "end": 10,
        "before": "vi.mock(\"@/lib/trpc\",()=>({trpc:{billing:{createStudioSingleCheckout:{useMutation:()=>({mutate:mocks.mutate,isPending:false})},createCreatorSingleCheckout:{useMutation:()=>({mutate:mocks.mutate,isPending:false})}}}}));\n",
        "after": "vi.mock(\"@/lib/trpc\",()=>({trpc:{billing:{ getCheckoutDisclosure: course360SyntheticDisclosureApi,createStudioSingleCheckout:{useMutation:()=>({mutate:mocks.mutate,mutateAsync:async(input:any)=>mocks.mutate(input),isPending:false})},createCreatorSingleCheckout:{useMutation:()=>({mutate:mocks.mutate,mutateAsync:async(input:any)=>mocks.mutate(input),isPending:false})}}}}));\n"
      },
      {
        "start": 21,
        "end": 22,
        "before": " it.each([[\"studio\",Studio],[\"creator\",Creator]] as const)(\"%s authenticated CTA uses selected Bundle rather than hard-coded Desktop\",(_app,Page)=>{mocks.user={id:1};act(()=>root.render(<Page/>));selectMode(\"bundle\");const subscribe=[...node.querySelectorAll(\"button\")].find(b=>b.textContent===\"Subscribe Now\")!;act(()=>subscribe.click());expect(mocks.mutate).toHaveBeenCalledWith({interval:\"monthly\",accessTier:\"bundle\",origin:window.location.origin});});\n",
        "after": " it.each([[\"studio\",Studio],[\"creator\",Creator]] as const)(\"%s authenticated CTA uses selected Bundle rather than hard-coded Desktop\",async(_app,Page)=>{mocks.user={id:1};act(()=>root.render(<Page/>));selectMode(\"bundle\");const subscribe=[...node.querySelectorAll(\"button\")].find(b=>b.textContent===\"Subscribe Now\")!;act(()=>subscribe.click());await course360ReviewSyntheticBilling(document.body);await act(async()=>fireEvent.click(screen.getByRole(\"button\",{name:\"Continue to reviewed app Checkout\"})));expect(mocks.mutate).toHaveBeenCalledWith({interval:\"monthly\",accessTier:\"bundle\",origin:window.location.origin,billingAcknowledgement:expect.objectContaining({version:1,accepted:true,quoteToken:expect.any(String),disclosureHash:expect.any(String)})});});\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchPaidToolsToolbar.test.tsx",
    "baselineSha256": "270f13b0c1fb22eb73f370e710cc66623593264b0dca36b1d29f80b08e8213b3",
    "approvedSha256": "865004ee1fbcea2c3f4d094f483ab83a83160ec7ef883ab130cc55028f2216fc",
    "downstreamSha256": [],
    "edits": [
      {
        "start": 10,
        "end": 11,
        "before": "vi.mock(\"@/components/ui/dialog\",()=>({Dialog:()=>null,DialogContent:()=>null,DialogFooter:()=>null,DialogHeader:()=>null,DialogTitle:()=>null}));\n",
        "after": "vi.mock(\"@/components/ui/dialog\",()=>({Dialog:()=>null,DialogContent:()=>null,DialogFooter:()=>null,DialogHeader:()=>null,DialogTitle:()=>null,DialogDescription:()=>null}));\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchRepairPreservation.test.ts",
    "baselineSha256": "08dfb093cd459357d0060b8e9b79f8fd0b662d4f54f5d4a32a7124ba0755544a",
    "approvedSha256": "f7a2371ac5512a4426e100c1eb405be513e5275e5a9a4420e6648adc6271d37a",
    "downstreamSha256": [],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { restoreCourse360LaunchContinuationSource } from \"./course360LaunchContinuationPreservation\";\n"
      },
      {
        "start": 15,
        "end": 16,
        "before": "      const current = readFileSync(entry.path, \"utf8\"), baseline = readFileSync(`${archive}/baseline/${entry.path}`, \"utf8\");\n",
        "after": "      const current = restoreCourse360LaunchContinuationSource(entry.path, readFileSync(entry.path, \"utf8\")), baseline = readFileSync(`${archive}/baseline/${entry.path}`, \"utf8\");\n"
      },
      {
        "start": 23,
        "end": 24,
        "before": "      const current = readFileSync(entry.path, \"utf8\"), fragment = entry.edits.find(edit => edit.after.length > 0)!;\n",
        "after": "      const current = restoreCourse360LaunchContinuationSource(entry.path, readFileSync(entry.path, \"utf8\")), fragment = entry.edits.find(edit => edit.after.length > 0)!;\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchSchoolCommerceLanding.test.tsx",
    "baselineSha256": "3e0ef7363a00f36caebb21066fa642e454d1ecd27a6f643ad1da5830a2c287e5",
    "approvedSha256": "d88d670a15873ef1e425152d990014ec90ef83383f18a1368cc71ffc3a21ff9a",
    "downstreamSha256": [],
    "edits": [
      {
        "start": 144,
        "end": 145,
        "before": "",
        "after": "    await act(async () => (host.querySelector(\"#gc-name\")!.closest(\"form\")!.querySelector(\"input[type=checkbox]\") as HTMLInputElement).click());\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchSchoolCommerceRouters.test.ts",
    "baselineSha256": "1e93db32f0880427ad93c2e3156af19fa52677b78857b1df3183a94631e6c256",
    "approvedSha256": "1e84ca12ba8bcd1851565a6723517cee7c64f18097b164a46c8102c7b80aa092",
    "downstreamSha256": [],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "vi.mock(\"./lib/course360LaunchAuthSecurity\", () => ({ enforceCourse360AuthLimit: vi.fn(async()=>undefined) }));\n"
      }
    ]
  },
  {
    "path": "server/course360SchoolStripeWebhook.ts",
    "baselineSha256": "ba7535aa6ccbc20d5ac407c3888b94aca9aa2404d0c61a46940f3174b42eee47",
    "approvedSha256": "86e3e51b9cec303d772c6b73d02fb2f1987f0b55bbecb7d36e3be44dac6387a2",
    "downstreamSha256": [
      "ba7535aa6ccbc20d5ac407c3888b94aca9aa2404d0c61a46940f3174b42eee47",
      "da490a4216f724098a82ac8e93934cbd9b429ea5bca1e25a01a4fdce35e380f2"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { dispatchCourse360ContinuationSchoolInbox } from \"./lib/course360LaunchContinuationInbox\";\n"
      },
      {
        "start": 14,
        "end": 15,
        "before": "  \"checkout.session.completed\", \"checkout.session.async_payment_succeeded\", \"checkout.session.async_payment_failed\",\n",
        "after": "  \"checkout.session.completed\", \"checkout.session.async_payment_succeeded\", \"checkout.session.async_payment_failed\", \"checkout.session.expired\",\n"
      },
      {
        "start": 46,
        "end": 48,
        "before": "",
        "after": "      const continuation = await dispatchCourse360ContinuationSchoolInbox({db,event,verifiedOrgId:endpoint.orgId,verifiedAccountId:verifiedAccountId!,endpointId:req.params.endpointId,verifiedLivemode:endpoint.livemode,gateway:endpoint.gateway});\n      if(continuation.handled)return res.status(200).json({received:true,state:\"completed\",duplicate:continuation.duplicate});\n"
      }
    ]
  },
  {
    "path": "server/db.ts",
    "baselineSha256": "7f659d460a5c3de3312c074eefb78ab394f1b3377e40e73eec6bba6c4397deed",
    "approvedSha256": "494f20092c134529b0a1801a9368e8c240a1e71d3bed8509444495e2a90c6eb7",
    "downstreamSha256": [
      "65b9837171bbbe7dfd4d95d876faf3fb272f5fcb110e4a44c075863d43177d5a",
      "7f659d460a5c3de3312c074eefb78ab394f1b3377e40e73eec6bba6c4397deed",
      "ddf4842a8c6a247ac65897a80e56ebfac17299db184cb4361d4cf6d93912585d"
    ],
    "edits": [
      {
        "start": 39,
        "end": 40,
        "before": "",
        "after": "import { course360LaunchContinuationDiscoverSchools, course360LaunchContinuationLockSchools } from \"./lib/course360LaunchContinuationIdentityWriters\";\n"
      },
      {
        "start": 179,
        "end": 180,
        "before": "export async function deleteUser(userId: number) {\n",
        "after": "export async function deleteUser(userId: number, authorize?: (tx: Parameters<typeof lockCourse360AuthUser>[0]) => Promise<void>) {\n"
      },
      {
        "start": 182,
        "end": 189,
        "before": "  await db.delete(users).where(eq(users.id, userId));\n",
        "after": "  await db.transaction(async tx => {\n    // Callers may lock the current actor/target set in numeric order first.\n    if (authorize) await authorize(tx);\n    await lockCourse360AuthUser(tx, userId);\n    await revokeCourse360UserSessionsInTransaction(tx, userId);\n    await tx.delete(users).where(eq(users.id, userId));\n  });\n"
      },
      {
        "start": 273,
        "end": 274,
        "before": "export async function deleteOrg(id: number) {\n",
        "after": "export async function deleteOrg(id: number, authorize?: (tx: Parameters<typeof lockCourse360AuthUser>[0]) => Promise<void>, actorId?: number) {\n"
      },
      {
        "start": 276,
        "end": 284,
        "before": "  // Remove all members first, then delete the org\n  await db.delete(orgMembers).where(eq(orgMembers.orgId, id));\n  await db.delete(organizations).where(eq(organizations.id, id));\n",
        "after": "  const identities = await course360LaunchContinuationDiscoverSchools(db, [id], actorId ? [actorId] : []);\n  await db.transaction(async tx => {\n    await course360LaunchContinuationLockSchools(tx, [id], identities);\n    if (authorize) await authorize(tx);\n    // Remove all members first, then delete the org, atomically.\n    await tx.delete(orgMembers).where(eq(orgMembers.orgId, id));\n    await tx.delete(organizations).where(eq(organizations.id, id));\n  });\n"
      },
      {
        "start": 1001,
        "end": 1002,
        "before": "export async function deleteOrgCascade(orgId: number) {\n",
        "after": "export async function deleteOrgCascade(orgId: number, authorize?: (tx: Parameters<typeof lockCourse360AuthUser>[0]) => Promise<void>, actorId?: number) {\n"
      },
      {
        "start": 1004,
        "end": 1014,
        "before": "  // Remove related rows before deleting the org\n  await db.delete(orgMembers).where(eq(orgMembers.orgId, orgId));\n  await db.delete(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId));\n  await db.delete(orgLimitOverrides).where(eq(orgLimitOverrides.orgId, orgId));\n  await db.delete(organizations).where(eq(organizations.id, orgId));\n",
        "after": "  const identities = await course360LaunchContinuationDiscoverSchools(db, [orgId], actorId ? [actorId] : []);\n  await db.transaction(async tx => {\n    await course360LaunchContinuationLockSchools(tx, [orgId], identities);\n    if (authorize) await authorize(tx);\n    // Remove related rows before deleting the org, atomically.\n    await tx.delete(orgMembers).where(eq(orgMembers.orgId, orgId));\n    await tx.delete(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId));\n    await tx.delete(orgLimitOverrides).where(eq(orgLimitOverrides.orgId, orgId));\n    await tx.delete(organizations).where(eq(organizations.id, orgId));\n  });\n"
      }
    ]
  },
  {
    "path": "server/digitalDownloadRoutes.ts",
    "baselineSha256": "c56c77a1fd32480c4bd89cfe89063682052b7bf5aeb41dafb76d50c5af264cd6",
    "approvedSha256": "5c0c71c874a73fc3026ae92dead9319fe1b29b618b41796b8f074da37dff7eb2",
    "downstreamSha256": [
      "c503bb84ba931e55ecd1cb4a84e4808498b8797b395e034bff74f9648a418268",
      "c56c77a1fd32480c4bd89cfe89063682052b7bf5aeb41dafb76d50c5af264cd6"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { course360ContinuationGuestFileDelivery } from \"./lib/course360LaunchContinuationDownloadRoute\";\n"
      },
      {
        "start": 9,
        "end": 11,
        "before": "import { digitalProductFiles, digitalProducts } from \"../drizzle/schema\";\nimport { eq } from \"drizzle-orm\";\n",
        "after": "import { digitalProductFiles, digitalProducts, users, orgMembers } from \"../drizzle/schema\";\nimport { and,eq } from \"drizzle-orm\";\n"
      },
      {
        "start": 30,
        "end": 45,
        "before": "",
        "after": "    // Preview is a CURRENT persisted administrator capability, not a browser\n    // flag or stale cookie/global-role count bypass. Legacy independent access stays.\n    if(req.query.preview === \"1\") {\n      const [actor]=await connection.select().from(users).where(eq(users.id,ctx.user!.id)).limit(1);\n      const members=await connection.select().from(orgMembers).where(and(eq(orgMembers.orgId,product.orgId),eq(orgMembers.userId,ctx.user!.id)));\n      if(!actor || members.length!==1 || !([\"site_owner\",\"site_admin\"].includes(actor.role) || [\"org_super_admin\",\"org_admin\",\"sub_admin\"].includes(members[0].role)))return res.status(403).json({error:\"Current exact-school preview administrator required.\"});\n      await requireOrgAdmin(actor.id, actor.role, product.orgId);\n    }\n    if(req.query.preview !== \"1\") {\n      const counted = await course360ContinuationGuestFileDelivery(connection, req, {orgId:product.orgId,userId:ctx.user!.id,productId:product.id,fileId:file.id});\n      if(counted.guestOnly) {\n        if(!counted.url)return res.status(403).json({error:\"Exact current guest purchase access is required.\"});\n        res.setHeader(\"Cache-Control\", \"private, no-store\");return res.redirect(302,counted.url);\n      }\n    }\n"
      }
    ]
  },
  {
    "path": "server/lib/course360CrossToolFulfillment.ts",
    "baselineSha256": "0e7d86ed9e664e1668f771af554d1bc7e8b15fbe75dd1ea83e246f02dd6afa16",
    "approvedSha256": "f6ee08ce406af7dd4f87e30cb4b1e7895ec9ee5d25975aeaefd831ef2c19bf53",
    "downstreamSha256": [
      "0e7d86ed9e664e1668f771af554d1bc7e8b15fbe75dd1ea83e246f02dd6afa16",
      "353ac01cd04356894f6c52c67589a4697649452b07be3ae49501a07a71202bf5",
      "4f4463afff392aef7ed9a475548ad2077b264f1820f8ffc4333e57df07be92e5"
    ],
    "edits": [
      {
        "start": 40,
        "end": 41,
        "before": "",
        "after": "import { course360LaunchContinuationLockIdentities } from \"./course360LaunchContinuationIdentityWriters\";\n"
      },
      {
        "start": 190,
        "end": 191,
        "before": "",
        "after": "    const newOpenId = `checkout_${randomUUID().replace(/-/g, \"\")}`;\n"
      },
      {
        "start": 194,
        "end": 195,
        "before": "        openId: `checkout_${randomUUID().replace(/-/g, \"\")}`,\n",
        "after": "        openId: newOpenId,\n"
      },
      {
        "start": 204,
        "end": 205,
        "before": "      .where(eq(users.email, email))\n",
        "after": "      .where(eq(users.openId, newOpenId))\n"
      },
      {
        "start": 208,
        "end": 211,
        "before": "",
        "after": "  user = (await course360LaunchContinuationLockIdentities(db, [user.id])).get(user.id)!;\n  if (user.email?.trim().toLowerCase() !== email) throw new Error(\"Checkout owner identity changed; authenticated reconciliation required\");\n\n"
      }
    ]
  },
  {
    "path": "server/lib/course360PaymentLedger.test.ts",
    "baselineSha256": "226d830b04eb670027bb66a6df38a65c048ef0fd9bea17f354e9997ff00647d0",
    "approvedSha256": "fea86e7352ce403e8050b8676e7439238367b39dd008fdde259991804ab331d6",
    "downstreamSha256": [
      "226d830b04eb670027bb66a6df38a65c048ef0fd9bea17f354e9997ff00647d0"
    ],
    "edits": [
      {
        "start": 56,
        "end": 57,
        "before": "      const chain: any = { from: (t: any) => { table = t; return chain; }, innerJoin: () => { joined = true; return chain; }, where: (c: any) => { condition = c; return chain; }, limit: async (n: number) => apply().slice(0, n), then: (resolve: any, reject: any) => Promise.resolve(apply()).then(resolve, reject) };\n",
        "after": "      const chain: any = { for: () => chain, from: (t: any) => { table = t; return chain; }, innerJoin: () => { joined = true; return chain; }, where: (c: any) => { condition = c; return chain; }, limit: async (n: number) => apply().slice(0, n), then: (resolve: any, reject: any) => Promise.resolve(apply()).then(resolve, reject) };\n"
      }
    ]
  },
  {
    "path": "server/lib/course360PaymentLedger.ts",
    "baselineSha256": "5ce285b50442b6297323083a935268ec5268c1cb97749fa2e79843836f2afdb0",
    "approvedSha256": "32861c34b326fd02044927eae320fdb9597389ecd61ad03b21ba4fbb28c281ae",
    "downstreamSha256": [
      "5ce285b50442b6297323083a935268ec5268c1cb97749fa2e79843836f2afdb0",
      "7a8969f7a8f23b63061be52810f5a52a6e079a81e383a1bbf79ee12fcb261c56"
    ],
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { verifyCourse360ContinuationReservationConsent, type Course360BillingConsent } from \"./course360LaunchContinuationConsentAuthority\";\n"
      },
      {
        "start": 13,
        "end": 14,
        "before": "",
        "after": "import { course360LaunchContinuationLockIdentities } from \"./course360LaunchContinuationIdentityWriters\";\n"
      },
      {
        "start": 60,
        "end": 61,
        "before": "  customerId?: string | null; trialEligible: boolean; email?: string;\n",
        "after": "  customerId?: string | null; trialEligible: boolean; email?: string; billingConsent?: Course360BillingConsent;\n"
      },
      {
        "start": 78,
        "end": 79,
        "before": "",
        "after": "    await verifyCourse360ContinuationReservationConsent(db, input, identity());\n"
      },
      {
        "start": 89,
        "end": 90,
        "before": "",
        "after": "        await verifyCourse360ContinuationReservationConsent(db, input, identity());\n"
      },
      {
        "start": 102,
        "end": 104,
        "before": "    const trial = input.trialEligible && !history;\n",
        "after": "    const consent = await verifyCourse360ContinuationReservationConsent(db, input, identity());\n    const trial = (consent ? consent.trialEligible : input.trialEligible) && !history;\n"
      },
      {
        "start": 297,
        "end": 303,
        "before": "",
        "after": "    const user = (await course360LaunchContinuationLockIdentities(db, [input.authenticatedUserId])).get(input.authenticatedUserId)!;\n    const [candidate] = await db.select().from(tables.course360PaymentOwnerClaims).where(and(eq(tables.course360PaymentOwnerClaims.id, input.claimId), eq(tables.course360PaymentOwnerClaims.userId, input.authenticatedUserId))).limit(1);\n    if (!candidate) throw new Error(\"Normal authenticated, verified account ownership required\");\n    const [school] = await db.select().from(organizations).where(and(eq(organizations.id, candidate.orgId), eq(organizations.ownerId, user.id))).for(\"update\").limit(1);\n    if (!school?.isActive) throw new Error(\"Pending claim school ownership mismatch\");\n    const [existingMember] = await db.select().from(orgMembers).where(and(eq(orgMembers.orgId, candidate.orgId), eq(orgMembers.userId, user.id))).for(\"update\").limit(1);\n"
      },
      {
        "start": 304,
        "end": 306,
        "before": "    const [claim] = await db.select().from(tables.course360PaymentOwnerClaims).where(and(eq(tables.course360PaymentOwnerClaims.id, input.claimId), eq(tables.course360PaymentOwnerClaims.userId, input.authenticatedUserId))).limit(1);\n    const [user] = await db.select().from(users).where(eq(users.id, input.authenticatedUserId)).limit(1);\n    if (!claim || !user?.emailVerified || user.email?.trim().toLowerCase() !== claim.email) throw new Error(\"Normal authenticated, verified account ownership required\");\n",
        "after": "    const [claim] = await db.select().from(tables.course360PaymentOwnerClaims).where(and(eq(tables.course360PaymentOwnerClaims.id, input.claimId), eq(tables.course360PaymentOwnerClaims.userId, user.id))).for(\"update\").limit(1);\n    if (!claim || claim.orgId !== candidate.orgId || !user.emailVerified || user.email?.trim().toLowerCase() !== claim.email) throw new Error(\"Normal authenticated, verified account ownership required\");\n"
      },
      {
        "start": 307,
        "end": 311,
        "before": "    const [school] = await db.select().from(organizations).where(and(eq(organizations.id, claim.orgId), eq(organizations.ownerId, user.id))).limit(1);\n    if (!school) throw new Error(\"Pending claim school ownership mismatch\");\n    await db.insert(orgMembers).values({ orgId: claim.orgId, userId: user.id, role: \"org_super_admin\", memberSubRole: \"basic_member\" }).onDuplicateKeyUpdate({ set: { role: \"org_super_admin\" } });\n    await db.update(tables.course360PaymentOwnerClaims).set({ state: \"claimed\", claimedAt: new Date() }).where(eq(tables.course360PaymentOwnerClaims.id, claim.id));\n",
        "after": "    // A concurrent explicit membership is retained, never upgraded by old commerce.\n    if (!existingMember) await db.insert(orgMembers).values({ orgId: claim.orgId, userId: user.id, role: \"org_super_admin\", memberSubRole: \"basic_member\" });\n    const result = await db.update(tables.course360PaymentOwnerClaims).set({ state: \"claimed\", claimedAt: new Date() }).where(and(eq(tables.course360PaymentOwnerClaims.id, claim.id), eq(tables.course360PaymentOwnerClaims.state, \"pending\")));\n    if (affected(result) !== 1) throw new Error(\"Paid-school claim changed; refresh and retry\");\n"
      }
    ]
  },
  {
    "path": "server/quizMakerRouter.ts",
    "baselineSha256": "a80b10dc49ee898115cc2aac895ae92e7dd7202a657d7ead0542102b8091e700",
    "approvedSha256": "1d1e843c84f036cddb0b10803656bef2c477325f67826b2ace4c25fd38ac6f20",
    "downstreamSha256": [
      "71ff1b1327a46020d7e7b660de4b9a97c5a934fe71da909254ab26c97ca99efa",
      "a80b10dc49ee898115cc2aac895ae92e7dd7202a657d7ead0542102b8091e700"
    ],
    "edits": [
      {
        "start": 1552,
        "end": 1554,
        "before": "        reviews.push({ questionId: String(question.id), reviewHash, existing, choices, tags, proposed: question });\n",
        "after": "        reviews.push({ questionId: String(question.id), reviewHash, existing, choices, tags, proposed: question,\n          proposedChoices: quizMakerChoicesForBank(question), proposedTarget: { folderId: input.folderId ?? null, tagIds: input.tagIds } });\n"
      }
    ]
  },
  {
    "path": "server/routers.ts",
    "baselineSha256": "6981d72a3e3d969bf3139776b0fceadacf4b0e0da9492a5748e99513324802a0",
    "approvedSha256": "02e09e0eece3ed03e1fe7835a43ce10ac9ed04c2a2268ec333ceae3c9fe32e1d",
    "downstreamSha256": [
      "16e5c4ccc0d8ecdd0af21750a22158a9397b8bb1203f2746fb88b59760279dd2",
      "6981d72a3e3d969bf3139776b0fceadacf4b0e0da9492a5748e99513324802a0",
      "f321f82e63f9f2f1669f10abae49ed8c17fa2c9db3a2582efa146f3cd34efc69"
    ],
    "edits": [
      {
        "start": 916,
        "end": 922,
        "before": "      .mutation(({ input }) => deleteUser(input.userId)),\n",
        "after": "      .mutation(({ input, ctx }) => deleteUser(input.userId, async tx => {\n        const locked = await course360LaunchCorrectiveLockUsers(tx,[ctx.user.id,input.userId]);\n        const actor=locked.get(ctx.user.id)!;\n        if(actor.role!==\"site_owner\")throw new TRPCError({code:\"FORBIDDEN\",message:\"Current site owner authority required.\"});\n        course360LaunchTenantOwnerGuard(actor,locked.get(input.userId)!.role);\n      })),\n"
      },
      {
        "start": 1744,
        "end": 1751,
        "before": "      .mutation(async ({ input }) => {\n        await deleteOrg(input.id);\n",
        "after": "      .mutation(async ({ input, ctx }) => {\n        await deleteOrg(input.id, async tx => {\n          const [actor]=await tx.select().from(users).where(eq(users.id,ctx.user.id)).limit(1);\n          if(!actor || !course360LaunchTenantPlatform(actor.role))throw new TRPCError({code:\"FORBIDDEN\",message:\"Current platform administrator authority required.\"});\n          const [school]=await tx.select().from(organizations).where(eq(organizations.id,input.id)).limit(1);\n          if(school){const [owner]=await tx.select().from(users).where(eq(users.id,school.ownerId)).limit(1);if(owner)course360LaunchTenantOwnerGuard(actor,owner.role);}\n        }, ctx.user.id);\n"
      },
      {
        "start": 3814,
        "end": 3820,
        "before": "      .mutation(({ input }) => deleteUser(input.userId)),\n",
        "after": "      .mutation(({ input, ctx }) => deleteUser(input.userId, async tx => {\n        const locked = await course360LaunchCorrectiveLockUsers(tx,[ctx.user.id,input.userId]);\n        const actor=locked.get(ctx.user.id)!;\n        if(actor.role!==\"site_owner\")throw new TRPCError({code:\"FORBIDDEN\",message:\"Current site owner authority required.\"});\n        course360LaunchTenantOwnerGuard(actor,locked.get(input.userId)!.role);\n      })),\n"
      },
      {
        "start": 4145,
        "end": 4151,
        "before": "      .mutation(({ input }) => deleteOrgCascade(input.orgId)),\n",
        "after": "      .mutation(({ input, ctx }) => deleteOrgCascade(input.orgId, async tx => {\n        const [actor]=await tx.select().from(users).where(eq(users.id,ctx.user.id)).limit(1);\n        if(!actor || !course360LaunchTenantPlatform(actor.role))throw new TRPCError({code:\"FORBIDDEN\",message:\"Current platform administrator authority required.\"});\n        const [school]=await tx.select().from(organizations).where(eq(organizations.id,input.orgId)).limit(1);\n        if(school){const [owner]=await tx.select().from(users).where(eq(users.id,school.ownerId)).limit(1);if(owner)course360LaunchTenantOwnerGuard(actor,owner.role);}\n      }, ctx.user.id)),\n"
      }
    ]
  },
  {
    "path": "server/routers/downloadsRouter.ts",
    "baselineSha256": "4e68ffb30c75ef29b347d50e07f245f7f9b163b9547626331c849680336c1e98",
    "approvedSha256": "5cf3add1881e98fc25c3778cbf6dde17d64a5a478a748562786423c7144787be",
    "downstreamSha256": [
      "3d41d2bb53ae06f5e34000ea2e4f5ddb507e9c07ac72950a6815cf64dab90516",
      "4e68ffb30c75ef29b347d50e07f245f7f9b163b9547626331c849680336c1e98",
      "a5d0dcd0aecc6b64af3c9531a2cec2c3be4ba1f0445c89e65aa9abd3eb7f16ec"
    ],
    "edits": [
      {
        "start": 3,
        "end": 6,
        "before": "import { course360LaunchCorrectiveDownloadCheckout, course360LaunchCorrectiveDigitalBundleCheckout } from \"../lib/course360LaunchCorrectiveCommerce\";\n",
        "after": "import { course360LaunchCorrectiveDownloadCheckout } from \"../lib/course360LaunchCorrectiveCommerce\";\nimport { createCourse360DigitalBundleCheckout } from \"../lib/course360LaunchContinuationDigitalBundleCheckout\";\nimport { hasCourse360DigitalBundleAuthority } from \"../lib/course360LaunchContinuationDigitalBundleAuthority\";\n"
      },
      {
        "start": 278,
        "end": 279,
        "before": "    .input(z.object({ bundleId: z.number() }))\n",
        "after": "    .input(z.object({ bundleId: z.number().int().positive(), affiliateCode: z.string().max(128).regex(/^[A-Za-z0-9_-]+$/).optional(), promoCode: z.string().max(255).optional() }))\n"
      },
      {
        "start": 280,
        "end": 281,
        "before": "      return course360LaunchCorrectiveDigitalBundleCheckout(ctx, input);\n",
        "after": "      return createCourse360DigitalBundleCheckout(ctx, input);\n"
      },
      {
        "start": 335,
        "end": 339,
        "before": "      const [purchase] = await db.select().from(digitalBundlePurchases)\n        .where(and(\n          eq(digitalBundlePurchases.userId, ctx.user.id),\n          eq(digitalBundlePurchases.bundleId, input.bundleId),\n        )).limit(1);\n      return { purchased: !!purchase };\n",
        "after": "      const [bundle] = await db.select().from(digitalBundles).where(eq(digitalBundles.id, input.bundleId)).limit(1);\n      if (!bundle?.orgId) return { purchased: false };\n      await requireCourse360LaunchSchoolCommerceLearner(db, ctx, bundle.orgId);\n      return { purchased: await hasCourse360DigitalBundleAuthority(db, { orgId: bundle.orgId, userId: ctx.user.id, bundleId: bundle.id }) };\n"
      }
    ]
  },
  {
    "path": "server/routers/lmsCheckoutRouter.ts",
    "baselineSha256": "c875a16107841eedc9fa50edbb2a7186cedf9f466187f18ad1c6f67c279cc011",
    "approvedSha256": "4fd0bad19b586246f2e3a37c0a785ebb7a139d056a52c8fb331a12b299f54bf7",
    "downstreamSha256": [
      "5f800818849fca0d796578471e62ae0fe5c56a32b749f1d701b47832471bfed0",
      "c875a16107841eedc9fa50edbb2a7186cedf9f466187f18ad1c6f67c279cc011"
    ],
    "edits": [
      {
        "start": 62,
        "end": 63,
        "before": "",
        "after": "import { course360GuestProcedures, guestCheckoutProcedure } from \"../lib/course360LaunchContinuationGuestProcedures\";\n"
      },
      {
        "start": 501,
        "end": 502,
        "before": "",
        "after": "  ...course360GuestProcedures,\n"
      },
      {
        "start": 507,
        "end": 509,
        "before": "    .input(z.object({ courseSlug: z.string().min(1), name: z.string().min(1), email: z.string().email(), pricingOptionId: z.number().int().positive().optional(), orderBumpId: z.number().int().positive().optional(), promoCode: z.string().optional(), origin: z.string() }))\n    .mutation(async ({ input, ctx }) => {\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"School checkout is temporarily unavailable.\" });\n      const content = await resolveContentBySlug(db, \"course\", input.courseSlug);\n      if (!content?.isAvailable) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Course not available.\" });\n      await assertCourse360LaunchSchoolCommerceHost(db, ctx.req, content.orgId);\n      throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Guest checkout needs a secure payment-to-email-proof recovery link. No account or payment has been created. You can sign in to purchase, or contact the school owner for checkout-first assistance.\" });\n    }),\n  /** Create a Stripe Checkout Session for any content type.\n   *  Supports: seat count (team pricing), order bump add-ons (multi-line-item).\n   */\n",
        "after": "    .input(z.object({ courseSlug: z.string().min(1), name: z.string().min(1), email: z.string().email(), pricingOptionId: z.number().int().positive().optional(), orderBumpId: z.number().int().positive().optional(), promoCode: z.string().optional(), origin: z.string(), termsAccepted: z.boolean().optional() }))\n    .mutation(async ({ input, ctx }) => guestCheckoutProcedure({ contentType: \"course\", slug: input.courseSlug, name: input.name, email: input.email, pricingOptionId: input.pricingOptionId, selectedBumpIds: input.orderBumpId ? [input.orderBumpId] : [], promoCode: input.promoCode, origin: input.origin, termsAccepted: input.termsAccepted === true }, ctx.req)),\n"
      },
      {
        "start": 1029,
        "end": 1042,
        "before": "",
        "after": "\n/** Retained pre-continuation guest denial; never mounted or used as fallback. */\nasync function course360ContinuationRetainedGuestDenial({ input, ctx }: { input: { courseSlug: string }; ctx: any }) {\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"School checkout is temporarily unavailable.\" });\n      const content = await resolveContentBySlug(db, \"course\", input.courseSlug);\n      if (!content?.isAvailable) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Course not available.\" });\n      await assertCourse360LaunchSchoolCommerceHost(db, ctx.req, content.orgId);\n      throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Guest checkout needs a secure payment-to-email-proof recovery link. No account or payment has been created. You can sign in to purchase, or contact the school owner for checkout-first assistance.\" });\n}\n  /** Create a Stripe Checkout Session for any content type.\n   *  Supports: seat count (team pricing), order bump add-ons (multi-line-item).\n   */\n"
      }
    ]
  },
  {
    "path": "server/routers/orgMergeRouter.ts",
    "baselineSha256": "86577dc3ee14b71c53f4a8b034ad159a7bde74889b645e0320401269ff6f6825",
    "approvedSha256": "30dcecdff81d1a4bafb039f618694f3333feac924b309c846b4274d11c7f941c",
    "downstreamSha256": [
      "86577dc3ee14b71c53f4a8b034ad159a7bde74889b645e0320401269ff6f6825"
    ],
    "edits": [
      {
        "start": 22,
        "end": 23,
        "before": "",
        "after": "import { course360LaunchContinuationDiscoverSchools, course360LaunchContinuationLockSchools, course360LaunchContinuationPlatformSchoolWriter } from \"../lib/course360LaunchContinuationIdentityWriters\";\n"
      },
      {
        "start": 275,
        "end": 277,
        "before": "",
        "after": "      const identityIds = await course360LaunchContinuationDiscoverSchools(db, [input.sourceOrgId, input.targetOrgId], [ctx.user.id]);\n\n"
      },
      {
        "start": 294,
        "end": 302,
        "before": "",
        "after": "        return await db.transaction(async tx => {\n        const db = tx;\n        const boundary = await course360LaunchContinuationLockSchools(tx, [input.sourceOrgId, input.targetOrgId], identityIds);\n        const actor = boundary.locked.get(ctx.user.id)!;\n        course360LaunchContinuationPlatformSchoolWriter(actor, boundary.locked.values());\n        const sourceOrg = boundary.schools.get(input.sourceOrgId)!;\n        const targetOrg = boundary.schools.get(input.targetOrgId)!;\n        if (!sourceOrg.isActive || !targetOrg.isActive || sourceOrg.name !== input.confirmSourceOrgName) throw new TRPCError({ code: \"CONFLICT\", message: \"Current active organizations/confirmation changed; refresh merge preview\" });\n"
      },
      {
        "start": 320,
        "end": 321,
        "before": "",
        "after": "            targetMemberUserIds.add(member.userId);\n"
      },
      {
        "start": 344,
        "end": 347,
        "before": "          } catch {\n            // Table may not exist \u2014 skip silently\n",
        "after": "          } catch (error) {\n            if ((error as { code?: string }).code !== \"ER_NO_SUCH_TABLE\") throw error;\n            // Optional legacy table is absent; never suppress a mutation failure.\n"
      },
      {
        "start": 368,
        "end": 369,
        "before": "                sql.raw(`UPDATE \\`${table}\\` SET slug = '${newSlug}' WHERE id = ${row.id}`)\n",
        "after": "                sql`UPDATE ${sql.raw(`\\`${table}\\``)} SET slug = ${newSlug} WHERE id = ${row.id}`\n"
      },
      {
        "start": 381,
        "end": 384,
        "before": "          } catch {\n            // Table may not exist \u2014 skip silently\n",
        "after": "          } catch (error) {\n            if ((error as { code?: string }).code !== \"ER_NO_SUCH_TABLE\") throw error;\n            // Optional legacy table is absent; never suppress a mutation failure.\n"
      },
      {
        "start": 390,
        "end": 396,
        "before": "          try {\n            await db.insert(orgMembers).values({\n              orgId: input.targetOrgId,\n              userId: sourceOrg.ownerId,\n              role: \"org_admin\",\n              invitedBy: ctx.user.id,\n            });\n          } catch {\n            // May already exist after step 1\n          }\n",
        "after": "          await db.insert(orgMembers).values({\n            orgId: input.targetOrgId,\n            userId: sourceOrg.ownerId,\n            role: \"org_admin\",\n            invitedBy: actor.id,\n          });\n"
      },
      {
        "start": 434,
        "end": 435,
        "before": "",
        "after": "        });\n"
      }
    ]
  },
  {
    "path": "server/routers/platformImportRouter.ts",
    "baselineSha256": "7db6ab8fa64cdf11aa7e628ddc5aa449306a3c360fef610a0e261b649cb98fd4",
    "approvedSha256": "a50b22695b2860d159b370fd7858210e8bec8c6f10d62e84b2c538713104252a",
    "downstreamSha256": [
      "7db6ab8fa64cdf11aa7e628ddc5aa449306a3c360fef610a0e261b649cb98fd4"
    ],
    "edits": [
      {
        "start": 30,
        "end": 32,
        "before": "",
        "after": "import { course360LaunchContinuationImportUser, course360LaunchContinuationImportLookup } from \"../lib/course360LaunchContinuationIdentityWriters\";\nimport { course360LaunchCorrectiveLockUsers, course360LaunchCorrectiveSchoolAuthority } from \"../lib/course360LaunchCorrectiveSecurity\";\n"
      },
      {
        "start": 50,
        "end": 58,
        "before": "",
        "after": "}\n\nasync function assertCurrentImportAuthority(actorId: number, orgId: number) {\n  const db = await requireDb();\n  await db.transaction(async tx => {\n    const actor = (await course360LaunchCorrectiveLockUsers(tx, [actorId])).get(actorId)!;\n    await course360LaunchCorrectiveSchoolAuthority(tx, actor, orgId, actorId);\n  });\n"
      },
      {
        "start": 179,
        "end": 180,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 210,
        "end": 211,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 249,
        "end": 250,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 264,
        "end": 265,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 287,
        "end": 289,
        "before": "            // Upsert user by email\n            const [existing] = await db\n              .select({ id: users.id })\n              .from(users)\n              .where(eq(users.email, email))\n              .limit(1);\n\n            let userId: number;\n            if (existing) {\n              userId = existing.id;\n              skipped++;\n            } else {\n              const openId = `thinkific_${tu.id}_${Date.now()}`;\n              const result = await db.insert(users).values({\n                openId,\n                name: fullName,\n                email,\n                loginMethod: \"thinkific_import\",\n                role: \"member\",\n                emailVerified: true,\n              });\n              userId = (result as unknown as { insertId: number }).insertId;\n              imported++;\n            }\n\n            // Ensure org membership\n            const [existingMember] = await db\n              .select({ id: orgMembers.id })\n              .from(orgMembers)\n              .where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, userId)))\n              .limit(1);\n\n            if (!existingMember) {\n              await db.insert(orgMembers).values({\n                orgId: input.orgId,\n                userId,\n                role: \"member\",\n              });\n            }\n",
        "after": "            const result = await course360LaunchContinuationImportUser(db, { actorId: ctx.user.id, orgId: input.orgId, provider: \"thinkific\", externalId: tu.id, email, name: fullName });\n            if (result.created) imported++; else skipped++;\n"
      },
      {
        "start": 314,
        "end": 315,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 416,
        "end": 417,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 447,
        "end": 448,
        "before": "                const [localUser] = await db\n                  .select({ id: users.id })\n                  .from(users)\n                  .where(sql`openId LIKE ${`thinkific_${enr.user_id}_%`}`)\n                  .limit(1);\n",
        "after": "                const { user: localUser } = await course360LaunchContinuationImportLookup(db, \"thinkific\", input.orgId, enr.user_id);\n"
      },
      {
        "start": 495,
        "end": 496,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 525,
        "end": 526,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 563,
        "end": 564,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 578,
        "end": 579,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 600,
        "end": 602,
        "before": "            const [existing] = await db\n              .select({ id: users.id })\n              .from(users)\n              .where(eq(users.email, email))\n              .limit(1);\n\n            let userId: number;\n            if (existing) {\n              userId = existing.id;\n              skipped++;\n            } else {\n              const openId = `teachable_${tu.id}_${Date.now()}`;\n              const result = await db.insert(users).values({\n                openId,\n                name: tu.name || email,\n                email,\n                loginMethod: \"teachable_import\",\n                role: \"member\",\n                emailVerified: true,\n              });\n              userId = (result as unknown as { insertId: number }).insertId;\n              imported++;\n            }\n\n            const [existingMember] = await db\n              .select({ id: orgMembers.id })\n              .from(orgMembers)\n              .where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, userId)))\n              .limit(1);\n\n            if (!existingMember) {\n              await db.insert(orgMembers).values({\n                orgId: input.orgId,\n                userId,\n                role: \"member\",\n              });\n            }\n",
        "after": "            const result = await course360LaunchContinuationImportUser(db, { actorId: ctx.user.id, orgId: input.orgId, provider: \"teachable\", externalId: tu.id, email, name: tu.name || email });\n            if (result.created) imported++; else skipped++;\n"
      },
      {
        "start": 626,
        "end": 627,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 723,
        "end": 724,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 743,
        "end": 744,
        "before": "            const [localUser] = await db\n              .select({ id: users.id })\n              .from(users)\n              .where(sql`openId LIKE ${`teachable_${enr.user_id}_%`}`)\n              .limit(1);\n",
        "after": "            const { user: localUser } = await course360LaunchContinuationImportLookup(db, \"teachable\", input.orgId, enr.user_id);\n"
      },
      {
        "start": 797,
        "end": 798,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 827,
        "end": 828,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 869,
        "end": 870,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 884,
        "end": 885,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 907,
        "end": 909,
        "before": "            const [existing] = await db\n              .select({ id: users.id })\n              .from(users)\n              .where(eq(users.email, email))\n              .limit(1);\n\n            let userId: number;\n            if (existing) {\n              userId = existing.id;\n              skipped++;\n            } else {\n              const openId = `kajabi_${member.id}_${Date.now()}`;\n              const result = await db.insert(users).values({\n                openId,\n                name: fullName,\n                email,\n                loginMethod: \"kajabi_import\",\n                role: \"member\",\n                emailVerified: true,\n              });\n              userId = (result as unknown as { insertId: number }).insertId;\n              imported++;\n            }\n\n            const [existingMember] = await db\n              .select({ id: orgMembers.id })\n              .from(orgMembers)\n              .where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, userId)))\n              .limit(1);\n\n            if (!existingMember) {\n              await db.insert(orgMembers).values({\n                orgId: input.orgId,\n                userId,\n                role: \"member\",\n              });\n            }\n",
        "after": "            const result = await course360LaunchContinuationImportUser(db, { actorId: ctx.user.id, orgId: input.orgId, provider: \"kajabi\", externalId: member.id, email, name: fullName });\n            if (result.created) imported++; else skipped++;\n"
      },
      {
        "start": 931,
        "end": 932,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 1001,
        "end": 1002,
        "before": "",
        "after": "        await assertCurrentImportAuthority(ctx.user.id, input.orgId);\n"
      },
      {
        "start": 1024,
        "end": 1025,
        "before": "            const [localUser] = await db\n              .select({ id: users.id, email: users.email })\n              .from(users)\n              .where(sql`${users.openId} LIKE ${`kajabi_${membership.member_id}_%`}`)\n              .limit(1);\n",
        "after": "            const { user: localUser } = await course360LaunchContinuationImportLookup(db, \"kajabi\", input.orgId, membership.member_id);\n"
      }
    ]
  },
  {
    "path": "server/stripeRouter.ts",
    "baselineSha256": "07d96c40b1f0ea244aba97446f0246c8448207f559282a274b8fec508fd18d60",
    "approvedSha256": "bce0f317c6a11ef3f11a5d928d7ab1b65f411b66148bdcbef5e26fa7350ac58d",
    "downstreamSha256": [
      "037b1acccb75ff9d01449197d61fc5b23c5ced6296fa10d5dc15b25278734e57",
      "07d96c40b1f0ea244aba97446f0246c8448207f559282a274b8fec508fd18d60"
    ],
    "edits": [
      {
        "start": 0,
        "end": 5,
        "before": "",
        "after": "import { users } from \"../drizzle/schema\";\nimport { runCourse360ContinuationGuestJobs } from \"./lib/course360LaunchContinuationInbox\";\nimport { course360CheckoutAcknowledgementSchema, course360CheckoutDisclosureRequestSchema } from \"../shared/course360CheckoutConsent\";\nimport { course360ContinuationConsentService, resolveCourse360ContinuationConsentAuthority } from \"./lib/course360LaunchContinuationConsentAuthority\";\nimport { getCourse360PaymentDb, getCourse360PaymentVerifiedIdentity } from \"./lib/course360PaymentLedger\";\n"
      },
      {
        "start": 42,
        "end": 42,
        "before": "import { getCourse360PaymentDb } from \"./lib/course360PaymentLedger\";\n",
        "after": ""
      },
      {
        "start": 45,
        "end": 46,
        "before": "",
        "after": "import { course360LaunchContinuationLeaveSchool } from \"./lib/course360LaunchContinuationIdentityWriters\";\n"
      },
      {
        "start": 291,
        "end": 298,
        "before": "",
        "after": "  retryCourse360GuestJobs: protectedProcedure.input(z.object({limit:z.number().int().min(1).max(20).default(20)})).mutation(async({ctx,input})=>{\n    const db=await getDb();if(!db)throw new TRPCError({code:\"PRECONDITION_FAILED\",message:\"Guest recovery is unavailable.\"});\n    await db.transaction(async tx=>{const [actor]=await tx.select().from(users).where(eq(users.id,ctx.user.id)).for(\"update\").limit(1);if(!actor || ![\"site_owner\",\"site_admin\"].includes(actor.role))throw new TRPCError({code:\"FORBIDDEN\",message:\"Current platform support authority required.\"});});\n    const result=await runCourse360ContinuationGuestJobs(db,undefined,input.limit);\n    return {attempted:result.length,completed:result.filter(job=>job.completed).length};\n  }),\n  getCheckoutDisclosure: publicProcedure.input(course360CheckoutDisclosureRequestSchema).mutation(async ({ctx,input}) => course360ContinuationConsentService().issue(input, await resolveCourse360ContinuationConsentAuthority(await getCourse360PaymentDb(), input, getCourse360PaymentVerifiedIdentity(), ctx.user?.id))),\n"
      },
      {
        "start": 327,
        "end": 328,
        "before": "",
        "after": "        billingAcknowledgement: course360CheckoutAcknowledgementSchema,\n"
      },
      {
        "start": 355,
        "end": 356,
        "before": "      const session = await createCourse360PaymentCheckout({ orgId: null, userId: null, product: \"signup\", selection: input.plan, interval: input.interval, email, trialEligible: true, params: {\n",
        "after": "      const session = await createCourse360PaymentCheckout({ orgId: null, userId: null, product: \"signup\", selection: input.plan, interval: input.interval, email, trialEligible: true, billingConsent: {request: {target:\"new_school\",product:\"platform\",selection:input.plan,interval:input.interval,origin:input.origin,name:input.name,email:input.email,...(input.blueprintInstallToken?{blueprintInstallToken:input.blueprintInstallToken}:{})},acknowledgement:input.billingAcknowledgement}, params: {\n"
      },
      {
        "start": 507,
        "end": 508,
        "before": "",
        "after": "        billingAcknowledgement: course360CheckoutAcknowledgementSchema,\n"
      },
      {
        "start": 565,
        "end": 566,
        "before": "",
        "after": "          billingConsent: {request:{target:\"school\",product:\"platform\",selection:input.plan,interval:input.interval,origin:input.origin},acknowledgement:input.billingAcknowledgement},\n"
      },
      {
        "start": 895,
        "end": 896,
        "before": "      const { orgMembers } = await import(\"../drizzle/schema\");\n      const { eq, and } = await import(\"drizzle-orm\");\n      // Verify the user is actually a member (not an admin \u2014 admins cannot self-remove)\n      const [membership] = await db\n        .select()\n        .from(orgMembers)\n        .where(\n          and(\n            eq(orgMembers.orgId, input.orgId),\n            eq(orgMembers.userId, ctx.user.id)\n          )\n        )\n        .limit(1);\n      if (!membership) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Membership not found\" });\n      if ([\"org_super_admin\", \"org_admin\"].includes(membership.role)) {\n        throw new TRPCError({ code: \"FORBIDDEN\", message: \"Org admins cannot self-remove. Transfer ownership first.\" });\n      }\n      await db\n        .delete(orgMembers)\n        .where(\n          and(\n            eq(orgMembers.orgId, input.orgId),\n            eq(orgMembers.userId, ctx.user.id)\n          )\n        );\n",
        "after": "      await db.transaction(tx => course360LaunchContinuationLeaveSchool(tx, ctx.user.id, input.orgId));\n"
      },
      {
        "start": 1174,
        "end": 1175,
        "before": "",
        "after": "        billingAcknowledgement: course360CheckoutAcknowledgementSchema,\n"
      },
      {
        "start": 1189,
        "end": 1190,
        "before": "      const session = await createCourse360PaymentCheckout({ orgId: orgCtx.orgId, userId: ctx.user.id, product: \"studio\", selection: input.tier, interval: input.interval, trialEligible: await course360PaymentAppTrialEligible(ctx.user.id, \"studio\"), params: {\n",
        "after": "      const session = await createCourse360PaymentCheckout({ orgId: orgCtx.orgId, userId: ctx.user.id, product: \"studio\", selection: input.tier, interval: input.interval, trialEligible: await course360PaymentAppTrialEligible(ctx.user.id, \"studio\"), billingConsent: {request:{target:\"standalone\",product:\"studio\",selection:input.tier,interval:input.interval,origin:input.origin},acknowledgement:input.billingAcknowledgement}, params: {\n"
      },
      {
        "start": 1362,
        "end": 1363,
        "before": "",
        "after": "        billingAcknowledgement: course360CheckoutAcknowledgementSchema,\n"
      },
      {
        "start": 1377,
        "end": 1378,
        "before": "      const session = await createCourse360PaymentCheckout({ orgId: orgCtx.orgId, userId: ctx.user.id, product: \"creator\", selection: input.accessTier, interval: input.interval, trialEligible: await course360PaymentAppTrialEligible(ctx.user.id, \"creator\"), params: {\n",
        "after": "      const session = await createCourse360PaymentCheckout({ orgId: orgCtx.orgId, userId: ctx.user.id, product: \"creator\", selection: input.accessTier, interval: input.interval, trialEligible: await course360PaymentAppTrialEligible(ctx.user.id, \"creator\"), billingConsent: {request:{target:\"standalone\",product:\"creator\",selection:input.accessTier,interval:input.interval,origin:input.origin},acknowledgement:input.billingAcknowledgement}, params: {\n"
      },
      {
        "start": 1416,
        "end": 1417,
        "before": "",
        "after": "        billingAcknowledgement: course360CheckoutAcknowledgementSchema,\n"
      },
      {
        "start": 1431,
        "end": 1432,
        "before": "      const session = await createCourse360PaymentCheckout({ orgId: orgCtx.orgId, userId: ctx.user.id, product: \"studio\", selection: input.accessTier, interval: input.interval, trialEligible: await course360PaymentAppTrialEligible(ctx.user.id, \"studio\"), params: {\n",
        "after": "      const session = await createCourse360PaymentCheckout({ orgId: orgCtx.orgId, userId: ctx.user.id, product: \"studio\", selection: input.accessTier, interval: input.interval, trialEligible: await course360PaymentAppTrialEligible(ctx.user.id, \"studio\"), billingConsent: {request:{target:\"standalone\",product:\"studio\",selection:input.accessTier,interval:input.interval,origin:input.origin},acknowledgement:input.billingAcknowledgement}, params: {\n"
      },
      {
        "start": 1470,
        "end": 1471,
        "before": "",
        "after": "        billingAcknowledgement: course360CheckoutAcknowledgementSchema,\n"
      },
      {
        "start": 1485,
        "end": 1486,
        "before": "      const session = await createCourse360PaymentCheckout({ orgId: orgCtx.orgId, userId: ctx.user.id, product: \"quiz_creator\", selection: input.accessTier, interval: input.interval, trialEligible: await course360PaymentAppTrialEligible(ctx.user.id, \"quiz_creator\"), params: {\n",
        "after": "      const session = await createCourse360PaymentCheckout({ orgId: orgCtx.orgId, userId: ctx.user.id, product: \"quiz_creator\", selection: input.accessTier, interval: input.interval, trialEligible: await course360PaymentAppTrialEligible(ctx.user.id, \"quiz_creator\"), billingConsent: {request:{target:\"standalone\",product:\"quiz_creator\",selection:input.accessTier,interval:input.interval,origin:input.origin},acknowledgement:input.billingAcknowledgement}, params: {\n"
      }
    ]
  },
  {
    "path": "server/stripeWebhookRoutes.ts",
    "baselineSha256": "246fe18a181d5611e7fad775ab3113e5ea03184be8c127208233372451fdc49d",
    "approvedSha256": "bf3f2aa09167b2790e25829bd2836104e59adf77c504fab3ebb71d29557d9a87",
    "downstreamSha256": [
      "246fe18a181d5611e7fad775ab3113e5ea03184be8c127208233372451fdc49d",
      "281ae609d1547f5e8e94a04386e138b448a4b3399700c36d84fa4262136952eb",
      "5c1a3a4e29a2745b127f1119358c1d0f5465333d132d13391faf673bfa346cb4"
    ],
    "edits": [
      {
        "start": 15,
        "end": 16,
        "before": "",
        "after": "import { course360LaunchContinuationLockIdentities } from \"./lib/course360LaunchContinuationIdentityWriters\";\n"
      },
      {
        "start": 398,
        "end": 399,
        "before": "",
        "after": "      const newOpenId = `checkout_${randomUUID().replace(/-/g, \"\")}`;\n"
      },
      {
        "start": 400,
        "end": 401,
        "before": "        openId: `checkout_${randomUUID().replace(/-/g, \"\")}`,\n",
        "after": "        openId: newOpenId,\n"
      },
      {
        "start": 409,
        "end": 410,
        "before": "      [user] = await tx.select().from(users).where(eq(users.email, email)).limit(1);\n",
        "after": "      [user] = await tx.select().from(users).where(eq(users.openId, newOpenId)).limit(1);\n"
      },
      {
        "start": 412,
        "end": 415,
        "before": "",
        "after": "\n    user = (await course360LaunchContinuationLockIdentities(tx, [user.id])).get(user.id)!;\n    if (user.email?.trim().toLowerCase() !== email) throw new Error(\"Checkout owner identity changed; authenticated reconciliation required\");\n"
      }
    ]
  },
  {
    "path": "todo.md",
    "baselineSha256": "a694968a42ca9be5d5bde7a792ab5a2ab361c9db4f715a9daaccd1a611f5f20f",
    "approvedSha256": "ccf40f8b2dad49630213c65f0db1faf64b982598a0051fed19565c6579cacc18",
    "downstreamSha256": [
      "a694968a42ca9be5d5bde7a792ab5a2ab361c9db4f715a9daaccd1a611f5f20f"
    ],
    "edits": [
      {
        "start": 6152,
        "end": 6166,
        "before": "",
        "after": "\n\n## Course360\u2122 bounded launch continuation \u2014 2026-11-28 (offline source evidence only)\n\nThese additive entries do not change the status of any inherited historical task or certify deployed/customer/provider journeys.\n\n- [x] Mount four guest recipient Checkout/review/pending/count-bound delivery pages at the actual root/school/custom-host router boundary; preserve existing content, offering controls and tenant constraints.\n- [x] Wire actual raw-signature school ingress to new-family durable Inbox transaction with guest/digital-bundle dispatch and after-commit proof jobs; retain rollback/replay behavior and current protected merchant binding. Operations scheduling and extra 0115 schema parity remain separate gates.\n- [x] Require actual fresh explicit server-disclosed billing acknowledgement on platform school/signup/package/standalone Checkout producers; recheck current identity/school/member/account/mode/catalog/trial history/reservation terms within durable reservation before writes/provider Checkout.\n- [x] Route guest-only generic file delivery through exact immutable guest purchase download counts and current recipient/source authority, without stripping independent eligible manual/legacy grants or permitting preview-query/stale-role bypass.\n- [x] Add same-transaction current actor/protected-owner authorization callbacks to four actual main-router deletion callers; retain identity-first numeric lock participation and synthetic no-live-deletion validation.\n- [x] Add actual Question Bank old/proposed review and deliberate exact-snapshot merge approvals while preserving default nonoverwrite and cancellation/draft protection.\n- [ ] Certify real MySQL/provider/mail/storage/root-school-custom-domain/deployed acceptance, routine durable retries/restore/rollback and complete retained unsupported guest offer adapters; no offering exclusion approved.\n- [ ] Await owner answers for Studio same-origin recording, abandoned-first-trial eligibility and refund/dispute entitlement policy; leave all three unchanged.\n"
      }
    ]
  }
] as const;
export function restoreCourse360LaunchContinuationSource(path:string,source:string):string {
 source=restoreCourse360LaunchReviewFixSource(path,source);
 const record=COURSE360_CONTINUATION_INVERSES.find(item=>item.path===path);
 if(!record)return source;
 const current=hash(source);
 if(current===record.baselineSha256 || (record.downstreamSha256 as readonly string[]).includes(current))return source;
 if(current!==record.approvedSha256)throw new Error(`Unexpected continuation source bytes: ${path}`);
 const lines=source.match(/[^\n]*\n|[^\n]+$/g)??[];
 for(const edit of [...record.edits].reverse()) {
  if(lines.slice(edit.start,edit.end).join("")!==edit.after)throw new Error(`Unexpected continuation fragment: ${path}`);
  lines.splice(edit.start,edit.end-edit.start,...(edit.before.match(/[^\n]*\n|[^\n]+$/g)??[]));
 }
 const restored=lines.join("");
 if(hash(restored)!==record.baselineSha256)throw new Error(`Continuation baseline mismatch: ${path}`);
 return restored;
}
