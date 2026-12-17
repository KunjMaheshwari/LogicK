"use client";

import Image from "next/image";
import Link from "next/link";
import { dark } from "@clerk/themes";
import { PricingTable } from "@clerk/nextjs";
import { CheckIcon } from "lucide-react";
import { useCurrentTheme } from "@/hooks/use-current-theme";
import { Button } from "@/components/ui/button";

const PLANS = [
  {
    name: "Free",
    price: "$0",
    period: "/month",
    description: "Explore LogicK and prototype Next.js apps in cloud sandboxes.",
    features: [
      "10 AI generations per month",
      "Isolated E2B Next.js 16 sandboxes",
      "Live preview & syntax-highlighted code explorer",
      "Full conversation & fragment history",
    ],
    cta: "Start building",
    href: "/",
    highlighted: false,
  },
  {
    name: "Pro",
    price: "$20",
    period: "/month",
    description: "For builders shipping production interfaces and iterating daily.",
    features: [
      "100 AI generations per month",
      "Priority background agent execution",
      "Full multi-file code generation & iteration",
      "Unlimited saved projects & fragments",
    ],
    cta: "Upgrade via Clerk Billing",
    href: "/sign-up",
    highlighted: true,
  },
];

export default function PricingPage() {
  const currentTheme = useCurrentTheme();
  const billingEnabled = process.env.NEXT_PUBLIC_ENABLE_BILLING === "true";

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col items-center px-4 py-16 sm:px-6 md:py-24">
      <div className="flex flex-col items-center text-center">
        <Image
          src="/LogicKLogo.svg"
          width={36}
          height={36}
          alt="LogicK"
          className="mb-4 invert dark:invert-0"
        />
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Simple, predictable pricing
        </h1>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          Start free with 10 monthly generations and upgrade when you need
          higher throughput.
        </p>
      </div>

      <div className="mt-10 w-full">
        {billingEnabled ? (
          <PricingTable
            appearance={{
              baseTheme: currentTheme === "dark" ? dark : undefined,
              elements: {
                pricingTableCard: "border border-border !shadow-none rounded-xl",
              },
            }}
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {PLANS.map((plan) => (
              <div
                key={plan.name}
                className={`flex flex-col justify-between rounded-xl border p-6 ${
                  plan.highlighted
                    ? "border-primary/50 bg-card shadow-sm"
                    : "border-border bg-card/70"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold">{plan.name}</h2>
                    {plan.highlighted && (
                      <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-medium text-primary">
                        Popular
                      </span>
                    )}
                  </div>
                  <div className="mt-4 flex items-baseline gap-1">
                    <span className="text-3xl font-semibold tracking-tight">
                      {plan.price}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {plan.period}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {plan.description}
                  </p>

                  <ul className="mt-6 space-y-2.5">
                    {plan.features.map((feature) => (
                      <li
                        key={feature}
                        className="flex items-start gap-2 text-sm text-foreground/90"
                      >
                        <CheckIcon className="mt-0.5 size-4 shrink-0 text-primary" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  asChild
                  variant={plan.highlighted ? "default" : "outline"}
                  size="sm"
                  className="mt-8 w-full"
                >
                  <Link href={plan.href}>{plan.cta}</Link>
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
