"use client";

import { SignIn } from "@clerk/nextjs";
import { dark } from "@clerk/themes";
import { useCurrentTheme } from "@/hooks/use-current-theme";

const SignInPage = () => {
  const currentTheme = useCurrentTheme();

  return (
    <main className="flex min-h-[calc(100vh-3.5rem)] w-full items-center justify-center px-4 py-12">
      <SignIn
        appearance={{
          baseTheme: currentTheme === "dark" ? dark : undefined,
        }}
      />
    </main>
  );
};

export default SignInPage;
